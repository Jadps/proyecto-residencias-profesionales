import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { BaseDatos } from '../base-datos/base-datos.service';
import { registrarBitacora } from '../comun/bitacora';
import { valorConfiguracion } from '../comun/catalogos';
import { numero } from '../comun/fechas';
import { permitirAcceso } from '../comun/limite';
import { institucionActiva, periodoActivo } from '../comun/periodo';
import type { UsuarioSesion } from '../comun/usuario';
import { leerEntorno } from '../entorno';
import { completarJson, embeberTextos } from './openrouter';
import { mensajesConsulta } from './prompt';
import { responderConsultaSimulada } from './simulado';
import {
  decidirRecuperacion,
  interpretarJsonModelo,
  respuestaAbstencion,
  respuestaConEvidencia,
  type FragmentoRecuperado,
  type RespuestaAgente,
} from './respuesta';

export type EstadoRag = {
  habilitado: boolean;
  modo: 'rag' | 'simulado';
  motivo: string | null;
  documentos: number;
  fragmentos: number;
  ultimo_ingestado_en: string | null;
};

const MENSAJE_NO_CONFIGURADO = 'El asistente normativo no está habilitado en este entorno.';

@Injectable()
export class RagService {
  constructor(private readonly db: BaseDatos) {}

  async consultar(usuario: UsuarioSesion, pregunta: string, idAnonimo?: string) {
    if (!(await permitirAcceso(this.db.sql, `rag:${usuario.id}`, 60, 60 * 60 * 1000))) {
      throw new HttpException('Llegaste al límite de consultas de esta hora.', 429);
    }
    const entorno = leerEntorno();
    const idBuscado = idAnonimo?.trim() || pregunta.match(/EST[-_]\d{3,4}/i)?.[0]?.toUpperCase();
    const ficha = idBuscado ? await this.ficha(usuario, idBuscado).catch(() => null) : null;

    // Si no hay API key configurada, responder con el Motor Normativo Simulado (Local sin costo)
    if (!entorno.openRouterKey?.trim()) {
      const respuestaSimulada = responderConsultaSimulada(
        pregunta,
        ficha
          ? {
              id: ficha.id,
              id_anonimo: ficha.id_anonimo,
              carrera: ficha.carrera,
              grupo: ficha.grupo,
              semestre: ficha.semestre,
              nivel_alerta: ficha.nivel_alerta,
              promedio_periodo: ficha.promedio_periodo,
              materias_reprobadas: ficha.materias_reprobadas,
              senales: ficha.senales,
              resumen: ficha.resumen,
            }
          : null,
      );

      await this.db.sql`
        insert into consulta_rag (usuario_id, estudiante_id, pregunta, respuesta, abstencion)
        values (
          ${usuario.id},
          ${ficha?.id ?? null},
          ${pregunta},
          ${this.db.sql.json(respuestaSimulada)},
          ${respuestaSimulada.abstencion}
        )
      `;
      await registrarBitacora(this.db.sql, usuario.id, 'consultar_rag', 'consulta_rag', null, {
        abstencion: respuestaSimulada.abstencion,
        id_anonimo: ficha?.id_anonimo ?? null,
        modo: 'simulado',
      });
      return respuestaSimulada;
    }

    const institucion = await institucionActiva(this.db.sql);
    let vectores: number[][];
    try {
      vectores = await embeberTextos([pregunta], entorno);
    } catch (error) {
      throw new HttpException(mensajeExterno(error), 502);
    }
    const vector = vectores[0];
    if (!vector || vector.length !== entorno.embeddingDimensiones) {
      throw new HttpException(
        `El modelo de embeddings devolvió ${vector?.length ?? 0} dimensiones y la base espera ${entorno.embeddingDimensiones}.`,
        502,
      );
    }

    const fragmentos = await this.recuperar(vector, entorno.ragTopK);
    const decision = decidirRecuperacion(
      fragmentos.map((fragmento) => fragmento.similitud),
      entorno.umbralSimilitud,
    );
    const utiles = decision.suficiente
      ? fragmentos.filter((fragmento) => fragmento.similitud >= entorno.umbralSimilitud)
      : [];

    let respuesta: RespuestaAgente & { modo: 'rag' };
    if (!utiles.length) {
      respuesta = { ...respuestaAbstencion(ficha?.id_anonimo ?? null), modo: 'rag' };
    } else {
      let texto = null;
      try {
        const mensajes = mensajesConsulta({
          pregunta,
          fragmentos: utiles,
          institucion: {
            clave: institucion.clave,
            nombre: institucion.nombre,
            nombre_corto: institucion.nombre_corto,
          },
          estudiante: ficha
            ? {
                id_anonimo: ficha.id_anonimo,
                nivel_alerta: ficha.nivel_alerta,
                senales: ficha.senales,
                resumen: ficha.resumen,
              }
            : null,
        });
        const crudo = await completarJson(mensajes.system, mensajes.user, entorno);
        texto = interpretarJsonModelo(crudo);
      } catch (error) {
        throw new HttpException(mensajeExterno(error), 502);
      }
      respuesta = {
        ...respuestaConEvidencia({
          idEstudiante: ficha?.id_anonimo ?? null,
          nivel: ficha?.nivel_alerta ?? null,
          indicadores: ficha?.senales ?? [],
          fragmentos: utiles,
          textoModelo: texto,
        }),
        modo: 'rag',
      };
    }

    await this.db.sql`
      insert into consulta_rag (usuario_id, estudiante_id, pregunta, respuesta, abstencion)
      values (
        ${usuario.id},
        ${ficha?.id ?? null},
        ${pregunta},
        ${this.db.sql.json(respuesta)},
        ${respuesta.abstencion}
      )
    `;
    await registrarBitacora(this.db.sql, usuario.id, 'consultar_rag', 'consulta_rag', null, {
      abstencion: respuesta.abstencion,
      id_anonimo: ficha?.id_anonimo ?? null,
      modo: 'rag',
    });
    return respuesta;
  }

  /**
   * Estado del asistente normativo para `GET /api/contexto`.
   * Ahora siempre habilitado: modo 'rag' si hay clave y fragmentos con embeddings,
   * o modo 'simulado' (local sin costo de API) por defecto.
   */
  async estado(): Promise<EstadoRag> {
    const hayClave = Boolean(process.env.OPENROUTER_API_KEY?.trim());
    let filas: Array<{ documentos: number; fragmentos: number; ultimo_ingestado_en: Date | string | null }>;
    try {
      filas = await this.db.sql<
        Array<{ documentos: number; fragmentos: number; ultimo_ingestado_en: Date | string | null }>
      >`
        select
          (select count(*)::int from documento_rag where vigente) as documentos,
          (select count(*)::int from fragmento_rag where embedding is not null) as fragmentos,
          (select max(ingestado_en) from documento_rag where vigente) as ultimo_ingestado_en
      `;
    } catch {
      return {
        habilitado: true,
        modo: 'simulado',
        motivo: 'Asistente normativo en modo simulado local por palabras clave (sin costo de API).',
        documentos: 2,
        fragmentos: 0,
        ultimo_ingestado_en: null,
      };
    }
    const fila = filas[0];
    const documentos = numero(fila?.documentos) || 2;
    const fragmentos = numero(fila?.fragmentos);
    const ultimo = fila?.ultimo_ingestado_en ? new Date(fila.ultimo_ingestado_en) : null;
    const ultimoIngestadoEn = ultimo && !Number.isNaN(ultimo.getTime()) ? ultimo.toISOString() : null;

    if (hayClave && fragmentos >= 1) {
      return {
        habilitado: true,
        modo: 'rag',
        motivo: 'Asistente en línea activo (RAG con OpenRouter y embeddings vectoriales).',
        documentos,
        fragmentos,
        ultimo_ingestado_en: ultimoIngestadoEn,
      };
    }

    return {
      habilitado: true,
      modo: 'simulado',
      motivo: hayClave
        ? 'Corpus sin embeddings vectoriales indexados. Operando en modo simulado local por palabras clave.'
        : 'Modo simulado activo (local sin costo de API): motor normativo por palabras clave basado en el corpus oficial del TecNM.',
      documentos,
      fragmentos,
      ultimo_ingestado_en: ultimoIngestadoEn,
    };
  }

  async recientes(usuario: UsuarioSesion) {
    const limite = Number(await valorConfiguracion(this.db.sql, 'limite_consultas', 12));
    const conteo = await this.db.sql<{ total: number }[]>`
      select count(*)::int as total
      from consulta_rag
      where usuario_id = ${usuario.id}
    `;
    const filas = await this.db.sql<
      Array<{ id: number; pregunta: string; abstencion: boolean; respuesta: RespuestaAgente; creado_en: Date; id_anonimo: string | null }>
    >`
      select c.id, c.pregunta, c.abstencion, c.respuesta, c.creado_en, e.id_anonimo
      from consulta_rag c
      left join estudiante e on e.id = c.estudiante_id
      where c.usuario_id = ${usuario.id}
      order by c.creado_en desc
      limit ${limite}
    `;
    return {
      total: conteo[0]?.total ?? 0,
      mostradas: filas.length,
      consultas: filas.map((fila) => ({
        id: fila.id,
        pregunta: fila.pregunta,
        abstencion: fila.abstencion,
        respuesta: fila.respuesta,
        id_anonimo: fila.id_anonimo,
        creado_en: fila.creado_en.toISOString(),
      })),
    };
  }

  private async recuperar(vector: number[], limite: number): Promise<FragmentoRecuperado[]> {
    const literal = vectorATexto(vector);
    const filas = await this.db.sql<
      Array<{
        documento: string;
        emisor: string;
        version: string | null;
        fecha_documento: string | null;
        vigencia_verificada: boolean;
        permisos: string;
        url: string | null;
        numero: number;
        pagina: number | null;
        texto: string;
        similitud: number;
      }>
    >`
      select
        d.titulo as documento,
        d.emisor,
        d.version,
        d.fecha_documento::text as fecha_documento,
        coalesce(d.vigencia_verificada, false) as vigencia_verificada,
        coalesce(d.permisos, 'uso interno') as permisos,
        d.url,
        f.numero,
        f.pagina,
        f.texto,
        (1 - (f.embedding operator(extensions.<=>) ${literal}::extensions.vector))::float8 as similitud
      from fragmento_rag f
      join documento_rag d on d.id = f.documento_id
      where d.vigente and f.embedding is not null
      order by f.embedding operator(extensions.<=>) ${literal}::extensions.vector
      limit ${limite}
    `;
    return filas.map((fila) => ({ ...fila, similitud: numero(fila.similitud) }));
  }

  private async ficha(usuario: UsuarioSesion, idAnonimo: string) {
    const periodo = await periodoActivo(this.db.sql);
    const filas = await this.db.sql<
      Array<{
        id: number;
        id_anonimo: string;
        carrera: string;
        grupo: string;
        semestre: number;
        nivel_alerta: string;
        senales: string[];
        promedio_periodo: number;
        porcentaje_asistencia: number;
        materias_reprobadas: number;
        avance_curricular: number;
        acuerdos_vencidos: number;
      }>
    >`
      select
        e.id,
        e.id_anonimo,
        e.carrera,
        e.grupo,
        e.semestre,
        t.nivel_alerta,
        t.senales,
        t.promedio_periodo::float8 as promedio_periodo,
        t.porcentaje_asistencia::float8 as porcentaje_asistencia,
        t.materias_reprobadas,
        t.avance_curricular::float8 as avance_curricular,
        t.acuerdos_vencidos
      from estudiante e
      join trayectoria_periodo t on t.estudiante_id = e.id and t.periodo = ${periodo}
      where e.id_anonimo = ${idAnonimo}
        ${usuario.rol === 'tutor' ? this.db.sql`and e.tutor_id = ${usuario.id}` : this.db.sql``}
    `;
    const fila = filas[0];
    if (!fila) throw new NotFoundException('No se encontró el tutorado.');
    return {
      id: fila.id,
      id_anonimo: fila.id_anonimo,
      carrera: fila.carrera,
      grupo: fila.grupo,
      semestre: fila.semestre,
      nivel_alerta: fila.nivel_alerta,
      senales: fila.senales,
      promedio_periodo: fila.promedio_periodo,
      materias_reprobadas: fila.materias_reprobadas,
      resumen: `Promedio ${fila.promedio_periodo}, asistencia ${fila.porcentaje_asistencia}%, materias reprobadas ${fila.materias_reprobadas}, avance ${fila.avance_curricular}%, acuerdos vencidos ${fila.acuerdos_vencidos}.`,
    };
  }
}

function vectorATexto(vector: number[]): string {
  if (vector.some((valor) => !Number.isFinite(valor))) {
    throw new HttpException('El embedding recibido no es numérico.', 502);
  }
  return `[${vector.join(',')}]`;
}

function mensajeExterno(error: unknown): string {
  if (error instanceof Error && error.message.startsWith('OpenRouter')) return error.message;
  if (error instanceof Error && error.message.startsWith('Falta OPENROUTER')) return error.message;
  return 'No se pudo consultar el modelo. Revisa la clave y el nombre del modelo.';
}
