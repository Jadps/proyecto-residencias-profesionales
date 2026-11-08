/**
 * Generador de dataset longitudinal sintético reproducible.
 *
 * Simula cohortes estudiantiles multi-periodo respetando:
 * 1. La retícula piloto de ITIC (Ciberseguridad y Cómputo Forense).
 * 2. Las reglas institucionales de acreditación del TecNM (umbral 70, repetición y especial).
 * 3. Límites de carga por semestre (mínimo 3 materias, máximo 36 créditos).
 * 4. Frecuencia y correlación de riesgo sin inventar seriaciones no oficiales.
 */

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AsignaturaCursada, MateriaPlan, PlanEstudio } from '../academico/avance';
import { mulberry32 } from './modelo';
import {
  CLAVES_RASGOS,
  extraerParesLongitudinales,
  type EjemploEntrenamiento,
} from './rasgos';

export type PerfilEstudiante =
  | 'regular_alto'
  | 'regular_estandar'
  | 'riesgo_moderado'
  | 'riesgo_severo';

export type EstudianteSimulado = {
  id: string;
  cohorte: string;
  perfil: PerfilEstudiante;
  periodos_activos: string[];
  historial: AsignaturaCursada[];
  estado_final: 'activo' | 'egresado' | 'baja_definitiva';
};

export type ConfiguracionSimulacion = {
  semilla?: number;
  periodos?: string[];
  cohortes?: Array<{ cohorte: string; periodo_ingreso: string; cantidad: number }>;
  distribucionPerfiles?: Record<PerfilEstudiante, number>;
  umbralInsuficiente?: number;
  umbralAprobatorio?: number;
};

export type ResumenDataset = {
  total_estudiantes: number;
  total_registros_asignaturas: number;
  total_pares_longitudinales: number;
  etiqueta_0_suficiente: number;
  etiqueta_1_insuficiente: number;
  proporcion_insuficiente: number;
  egresados: number;
  bajas_definitivas: number;
  activos: number;
};

export type ResultadoSimulacion = {
  semilla: number;
  estudiantes: EstudianteSimulado[];
  ejemplos: EjemploEntrenamiento[];
  resumen: ResumenDataset;
};

const PERIODOS_DEFECTO = [
  '2021-1',
  '2021-2',
  '2022-1',
  '2022-2',
  '2023-1',
  '2023-2',
  '2024-1',
  '2024-2',
  '2025-1',
  '2025-2',
];

const COHORTES_DEFECTO = [
  { cohorte: '2021-1', periodo_ingreso: '2021-1', cantidad: 45 },
  { cohorte: '2022-1', periodo_ingreso: '2022-1', cantidad: 45 },
  { cohorte: '2023-1', periodo_ingreso: '2023-1', cantidad: 45 },
  { cohorte: '2024-1', periodo_ingreso: '2024-1', cantidad: 45 },
];

const DISTRIBUCION_DEFECTO: Record<PerfilEstudiante, number> = {
  regular_alto: 0.40,
  regular_estandar: 0.35,
  riesgo_moderado: 0.15,
  riesgo_severo: 0.10,
};

/**
 * Generador de números aleatorios normalmente distribuidos mediante Transformada de Box-Muller.
 */
function normalRandom(rng: () => number, media: number, desviacion: number): number {
  let u1 = rng();
  while (u1 === 0) u1 = rng();
  const u2 = rng();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return media + z0 * desviacion;
}

/**
 * Simula cohortes longitudinales completas a partir de un plan de estudio.
 */
export function simularDatasetLongitudinal(
  plan: PlanEstudio,
  config?: ConfiguracionSimulacion,
): ResultadoSimulacion {
  const semilla = config?.semilla ?? 42;
  const rng = mulberry32(semilla);

  const periodos = config?.periodos ?? PERIODOS_DEFECTO;
  const cohortes = config?.cohortes ?? COHORTES_DEFECTO;
  const dist = config?.distribucionPerfiles ?? DISTRIBUCION_DEFECTO;
  const umbralInsuficiente = config?.umbralInsuficiente ?? 0.80;
  const umbralAprobatorio = config?.umbralAprobatorio ?? 70;

  // Organizar materias del plan por semestre
  const materiasPorSemestre = new Map<number, MateriaPlan[]>();
  for (const m of plan.materias) {
    if (!materiasPorSemestre.has(m.semestre)) {
      materiasPorSemestre.set(m.semestre, []);
    }
    materiasPorSemestre.get(m.semestre)!.push(m);
  }

  // Identificar optativas para permitir elegir solo 1
  const optativasClaves = new Set(
    plan.materias.filter((m) => m.es_optativa).map((m) => m.clave_local),
  );

  const estudiantes: EstudianteSimulado[] = [];
  let estudianteCorrelativo = 1;

  for (const infoCohorte of cohortes) {
    const idxIngreso = periodos.indexOf(infoCohorte.periodo_ingreso);
    if (idxIngreso === -1) continue;

    for (let i = 0; i < infoCohorte.cantidad; i += 1) {
      const estudianteId = `EST-${String(estudianteCorrelativo).padStart(4, '0')}`;
      estudianteCorrelativo += 1;

      // Asignar perfil según distribución
      const randP = rng();
      let perfil: PerfilEstudiante = 'regular_estandar';
      if (randP < dist.regular_alto) {
        perfil = 'regular_alto';
      } else if (randP < dist.regular_alto + dist.regular_estandar) {
        perfil = 'regular_estandar';
      } else if (randP < dist.regular_alto + dist.regular_estandar + dist.riesgo_moderado) {
        perfil = 'riesgo_moderado';
      } else {
        perfil = 'riesgo_severo';
      }

      // Parámetros de calificación y aprobación por perfil
      let probAprobarBase = 0.96;
      let mediaCalif = 88;
      let desvCalif = 5;

      if (perfil === 'regular_estandar') {
        probAprobarBase = 0.88;
        mediaCalif = 80;
        desvCalif = 6;
      } else if (perfil === 'riesgo_moderado') {
        probAprobarBase = 0.70;
        mediaCalif = 74;
        desvCalif = 7;
      } else if (perfil === 'riesgo_severo') {
        probAprobarBase = 0.45;
        mediaCalif = 64;
        desvCalif = 10;
      }

      const historialEstudiante: AsignaturaCursada[] = [];
      const periodosActivos: string[] = [];

      // Estado dinámico del estudiante a lo largo de su carrera
      const materiasAcreditadas = new Set<string>();
      // Materia pendiente: clave_local -> oportunidad previa en que se cursó
      const materiasReprobadasPendientes = new Map<string, number>();
      let optativaElegida: string | null = null;
      let semestreReticular = 1;
      let estadoFinal: 'activo' | 'egresado' | 'baja_definitiva' = 'activo';

      // Recorrer los periodos desde su ingreso
      for (let pIdx = idxIngreso; pIdx < periodos.length; pIdx += 1) {
        if (estadoFinal !== 'activo') break;

        const periodoActual = periodos[pIdx];
        periodosActivos.push(periodoActual);

        // Ocasional suspensión temporal de estudios (baja temporal) en alumnos con riesgo (1% prob)
        if (perfil !== 'regular_alto' && materiasReprobadasPendientes.size > 0 && rng() < 0.015) {
          // El alumno no inscribe créditos este periodo (baja temporal)
          continue;
        }

        // 1. Prioridad: Asignaturas reprobadas pendientes de semestres anteriores
        const materiasAInscribir: Array<{ materia: MateriaPlan; oportunidad: number }> = [];
        let creditosInscritos = 0;
        let bajaPorEspecial = false;

        for (const [claveMat, opPrevia] of materiasReprobadasPendientes.entries()) {
          const nuevaOp = opPrevia + 1;
          if (nuevaOp > 3) {
            // Reprobó en oportunidad 3 (especial) -> Baja definitiva TecNM
            bajaPorEspecial = true;
            break;
          }
          const matObj = plan.materias.find((m) => m.clave_local === claveMat);
          if (matObj && creditosInscritos + matObj.creditos <= 36) {
            materiasAInscribir.push({ materia: matObj, oportunidad: nuevaOp });
            creditosInscritos += matObj.creditos;
          }
        }

        if (bajaPorEspecial) {
          estadoFinal = 'baja_definitiva';
          break;
        }

        // 2. Materias nuevas del semestre reticular actual
        const materiasNuevasCandidatas: MateriaPlan[] = [];
        for (let s = 1; s <= Math.min(9, semestreReticular); s += 1) {
          const materiasSem = materiasPorSemestre.get(s) ?? [];
          for (const m of materiasSem) {
            if (materiasAcreditadas.has(m.clave_local)) continue;
            if (materiasReprobadasPendientes.has(m.clave_local)) continue;

            // Manejo de optativas: solo tomar 1 de las optativas del catálogo
            if (m.es_optativa) {
              if (optativaElegida === null) {
                optativaElegida = m.clave_local;
              } else if (optativaElegida !== m.clave_local) {
                continue; // Ya eligió otra optativa
              }
            }
            materiasNuevasCandidatas.push(m);
          }
        }

        // Límite de carga según perfil
        const cargaMaximaObjetivo = (perfil === 'riesgo_severo' || perfil === 'riesgo_moderado')
          ? 26
          : 36;

        for (const m of materiasNuevasCandidatas) {
          if (creditosInscritos + m.creditos <= cargaMaximaObjetivo) {
            materiasAInscribir.push({ materia: m, oportunidad: 1 });
            creditosInscritos += m.creditos;
          }
        }

        // Si ya no hay materias que inscribir y completó la carrera
        if (materiasAInscribir.length === 0) {
          if (materiasAcreditadas.size >= 50) {
            estadoFinal = 'egresado';
          }
          break;
        }

        // 3. Simular resultados de las materias inscritas en este periodo
        let todasAprobadas = true;

        for (const { materia, oportunidad } of materiasAInscribir) {
          // La probabilidad de aprobar aumenta en segunda oportunidad para alumnos que se esfuerzan
          let probAprobarMateria = probAprobarBase;
          if (oportunidad === 2) probAprobarMateria = Math.min(0.95, probAprobarBase + 0.10);
          if (oportunidad === 3) probAprobarMateria = Math.min(0.85, probAprobarBase + 0.15);

          const aprueba = rng() < probAprobarMateria;
          let calificacion: number;

          if (aprueba) {
            calificacion = Math.round(normalRandom(rng, mediaCalif, desvCalif));
            calificacion = Math.max(umbralAprobatorio, Math.min(100, calificacion));

            historialEstudiante.push({
              clave: materia.clave_oficial ?? materia.clave_local,
              materia_plan_clave: materia.clave_local,
              nombre: materia.nombre,
              periodo: periodoActual,
              semestre_cursado: semestreReticular,
              creditos: materia.creditos,
              calificacion,
              resultado: 'aprobado',
              oportunidad,
            });

            materiasAcreditadas.add(materia.clave_local);
            materiasReprobadasPendientes.delete(materia.clave_local);
          } else {
            todasAprobadas = false;
            calificacion = Math.round(normalRandom(rng, 54, 8));
            calificacion = Math.max(30, Math.min(umbralAprobatorio - 1, calificacion));

            historialEstudiante.push({
              clave: materia.clave_oficial ?? materia.clave_local,
              materia_plan_clave: materia.clave_local,
              nombre: materia.nombre,
              periodo: periodoActual,
              semestre_cursado: semestreReticular,
              creditos: materia.creditos,
              calificacion,
              resultado: 'reprobado',
              oportunidad,
            });

            if (oportunidad >= 3) {
              // Reprobó curso especial: causa baja definitiva inmediata
              estadoFinal = 'baja_definitiva';
            } else {
              materiasReprobadasPendientes.set(materia.clave_local, oportunidad);
            }
          }
        }

        // Avanzar semestre curricular si aprobó la gran mayoría de sus materias
        if (todasAprobadas || materiasReprobadasPendientes.size <= 1) {
          semestreReticular = Math.min(10, semestreReticular + 1);
        }
      }

      estudiantes.push({
        id: estudianteId,
        cohorte: infoCohorte.cohorte,
        perfil,
        periodos_activos: periodosActivos,
        historial: historialEstudiante,
        estado_final: estadoFinal,
      });
    }
  }

  // 4. Extraer pares de entrenamiento longitudinales (X_t, y_{t+1}) para todos los estudiantes
  const todosEjemplos: EjemploEntrenamiento[] = [];

  for (const est of estudiantes) {
    const pares = extraerParesLongitudinales(est.historial, plan, {
      estudianteId: est.id,
      umbralInsuficiente,
      umbralAprobatorio,
    });
    todosEjemplos.push(...pares);
  }

  let etiqueta0 = 0;
  let etiqueta1 = 0;
  let totalRegistrosAsignaturas = 0;

  for (const ej of todosEjemplos) {
    if (ej.etiqueta === 1) etiqueta1 += 1;
    else etiqueta0 += 1;
  }

  for (const est of estudiantes) {
    totalRegistrosAsignaturas += est.historial.length;
  }

  const proporcionInsuficiente = todosEjemplos.length > 0
    ? Number((etiqueta1 / todosEjemplos.length).toFixed(4))
    : 0;

  const resumen: ResumenDataset = {
    total_estudiantes: estudiantes.length,
    total_registros_asignaturas: totalRegistrosAsignaturas,
    total_pares_longitudinales: todosEjemplos.length,
    etiqueta_0_suficiente: etiqueta0,
    etiqueta_1_insuficiente: etiqueta1,
    proporcion_insuficiente: proporcionInsuficiente,
    egresados: estudiantes.filter((e) => e.estado_final === 'egresado').length,
    bajas_definitivas: estudiantes.filter((e) => e.estado_final === 'baja_definitiva').length,
    activos: estudiantes.filter((e) => e.estado_final === 'activo').length,
  };

  return {
    semilla,
    estudiantes,
    ejemplos: todosEjemplos,
    resumen,
  };
}

/**
 * Serializa y guarda el dataset completo en formato JSON estructurado.
 */
export async function exportarDatasetJson(
  resultado: ResultadoSimulacion,
  rutaDestino: string,
): Promise<void> {
  const contenido = JSON.stringify(
    {
      metadatos: {
        descripcion: 'Dataset sintético longitudinal de trayectorias académicas para predicción de acreditación',
        fecha_generacion: new Date().toISOString(),
        semilla: resultado.semilla,
        rasgos: CLAVES_RASGOS,
        etiqueta_objetivo: 'acreditacion_insuficiente_t1',
        resumen: resultado.resumen,
      },
      ejemplos: resultado.ejemplos,
      estudiantes: resultado.estudiantes,
    },
    null,
    2,
  );

  await writeFile(path.resolve(rutaDestino), contenido, 'utf-8');
}

/**
 * Serializa y guarda la tabla plana de entrenamiento en formato CSV.
 */
export async function exportarDatasetCsv(
  ejemplos: EjemploEntrenamiento[],
  rutaDestino: string,
): Promise<void> {
  const encabezados = [
    'estudiante_id',
    'periodo_t',
    'periodo_t1',
    ...CLAVES_RASGOS,
    'tasa_acreditacion_t1',
    'etiqueta',
  ];

  const filas = [encabezados.join(',')];

  for (const ej of ejemplos) {
    const fila = [
      ej.estudiante_id ?? '',
      ej.periodo_t,
      ej.periodo_t1,
      ej.rasgos.semestre_t,
      ej.rasgos.creditos_inscritos_t,
      ej.rasgos.tasa_acreditacion_t,
      ej.rasgos.promedio_t,
      ej.rasgos.reprobadas_t,
      ej.rasgos.reprobadas_acumuladas,
      ej.rasgos.repeticiones_t,
      ej.rasgos.delta_promedio,
      ej.rasgos.periodos_con_reprobacion,
      ej.rasgos.brecha_avance_pct,
      ej.tasa_acreditacion_t1,
      ej.etiqueta,
    ];
    filas.push(fila.join(','));
  }

  await writeFile(path.resolve(rutaDestino), filas.join('\n'), 'utf-8');
}

