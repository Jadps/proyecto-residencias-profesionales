import dotenv from 'dotenv';
import path from 'node:path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { recalcularAlertas } from '../src/alertas/recalcular';
import { crearSql, type Sql } from '../src/base-datos/conexion';
import { recalcularPeriodo, versionReglasVigente } from '../src/semaforo/evaluacion';
import { cargarPlanEstudioItic, sembrarPlanEnBaseDatos } from '../src/academico/reticula.loader';
import { normalizarClave } from '../src/academico/avance';
import { validarManifiestoFuentes } from '../src/rag/fuentes';

type ReglasArchivo = {
  version: string;
  versiones?: ReglasArchivo[];
  reglas: Array<{
    codigo: string;
    prioridad: number;
    nivel: string;
    titulo: string;
    descripcion: string;
    condicion: unknown;
    accion: string;
    vigencia_desde?: string;
    vigencia_hasta?: string | null;
    aprobada_por?: string | null;
  }>;
};

type ConfiguracionArchivo = {
  valores: Array<{ clave: string; valor: unknown; descripcion?: string; visible_ui?: boolean }>;
};

const PERIODOS_LONGITUDINAL = [
  { clave: '2021-1', nombre: 'Enero–Junio 2021', fecha_inicio: '2021-01-25', fecha_fin: '2021-06-18', activo: false },
  { clave: '2021-2', nombre: 'Agosto–Diciembre 2021', fecha_inicio: '2021-08-23', fecha_fin: '2021-12-17', activo: false },
  { clave: '2022-1', nombre: 'Enero–Junio 2022', fecha_inicio: '2022-01-24', fecha_fin: '2022-06-17', activo: false },
  { clave: '2022-2', nombre: 'Agosto–Diciembre 2022', fecha_inicio: '2022-08-22', fecha_fin: '2022-12-16', activo: false },
  { clave: '2023-1', nombre: 'Enero–Junio 2023', fecha_inicio: '2023-01-23', fecha_fin: '2023-06-16', activo: false },
  { clave: '2023-2', nombre: 'Agosto–Diciembre 2023', fecha_inicio: '2023-08-21', fecha_fin: '2023-12-15', activo: false },
  { clave: '2024-1', nombre: 'Enero–Junio 2024', fecha_inicio: '2024-01-22', fecha_fin: '2024-06-14', activo: false },
  { clave: '2024-2', nombre: 'Agosto–Diciembre 2024', fecha_inicio: '2024-08-19', fecha_fin: '2024-12-13', activo: false },
  { clave: '2025-1', nombre: 'Enero–Junio 2025', fecha_inicio: '2025-01-20', fecha_fin: '2025-06-13', activo: false },
  { clave: '2025-2', nombre: 'Agosto–Diciembre 2025', fecha_inicio: '2025-08-18', fecha_fin: '2025-12-12', activo: true },
];

const USUARIOS_DEMO = [
  { correo: 'tutor@ittla.demo', nombre: 'Tutor de GRP-A y GRP-B', rol: 'tutor' },
  { correo: 'tutor.c@ittla.demo', nombre: 'Tutor de GRP-C', rol: 'tutor' },
  { correo: 'coordinacion@ittla.demo', nombre: 'Coordinación de tutoría', rol: 'coordinacion' },
  { correo: 'asesoria@ittla.demo', nombre: 'Asesoría de desarrollo académico', rol: 'asesoria' },
  { correo: 'admin@ittla.demo', nombre: 'Administración técnica', rol: 'admin_tecnico' },
];

async function vaciar(tx: Sql) {
  await tx.unsafe(`
    truncate table
      bitacora,
      consulta_rag,
      alerta,
      revision_ficha,
      accion_tutorial,
      intervencion_apoyo,
      sesion_tutorial,
      asignatura_resultado,
      evaluacion_parcial,
      curso_especial,
      evaluacion_riesgo,
      trayectoria_periodo,
      necesidad_apoyo,
      canalizacion,
      solicitud,
      estudiante,
      materia_plan,
      plan_estudio,
      modelo_riesgo,
      documento_rag,
      fragmento_rag,
      servicio_asesoria,
      regla_semaforo,
      configuracion,
      catalogo_carrera,
      catalogo_grupo,
      periodo,
      usuario,
      institucion,
      limite_acceso
    restart identity cascade
  `);
}

async function main() {
  console.log('Iniciando sembrado de dataset longitudinal en PostgreSQL...');
  const carpetaDatos = path.join(__dirname, '../datos');
  const rutaLongitudinal = path.join(carpetaDatos, 'dataset-longitudinal.json');
  const rutaReglas = path.join(carpetaDatos, 'reglas-semaforo.json');
  const rutaConfig = path.join(carpetaDatos, 'configuracion.json');
  const rutaFuentes = path.join(__dirname, '../corpus/fuentes-rag.json');

  const [rawLongitudinal, rawReglas, rawConfig, rawFuentes] = await Promise.all([
    readFile(rutaLongitudinal, 'utf8'),
    readFile(rutaReglas, 'utf8'),
    readFile(rutaConfig, 'utf8'),
    readFile(rutaFuentes, 'utf8'),
  ]);

  const dataLongitudinal = JSON.parse(rawLongitudinal);
  const reglasArchivo: ReglasArchivo = JSON.parse(rawReglas);
  const configuracionArchivo: ConfiguracionArchivo = JSON.parse(rawConfig);
  const fuentesRag = validarManifiestoFuentes(JSON.parse(rawFuentes));

  const estudiantesSimulados = dataLongitudinal.estudiantes;
  console.log(`Estudiantes a sembrar: ${estudiantesSimulados.length}`);

  const sql = crearSql();

  try {
    const contrasenaDemo = process.env.DEMO_PASSWORD?.trim() || 'Semaforo-demo-2026';
    const hash = await bcrypt.hash(contrasenaDemo, 12);

    const institucionId = await sql.begin(async (tx) => {
      await vaciar(tx);

      // 1. Institución ITTLA
      const institucion = await tx<{ id: number }[]>`
        insert into institucion (clave, nombre, nombre_corto)
        values ('ITTLA', 'Instituto Tecnológico de Tlalnepantla', 'TecNM IT Tlalnepantla')
        returning id
      `;
      const idInstitucion = institucion[0]?.id;
      if (!idInstitucion) throw new Error('No se insertó la institución.');

      // 2. Periodos (10 semestres)
      for (const p of PERIODOS_LONGITUDINAL) {
        await tx`
          insert into periodo (institucion_id, clave, nombre, fecha_inicio, fecha_fin, activo)
          values (${idInstitucion}, ${p.clave}, ${p.nombre}, ${p.fecha_inicio}, ${p.fecha_fin}, ${p.activo})
        `;
      }

      // 3. Catálogos de carreras y grupos
      await tx`
        insert into catalogo_carrera (institucion_id, clave, nombre)
        values 
          (${idInstitucion}, 'ITIC', 'Ingeniería en Tecnologías de la Información y Comunicaciones'),
          (${idInstitucion}, 'ISC', 'Ingeniería en Sistemas Computacionales'),
          (${idInstitucion}, 'IND', 'Ingeniería Industrial')
      `;

      await tx`
        insert into catalogo_grupo (institucion_id, clave, nombre)
        values 
          (${idInstitucion}, 'GRP-A', 'Grupo A'),
          (${idInstitucion}, 'GRP-B', 'Grupo B'),
          (${idInstitucion}, 'GRP-C', 'Grupo C')
      `;

      // 4. Retícula ITIC
      const planItic = await cargarPlanEstudioItic();
      const sembrado = await sembrarPlanEnBaseDatos(tx, planItic, idInstitucion);
      const planIticId = sembrado.planId;

      // 5. Configuración
      for (const fila of configuracionArchivo.valores) {
        await tx`
          insert into configuracion (clave, valor, descripcion, visible_ui)
          values (${fila.clave}, ${tx.json(fila.valor)}, ${fila.descripcion ?? ''}, ${Boolean(fila.visible_ui)})
        `;
      }

      // 6. Reglas de semáforo
      const catalogosReglas: ReglasArchivo[] = Array.isArray(reglasArchivo.versiones)
        ? reglasArchivo.versiones
        : [reglasArchivo];

      for (const catalogo of catalogosReglas) {
        for (const regla of catalogo.reglas) {
          await tx`
            insert into regla_semaforo (
              institucion_id, codigo, version, prioridad, nivel, titulo, descripcion,
              condicion, accion, vigencia_desde, vigencia_hasta, activa, aprobada_por
            ) values (
              ${idInstitucion}, ${regla.codigo}, ${catalogo.version}, ${regla.prioridad},
              ${regla.nivel}, ${regla.titulo}, ${regla.descripcion}, ${tx.json(regla.condicion)},
              ${regla.accion}, ${regla.vigencia_desde ?? '2024-01-01'}, ${regla.vigencia_hasta ?? null},
              true, ${regla.aprobada_por ?? 'Comité Académico ITTLA'}
            )
          `;
        }
      }

      // 7. Corpus RAG
      for (const fuente of fuentesRag) {
        await tx`
          insert into documento_rag (
            institucion_id, titulo, emisor, nombre_archivo, vigente, fragmentos,
            version, fecha_documento, institucion_aplicable, vigencia_verificada,
            permisos, url, aprobada_por, aprobada_en
          ) values (
            ${idInstitucion}, ${fuente.titulo}, ${fuente.emisor}, ${fuente.archivo}, true, 0,
            ${fuente.version}, ${fuente.fecha}, ${fuente.institucion_aplicable},
            ${fuente.vigencia_verificada}, ${fuente.permisos}, ${fuente.url},
            ${fuente.aprobada_por}, ${fuente.aprobada_en}
          )
        `;
      }

      // 8. Usuarios
      const idsUsuarios = new Map<string, number>();
      for (const usuario of USUARIOS_DEMO) {
        const creado = await tx<{ id: number }[]>`
          insert into usuario (correo, nombre, rol, hash_password, institucion_id)
          values (${usuario.correo}, ${usuario.nombre}, ${usuario.rol}, ${hash}, ${idInstitucion})
          returning id
        `;
        idsUsuarios.set(usuario.correo, creado[0]!.id);
      }

      const idTutorAB = idsUsuarios.get('tutor@ittla.demo')!;
      const idTutorC = idsUsuarios.get('tutor.c@ittla.demo')!;

      // 9. Estudiantes y asignaturas
      let totalAsignaturas = 0;
      let totalParciales = 0;

      for (let i = 0; i < estudiantesSimulados.length; i += 1) {
        const est = estudiantesSimulados[i];
        // Distribución: 1-60 -> GRP-A (Tutor AB), 61-120 -> GRP-B (Tutor AB), 121-180 -> GRP-C (Tutor C)
        const grupo = i < 60 ? 'GRP-A' : i < 120 ? 'GRP-B' : 'GRP-C';
        const tutorId = grupo === 'GRP-C' ? idTutorC : idTutorAB;

        // Semestre máximo alcanzado
        const semestres = est.historial.map((h: any) => h.semestre_cursado || 1);
        const maxSemestre = semestres.length > 0 ? Math.max(...semestres) : 1;

        let estatusAcademico = 'regular';
        if (est.estado_final === 'egresado') estatusAcademico = 'egresado';
        else if (est.estado_final === 'baja_definitiva') estatusAcademico = 'baja';
        else if (est.perfil === 'riesgo_severo') estatusAcademico = 'especial';

        const creadoEst = await tx<{ id: number }[]>`
          insert into estudiante (
            institucion_id, id_anonimo, carrera, semestre, generacion, plan_estudios, modalidad,
            grupo, estatus_academico, tutor_id, fuente_sintetica, version_dataset, plan_estudio_id
          ) values (
            ${idInstitucion}, ${est.id}, 'ITIC', ${maxSemestre},
            ${est.cohorte}, 'ITIC-2010-CYCF', 'presencial',
            ${grupo}, ${estatusAcademico}, ${tutorId},
            'generado_sinteticamente', 'v2-longitudinal', ${planIticId}
          )
          returning id
        `;
        const estudianteId = creadoEst[0]!.id;

        // Cargar todas las asignaturas cursadas
        for (const asig of est.historial) {
          const claveNorm = normalizarClave(asig.clave);
          await tx`
            insert into asignatura_resultado (
              estudiante_id, periodo, clave_asignatura, nombre_asignatura, creditos,
              calificacion, resultado, oportunidad
            ) values (
              ${estudianteId}, ${asig.periodo}, ${claveNorm}, ${asig.nombre},
              ${asig.creditos}, ${asig.calificacion}, ${asig.resultado},
              ${asig.oportunidad}
            )
          `;
          totalAsignaturas += 1;

          // Si es curso especial (oportunidad 3)
          if (asig.oportunidad >= 3) {
            await tx`
              insert into curso_especial (
                estudiante_id, periodo, clave_asignatura, registrado, fuente
              ) values (
                ${estudianteId}, ${asig.periodo}, ${claveNorm}, true, 'historial_academico'
              )
            `;
          }

          // Registrar 3 evaluaciones parciales acordes a la calificación
          const calif = asig.calificacion ?? 70;
          for (let pNum = 1; pNum <= 3; pNum += 1) {
            const variacion = (pNum - 2) * 2;
            const pCalif = Math.max(0, Math.min(100, calif + variacion));
            await tx`
              insert into evaluacion_parcial (
                estudiante_id, periodo, clave_asignatura, numero, calificacion,
                exigible, acreditada, fuente
              ) values (
                ${estudianteId}, ${asig.periodo}, ${claveNorm}, ${pNum},
                ${pCalif}, true, ${pCalif >= 70}, 'acta_ordinaria'
              )
            `;
            totalParciales += 1;
          }
        }

        // 10. Trayectorias por periodo para cada periodo desde el ingreso hasta 2025-2
        const periodosOrdenados = PERIODOS_LONGITUDINAL.map((p) => p.clave);
        const idxCohorte = periodosOrdenados.indexOf(est.cohorte);
        const periodosEstudiante = idxCohorte >= 0 ? periodosOrdenados.slice(idxCohorte) : ['2025-2'];

        let creditosAcumulados = 0;
        const materiasAprobadasSet = new Set<string>();

        for (const per of periodosEstudiante) {
          const asignaturasPer = est.historial.filter((h: any) => h.periodo === per);

          let promedioPer = 80;
          let reprobadasPer = 0;
          let creditosPer = 0;

          if (asignaturasPer.length > 0) {
            const califs = asignaturasPer.map((a: any) => a.calificacion ?? 70);
            promedioPer = Number((califs.reduce((a: number, b: number) => a + b, 0) / califs.length).toFixed(2));
            reprobadasPer = asignaturasPer.filter((a: any) => a.resultado === 'reprobado').length;
            for (const a of asignaturasPer) {
              if (a.resultado === 'aprobado' && !materiasAprobadasSet.has(a.clave)) {
                materiasAprobadasSet.add(a.clave);
                creditosAcumulados += a.creditos;
              }
            }
            creditosPer = asignaturasPer.reduce((s: number, a: any) => s + (a.resultado === 'aprobado' ? a.creditos : 0), 0);
          } else if (est.estado_final === 'egresado') {
            creditosAcumulados = 260;
            promedioPer = 88;
            reprobadasPer = 0;
          }

          const creditosPendientes = Math.max(0, 260 - creditosAcumulados);
          const avancePct = Math.min(100, Number(((creditosAcumulados / 260) * 100).toFixed(2)));

          let asistencia = 85;
          if (est.perfil === 'regular_alto') asistencia = 92;
          else if (est.perfil === 'regular_estandar') asistencia = 82;
          else if (est.perfil === 'riesgo_moderado') asistencia = 72;
          else if (est.perfil === 'riesgo_severo') asistencia = 58;

          await tx`
            insert into trayectoria_periodo (
              estudiante_id, periodo, creditos_aprobados, creditos_pendientes,
              promedio_periodo, materias_reprobadas, porcentaje_asistencia,
              avance_curricular, acuerdos_vencidos, puntos_alerta, nivel_alerta,
              senales, accion_sugerida
            ) values (
              ${estudianteId}, ${per}, ${creditosAcumulados}, ${creditosPendientes},
              ${promedioPer}, ${reprobadasPer}, ${asistencia},
              ${avancePct}, 0, 0, 'verde', '{}', ''
            )
          `;
        }

        // Crear una sesión tutorial de demostración para algunos alumnos
        if (i % 6 === 0) {
          await tx`
            insert into sesion_tutorial (
              estudiante_id, tutor_id, fecha_sesion, tipo_sesion, motivo, acuerdos,
              fecha_compromiso, estatus_acuerdo, observacion
            ) values (
              ${estudianteId}, ${tutorId}, '2025-09-15', 'individual',
              'Seguimiento a carga académica y balance de materias',
              'Compromiso de entrega de tareas y asistencia a asesorías',
              '2025-10-15', 'pendiente', 'Registro tutorial para acompañamiento continuo.'
            )
          `;
        }

        // Crear una acción tutorial para alumnos con materias reprobadas
        if (est.perfil === 'riesgo_severo' || est.perfil === 'riesgo_moderado') {
          await tx`
            insert into accion_tutorial (
              estudiante_id, tutor_id, tipo, fecha_compromiso, estatus,
              observacion, periodo
            ) values (
              ${estudianteId}, ${tutorId}, 'asesoria_disciplinar', '2025-10-30', 'en_seguimiento',
              'Canalización a círculos de estudio en ciencias básicas y programación', '2025-2'
            )
          `;
        }
      }

      console.log(`Asignaturas sembradas: ${totalAsignaturas}, Parciales: ${totalParciales}`);
      return idInstitucion;
    });

    // 11. Recalcular semáforo institucional en los 10 periodos cronológicamente
    console.log('Recalculando semáforo institucional por periodo...');
    const versionReglas = await versionReglasVigente(sql);

    for (const p of PERIODOS_LONGITUDINAL) {
      const resumen = await recalcularPeriodo(sql, {
        institucionId,
        periodo: p.clave,
        version: versionReglas,
      });
      console.log(`  Periodo ${p.clave}: ${resumen.clasificados} clasificados, ` +
        `${resumen.sin_historial} sin historial, ${resumen.informacion_insuficiente} datos incompletos.`);
    }

    // 12. Recalcular alertas del periodo activo
    console.log('Recalculando alertas para el periodo activo 2025-2...');
    await recalcularAlertas(sql, '2025-2');

    console.log('\n=============================================================');
    console.log('¡Sembrado longitudinal completado con éxito!');
    console.log(`Total de estudiantes activos/egresados en la base: ${estudiantesSimulados.length}`);
    console.log('Periodo activo fijado en: 2025-2 (Agosto–Diciembre 2025)');
    console.log('Cuentas para ingresar:');
    console.log('  - Administrador (ve 180 alumnos): admin@ittla.demo');
    console.log('  - Tutor GRP-A y GRP-B (ve 120 alumnos): tutor@ittla.demo');
    console.log('  - Tutor GRP-C (ve 60 alumnos): tutor.c@ittla.demo');
    console.log(`Contraseña para todas las cuentas: ${contrasenaDemo}`);
    console.log('=============================================================\n');
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error('Error sembrando dataset longitudinal:', err);
  process.exit(1);
});
