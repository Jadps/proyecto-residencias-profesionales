/**
 * Módulo puro para extracción de rasgos (features) del modelo predictivo y
 * cálculo de la etiqueta objetivo 'acreditación insuficiente en el siguiente periodo'.
 *
 * No realiza consultas a base de datos ni llamadas a servicios externos.
 * Funciona como especificación de referencia compartida para TypeScript y Python.
 */

import type { AsignaturaCursada, PlanEstudio } from '../academico/avance';
import { clasificarRegistroAsignatura, calcularCreditosEsperados } from '../academico/avance';

export const CLAVES_RASGOS = [
  'semestre_t',
  'creditos_inscritos_t',
  'tasa_acreditacion_t',
  'promedio_t',
  'reprobadas_t',
  'reprobadas_acumuladas',
  'repeticiones_t',
  'delta_promedio',
  'periodos_con_reprobacion',
  'brecha_avance_pct',
] as const;

export type ClaveRasgo = (typeof CLAVES_RASGOS)[number];

export type RasgosEstudiante = {
  semestre_t: number;
  creditos_inscritos_t: number;
  tasa_acreditacion_t: number;
  promedio_t: number;
  reprobadas_t: number;
  reprobadas_acumuladas: number;
  repeticiones_t: number;
  delta_promedio: number;
  periodos_con_reprobacion: number;
  brecha_avance_pct: number;
};

export type ResultadoEtiquetaObjetivo = {
  valida: boolean;
  etiqueta: number; // 1 = insuficiente (< umbral), 0 = suficiente (>= umbral)
  creditos_inscritos: number;
  creditos_acreditados: number;
  tasa_acreditacion: number;
  motivo_exclusion?: string;
};

export type EjemploEntrenamiento = {
  estudiante_id?: string;
  periodo_t: string;
  periodo_t1: string;
  rasgos: RasgosEstudiante;
  etiqueta: number;
  tasa_acreditacion_t1: number;
};

/**
 * Ordena periodos cronológicamente según formato estándar (e.g. 2024-1, 2024-2, 2025-1).
 */
export function compararPeriodos(a: string, b: string): number {
  const parsePeriodo = (p: string): [number, number] => {
    const [anioStr, cicloStr] = p.split('-');
    const anio = parseInt(anioStr ?? '0', 10);
    const ciclo = parseInt(cicloStr ?? '0', 10);
    return [isNaN(anio) ? 0 : anio, isNaN(ciclo) ? 0 : ciclo];
  };

  const [anioA, cicloA] = parsePeriodo(a);
  const [anioB, cicloB] = parsePeriodo(b);

  if (anioA !== anioB) return anioA - anioB;
  return cicloA - cicloB;
}

/**
 * Extrae el vector de 10 rasgos curriculares para un periodo de corte T.
 * Garantiza estrictamente que no existe fuga de información de T+1.
 */
export function extraerRasgosPeriodo(
  historial: AsignaturaCursada[],
  periodoT: string,
  plan?: PlanEstudio,
  umbralAprobatorio: number = 70,
): RasgosEstudiante {
  // Obtener periodos únicos ordenados hasta T
  const periodosUnicos = [...new Set(historial.map((reg) => reg.periodo))].sort(compararPeriodos);
  const indiceT = periodosUnicos.indexOf(periodoT);

  if (indiceT === -1) {
    throw new Error(`El periodo de corte '${periodoT}' no existe en el historial del estudiante.`);
  }

  const periodosHastaT = periodosUnicos.slice(0, indiceT + 1);
  const periodoAnterior = indiceT > 0 ? periodosUnicos[indiceT - 1] : null;

  // Registros del periodo T
  const registrosT = historial.filter((reg) => reg.periodo === periodoT);

  // Semestre cursado en T (del registro si existe, o por ordinal de periodos cursados)
  const semestresEnT = registrosT.map((r) => r.semestre_cursado).filter((s): s is number => typeof s === 'number' && s > 0);
  const semestreT = semestresEnT.length > 0 ? Math.max(...semestresEnT) : indiceT + 1;

  let creditosInscritosT = 0;
  let creditosAcreditadosT = 0;
  let reprobadasT = 0;
  let repeticionesT = 0;
  let sumaCalifT = 0;
  let conteoCalifT = 0;

  for (const reg of registrosT) {
    creditosInscritosT += reg.creditos;
    const estado = clasificarRegistroAsignatura(reg, umbralAprobatorio);

    if (estado === 'acreditada') {
      creditosAcreditadosT += reg.creditos;
    } else if (estado === 'no_acreditada') {
      reprobadasT += 1;
    }

    if (reg.oportunidad >= 2) {
      repeticionesT += 1;
    }

    if (reg.calificacion !== null && !isNaN(reg.calificacion)) {
      sumaCalifT += reg.calificacion;
      conteoCalifT += 1;
    }
  }

  const tasaAcreditacionT = creditosInscritosT > 0
    ? Number((creditosAcreditadosT / creditosInscritosT).toFixed(4))
    : 0.0;

  const promedioT = conteoCalifT > 0
    ? Number((sumaCalifT / conteoCalifT).toFixed(2))
    : 0.0;

  // Promedio de T-1 para calcular delta_promedio
  let deltaPromedio = 0.0;
  if (periodoAnterior !== null) {
    const registrosTPrev = historial.filter((reg) => reg.periodo === periodoAnterior);
    let sumaCalifTPrev = 0;
    let conteoCalifTPrev = 0;

    for (const reg of registrosTPrev) {
      if (reg.calificacion !== null && !isNaN(reg.calificacion)) {
        sumaCalifTPrev += reg.calificacion;
        conteoCalifTPrev += 1;
      }
    }

    if (conteoCalifTPrev > 0) {
      const promedioTPrev = Number((sumaCalifTPrev / conteoCalifTPrev).toFixed(2));
      deltaPromedio = Number((promedioT - promedioTPrev).toFixed(2));
    }
  }

  // Métricas acumuladas en la trayectoria hasta T
  let reprobadasAcumuladas = 0;
  let periodosConReprobacion = 0;
  const materiasAcreditadasUnicas = new Set<string>();

  for (let i = 0; i < indiceT; i += 1) {
    const p = periodosUnicos[i];
    const registrosP = historial.filter((reg) => reg.periodo === p);
    let reproboEnP = false;

    for (const reg of registrosP) {
      const estado = clasificarRegistroAsignatura(reg, umbralAprobatorio);
      if (estado === 'no_acreditada') {
        reprobadasAcumuladas += 1;
        reproboEnP = true;
      } else if (estado === 'acreditada') {
        materiasAcreditadasUnicas.add(reg.materia_plan_clave ?? reg.clave);
      }
    }

    if (reproboEnP) {
      periodosConReprobacion += 1;
    }
  }

  // Sumar reprobaciones de T a las acumuladas
  reprobadasAcumuladas += reprobadasT;

  // Materias acreditadas en T
  for (const reg of registrosT) {
    const estado = clasificarRegistroAsignatura(reg, umbralAprobatorio);
    if (estado === 'acreditada') {
      materiasAcreditadasUnicas.add(reg.materia_plan_clave ?? reg.clave);
    }
  }

  // Brecha de avance curricular respecto al plan
  let brechaAvancePct = 0.0;
  const creditosTotalesPlan = plan?.creditos_totales_oficiales ?? 260;

  if (plan) {
    // Suma de créditos acreditados hasta T (sin duplicar re-cursamientos aprobados)
    let creditosAcumuladosAcreditados = 0;
    const clavesContadas = new Set<string>();

    for (const reg of historial) {
      if (!periodosHastaT.includes(reg.periodo)) continue;
      const estado = clasificarRegistroAsignatura(reg, umbralAprobatorio);
      const clave = reg.materia_plan_clave ?? reg.clave;

      if (estado === 'acreditada' && !clavesContadas.has(clave)) {
        clavesContadas.add(clave);
        creditosAcumuladosAcreditados += reg.creditos;
      }
    }

    const creditosEsperados = calcularCreditosEsperados(plan, semestreT);
    const brechaCreditos = Math.max(0, creditosEsperados - creditosAcumuladosAcreditados);
    brechaAvancePct = Number((brechaCreditos / creditosTotalesPlan).toFixed(4));
  }

  return {
    semestre_t: semestreT,
    creditos_inscritos_t: creditosInscritosT,
    tasa_acreditacion_t: tasaAcreditacionT,
    promedio_t: promedioT,
    reprobadas_t: reprobadasT,
    reprobadas_acumuladas: reprobadasAcumuladas,
    repeticiones_t: repeticionesT,
    delta_promedio: deltaPromedio,
    periodos_con_reprobacion: periodosConReprobacion,
    brecha_avance_pct: brechaAvancePct,
  };
}

/**
 * Calcula la etiqueta objetivo observada en el periodo T+1.
 * Devuelve si el par es válido para el dataset de ML y el valor de la etiqueta binaria.
 */
export function calcularEtiquetaObjetivo(
  historial: AsignaturaCursada[],
  periodoT1: string,
  umbralInsuficiente: number = 0.80,
  umbralAprobatorio: number = 70,
): ResultadoEtiquetaObjetivo {
  const registrosT1 = historial.filter((reg) => reg.periodo === periodoT1);

  if (registrosT1.length === 0) {
    return {
      valida: false,
      etiqueta: 0,
      creditos_inscritos: 0,
      creditos_acreditados: 0,
      tasa_acreditacion: 0.0,
      motivo_exclusion: 'Sin asignaturas registradas en T+1',
    };
  }

  let creditosInscritos = 0;
  let creditosAcreditados = 0;
  let registrosAuditables = 0;

  for (const reg of registrosT1) {
    creditosInscritos += reg.creditos;
    const estado = clasificarRegistroAsignatura(reg, umbralAprobatorio);

    if (estado === 'inconsistencia') {
      return {
        valida: false,
        etiqueta: 0,
        creditos_inscritos: 0,
        creditos_acreditados: 0,
        tasa_acreditacion: 0.0,
        motivo_exclusion: `Inconsistencia en calificación de asignatura ${reg.clave} en T+1`,
      };
    }

    if (estado === 'acreditada') {
      creditosAcreditados += reg.creditos;
      registrosAuditables += 1;
    } else if (estado === 'no_acreditada') {
      registrosAuditables += 1;
    }
  }

  if (creditosInscritos === 0) {
    return {
      valida: false,
      etiqueta: 0,
      creditos_inscritos: 0,
      creditos_acreditados: 0,
      tasa_acreditacion: 0.0,
      motivo_exclusion: 'Carga de créditos inscritos en T+1 es cero',
    };
  }

  // Si todas las materias están pendientes o en curso y no hay ningún resultado final
  if (registrosAuditables === 0) {
    return {
      valida: false,
      etiqueta: 0,
      creditos_inscritos: creditosInscritos,
      creditos_acreditados: 0,
      tasa_acreditacion: 0.0,
      motivo_exclusion: 'Corte incompleto en T+1 (materias sin calificación auditable)',
    };
  }

  const tasaAcreditacion = Number((creditosAcreditados / creditosInscritos).toFixed(4));
  const etiqueta = tasaAcreditacion < umbralInsuficiente ? 1 : 0;

  return {
    valida: true,
    etiqueta,
    creditos_inscritos: creditosInscritos,
    creditos_acreditados: creditosAcreditados,
    tasa_acreditacion: tasaAcreditacion,
  };
}

/**
 * Extrae todos los pares de entrenamiento válidos (X_t, y_{t+1}) para un historial longitudinal.
 */
export function extraerParesLongitudinales(
  historial: AsignaturaCursada[],
  plan?: PlanEstudio,
  opciones?: {
    estudianteId?: string;
    umbralInsuficiente?: number;
    umbralAprobatorio?: number;
  },
): EjemploEntrenamiento[] {
  const periodos = [...new Set(historial.map((r) => r.periodo))].sort(compararPeriodos);
  const pares: EjemploEntrenamiento[] = [];

  for (let i = 0; i < periodos.length - 1; i += 1) {
    const periodoT = periodos[i];
    const periodoT1 = periodos[i + 1];

    const etiquetaObj = calcularEtiquetaObjetivo(
      historial,
      periodoT1,
      opciones?.umbralInsuficiente ?? 0.80,
      opciones?.umbralAprobatorio ?? 70,
    );

    if (!etiquetaObj.valida) continue;

    const rasgos = extraerRasgosPeriodo(
      historial,
      periodoT,
      plan,
      opciones?.umbralAprobatorio ?? 70,
    );

    pares.push({
      estudiante_id: opciones?.estudianteId,
      periodo_t: periodoT,
      periodo_t1: periodoT1,
      rasgos,
      etiqueta: etiquetaObj.etiqueta,
      tasa_acreditacion_t1: etiquetaObj.tasa_acreditacion,
    });
  }

  return pares;
}

