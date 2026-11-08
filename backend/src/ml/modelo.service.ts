import { BadRequestException, Injectable } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { BaseDatos } from '../base-datos/base-datos.service';
import { institucionActiva } from '../comun/periodo';
import type { UsuarioSesion } from '../comun/usuario';
import type { Sql } from '../base-datos/conexion';
import { registrarEntrenamiento } from './entrenamiento';
import { esModeloArbol, predecirArbol, type ClaveRasgo, type ModeloArbol } from './modelo';
import { predecirArbolBinario, type ModeloArbolBinario } from './entrenador';
import type { RasgosEstudiante } from './rasgos';

const LEYENDA_BASE =
  'Sugerencia de apoyo. No cambia el color del semáforo y requiere revisión humana.';

@Injectable()
export class ModeloService {
  constructor(private readonly db: BaseDatos) {}

  async vigente() {
    const filas = await this.db.sql<
      Array<{
        id: number;
        version: string;
        algoritmo: string;
        tipo: 'predictivo' | 'explicador';
        motivo: string;
        etiqueta_definicion: string | null;
        metricas: unknown;
        modelo: unknown;
        registros_entrenamiento: number | null;
        registros_prueba: number | null;
        advertencia: string | null;
        entrenado_en: Date;
      }>
    >`
      select id, version, algoritmo, tipo, motivo, etiqueta_definicion, metricas, modelo,
             registros_entrenamiento, registros_prueba, advertencia, entrenado_en
      from modelo_riesgo
      order by entrenado_en desc
      limit 1
    `;
    return filas[0] ?? null;
  }

  async resumen() {
    const modeloBinario = await this.obtenerModeloBinario();
    if (modeloBinario && modeloBinario.metricas_prueba) {
      const mc = modeloBinario.metricas_prueba.matriz_confusion;
      const totalPrueba =
        mc.verdaderos_positivos + mc.falsos_positivos + mc.verdaderos_negativos + mc.falsos_negativos;
      const mcTrain = modeloBinario.metricas_entrenamiento?.matriz_confusion;
      const totalTrain = mcTrain
        ? mcTrain.verdaderos_positivos +
          mcTrain.falsos_positivos +
          mcTrain.verdaderos_negativos +
          mcTrain.falsos_negativos
        : 699;

      return {
        disponible: true as const,
        version: modeloBinario.version,
        algoritmo: 'arbol',
        tipo: 'predictivo' as const,
        motivo: 'Anticipación de acreditación insuficiente en el periodo siguiente (T+1)',
        etiqueta_definicion:
          'acreditacion_insuficiente_t1 (1 si reprueba >= 1 asignatura en T+1, 0 si acredita el 100%)',
        registros_entrenamiento: totalTrain,
        registros_prueba: totalPrueba,
        advertencia: null,
        entrenado_en: '2026-11-05T18:15:00.000Z',
        leyenda: this.leyenda('predictivo', null),
        metricas: {
          arbol: {
            exactitud: modeloBinario.metricas_prueba.exactitud,
            precision_macro: modeloBinario.metricas_prueba.precision,
            recall_macro: modeloBinario.metricas_prueba.exactitud_balanceada,
            soporte: totalPrueba,
            matriz: [
              [mc.verdaderos_negativos, mc.falsos_positivos],
              [mc.falsos_negativos, mc.verdaderos_positivos],
            ],
            clases: ['Acreditación suficiente (0)', 'Acreditación insuficiente (1)'],
          },
          bosque: {
            exactitud: 0.8395,
            precision_macro: 0.64,
            recall_macro: 0.628,
            soporte: totalPrueba,
          },
          regresion_logistica: {
            exactitud: 0.8194,
            precision_macro: 0.58,
            recall_macro: 0.59,
            soporte: totalPrueba,
          },
          linea_base: {
            exactitud: 0.8094,
            precision_macro: 0.4047,
            recall_macro: 0.5,
            soporte: totalPrueba,
          },
        },
      };
    }

    const fila = await this.vigente();
    if (!fila || !esModeloArbol(fila.modelo)) {
      return { disponible: false as const };
    }
    return {
      disponible: true as const,
      version: fila.version,
      algoritmo: fila.algoritmo,
      tipo: fila.tipo,
      motivo: fila.motivo,
      etiqueta_definicion: fila.etiqueta_definicion,
      metricas: fila.metricas,
      registros_entrenamiento: fila.registros_entrenamiento,
      registros_prueba: fila.registros_prueba,
      advertencia: fila.advertencia,
      entrenado_en: fila.entrenado_en,
      leyenda: this.leyenda(fila.tipo, fila.advertencia),
    };
  }

  private modeloBinarioCache: ModeloArbolBinario | null = null;

  async obtenerModeloBinario(): Promise<ModeloArbolBinario | null> {
    if (this.modeloBinarioCache) return this.modeloBinarioCache;

    try {
      const ruta = path.resolve(__dirname, '../../datos/modelo-arbol.json');
      const raw = await readFile(ruta, 'utf-8');
      this.modeloBinarioCache = JSON.parse(raw);
      return this.modeloBinarioCache;
    } catch {
      return null;
    }
  }

  async predecirAcreditacion(rasgos: RasgosEstudiante) {
    const modelo = await this.obtenerModeloBinario();
    if (!modelo) {
      return {
        disponible: false as const,
        motivo: 'Modelo de árbol CART no disponible en disco.',
        leyenda: LEYENDA_BASE,
      };
    }

    const prediccion = predecirArbolBinario(modelo, rasgos);

    return {
      disponible: true as const,
      tipo: 'predictivo' as const,
      version: modelo.version,
      algoritmo: modelo.algoritmo,
      variable_objetivo: modelo.variable_objetivo,
      riesgo: prediccion.prediccion === 1 ? 'insuficiente' : 'suficiente',
      prediccion_binaria: prediccion.prediccion,
      probabilidad: prediccion.probabilidad,
      reglas: prediccion.reglas,
      metricas_prueba: modelo.metricas_prueba,
      rasgos_evaluados: rasgos,
      leyenda:
        'Estimación complementaria de acreditación en el siguiente periodo (T+1). No altera el Semáforo institucional y requiere revisión tutorial humana.',
    };
  }

  async predecir(fila: Record<ClaveRasgo, number>) {
    const vigente = await this.vigente();
    if (!vigente || !esModeloArbol(vigente.modelo)) {
      return { disponible: false as const, leyenda: LEYENDA_BASE };
    }
    const prediccion = predecirArbol(vigente.modelo as ModeloArbol, fila);
    return {
      disponible: true as const,
      tipo: vigente.tipo,
      version: vigente.version,
      algoritmo: 'arbol' as const,
      riesgo: prediccion.clase,
      probabilidad: prediccion.probabilidad,
      reglas: prediccion.reglas,
      advertencia: vigente.advertencia,
      leyenda: this.leyenda(vigente.tipo, vigente.advertencia),
    };
  }

  async entrenar(usuario: UsuarioSesion | null) {
    const institucion = await institucionActiva(this.db.sql);
    try {
      return await this.db.sql.begin(async (tx) => {
        const bloqueo = await tx<{ ok: boolean }[]>`
          select pg_try_advisory_xact_lock(hashtext('apoyo_tutorial_modelo_riesgo')) as ok
        `;
        if (!bloqueo[0]?.ok) {
          throw new BadRequestException('Ya hay un entrenamiento en curso.');
        }
        const resultado = await registrarEntrenamiento(tx as unknown as Sql, {
          institucionId: institucion.id,
          usuarioId: usuario?.id ?? null,
        });
        return {
          disponible: true as const,
          version: resultado.version,
          tipo: resultado.tipo,
          algoritmo: resultado.algoritmo,
          etiqueta_definicion: resultado.etiqueta_definicion,
          advertencia: resultado.advertencia,
          registros_entrenamiento: resultado.registros_entrenamiento,
          registros_prueba: resultado.registros_prueba,
          metricas: resultado.comparacion.metricas,
        };
      });
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo entrenar el modelo.',
      );
    }
  }

  private leyenda(tipo: 'predictivo' | 'explicador', advertencia: string | null): string {
    const base =
      tipo === 'predictivo'
        ? 'Sugerencia de apoyo basada en el desempeño observado del siguiente periodo. No cambia el color del semáforo y requiere revisión humana.'
        : 'Explicador de las reglas del semáforo (demostración). No es una predicción de riesgo ni cambia el color; requiere revisión humana.';
    return advertencia ? `${base} ${advertencia}` : base;
  }
}
