/**
 * Módulo de cálculo puro para avance académico, créditos y retículas.
 * No realiza consultas a base de datos ni llamadas a servicios externos.
 */

export type EstadoAsignatura =
  | 'acreditada'
  | 'no_acreditada'
  | 'en_curso'
  | 'pendiente'
  | 'sin_registro'
  | 'inconsistencia';

export type MateriaPlan = {
  clave_local: string;
  clave_oficial: string | null;
  nombre: string;
  nombre_normalizado: string;
  semestre: number;
  orden: number;
  creditos: number;
  es_especialidad: boolean;
  es_optativa: boolean;
  temario_pdf: string | null;
};

export type PlanEstudio = {
  clave: string;
  carrera_clave: string;
  nombre: string;
  especialidad: string;
  clave_especialidad?: string;
  vigente: boolean;
  creditos_totales: number;
  creditos_totales_oficiales?: number;
  total_asignaturas: number;
  materias: MateriaPlan[];
};

export type AsignaturaCursada = {
  clave: string;
  nombre?: string;
  semestre_cursado?: number;
  periodo: string;
  creditos: number;
  calificacion: number | null;
  resultado: 'aprobado' | 'reprobado' | 'en_curso' | 'pendiente' | 'sin_registro';
  oportunidad: number;
  materia_plan_clave?: string | null;
};

export type ReprobacionRepetida = {
  clave: string;
  nombre: string;
  oportunidad_maxima: number;
  veces_cursada: number;
  veces_reprobada: number;
};

export type ResumenAvance = {
  creditos_plan_declarados: number;
  creditos_acreditados: number;
  creditos_en_curso: number;
  creditos_reprobados: number;
  porcentaje_avance_real: number;
  creditos_esperados_hasta_semestre: number;
  porcentaje_avance_esperado: number;
  brecha_creditos: number;
  materias_acreditadas_conteo: number;
  materias_reprobadas_conteo: number;
  materias_en_curso_conteo: number;
  materias_pendientes_reticula: MateriaPlan[];
  reprobaciones_repetidas: ReprobacionRepetida[];
  inconsistencias_detectadas: string[];
};

/**
 * Normaliza nombres de materias eliminando espacios redundantes y espacios invisibles,
 * preservando la cadena original para visualización.
 */
export function normalizarNombreMateria(nombre: string): string {
  return nombre.replace(/\s+/g, ' ').trim();
}

/**
 * Normaliza claves de asignaturas eliminando guiones y espacios, en mayúsculas,
 * permitiendo comparar formatos como 'ACF-0901' y 'ACF0901' (Ámbar).
 */
export function normalizarClave(clave: string): string {
  return clave.replace(/[-\s]/g, '').toUpperCase();
}

/**
 * Genera una clave local determinista y única para cada materia de un plan,
 * evitando colisiones incluso si dos asignaturas comparten semestre y orden.
 */
export function generarClaveLocal(
  prefijoPlan: string,
  semestre: number,
  orden: number,
  ocurrenciaMismoOrden: number = 0,
): string {
  const semStr = String(semestre).padStart(2, '0');
  const ordStr = String(orden).padStart(2, '0');
  if (ocurrenciaMismoOrden === 0) {
    return `${prefijoPlan}-S${semStr}-O${ordStr}`;
  }
  const sufijoLetra = String.fromCharCode(65 + ocurrenciaMismoOrden); // B, C, D...
  return `${prefijoPlan}-S${semStr}-O${ordStr}${sufijoLetra}`;
}

/**
 * Agrupa y suma créditos y materias por semestre.
 */
export function calcularTotalesPlan(materias: MateriaPlan[]): {
  totalMaterias: number;
  totalCreditos: number;
  porSemestre: Record<number, { materias: number; creditos: number }>;
} {
  const porSemestre: Record<number, { materias: number; creditos: number }> = {};
  let totalCreditos = 0;

  for (const m of materias) {
    totalCreditos += m.creditos;
    if (!porSemestre[m.semestre]) {
      porSemestre[m.semestre] = { materias: 0, creditos: 0 };
    }
    porSemestre[m.semestre].materias += 1;
    porSemestre[m.semestre].creditos += m.creditos;
  }

  return {
    totalMaterias: materias.length,
    totalCreditos,
    porSemestre,
  };
}

/**
 * Calcula los créditos que un estudiante debería haber cursado hasta un semestre objetivo,
 * según la suma de las materias de los semestres 1 a N de la retícula.
 */
export function calcularCreditosEsperados(plan: PlanEstudio, semestreObjetivo: number): number {
  if (semestreObjetivo <= 0) return 0;
  return plan.materias
    .filter((m) => m.semestre <= semestreObjetivo)
    .reduce((sum, m) => sum + m.creditos, 0);
}

/**
 * Clasifica el estado académico de un registro individual de asignatura.
 */
export function clasificarRegistroAsignatura(
  registro: AsignaturaCursada,
  umbralAprobatorio: number = 70,
): EstadoAsignatura {
  if (registro.resultado === 'en_curso') {
    return 'en_curso';
  }
  if (registro.resultado === 'pendiente') {
    return 'pendiente';
  }
  if (registro.resultado === 'sin_registro' || registro.calificacion === null) {
    return 'sin_registro';
  }

  // Comprobación de inconsistencia lógica interna
  if (registro.resultado === 'aprobado' && registro.calificacion < umbralAprobatorio) {
    return 'inconsistencia';
  }
  if (registro.resultado === 'reprobado' && registro.calificacion >= umbralAprobatorio) {
    return 'inconsistencia';
  }

  if (registro.resultado === 'aprobado' && registro.calificacion >= umbralAprobatorio) {
    return 'acreditada';
  }
  if (registro.resultado === 'reprobado') {
    return 'no_acreditada';
  }

  return 'sin_registro';
}

/**
 * Calcula el avance curricular y reticular de un estudiante contra su plan de estudio.
 * Función pura, determinista y auditable.
 */
export function calcularAvanceEstudiante(
  plan: PlanEstudio,
  historial: AsignaturaCursada[],
  semestreActual: number,
  umbralAprobatorio: number = 70,
): ResumenAvance {
  const materiasAcreditadasClaves = new Set<string>();
  const materiasEnCursoClaves = new Set<string>();
  const inconsistencias: string[] = [];

  let creditosAcreditados = 0;
  let creditosEnCurso = 0;
  let creditosReprobados = 0;
  let materiasReprobadasConteo = 0;

  // Mapa para rastrear intentos de materias (para reprobación repetida)
  const intentosPorMateria = new Map<
    string,
    {
      nombre: string;
      oportunidades: number[];
      reprobaciones: number;
      acreditada: boolean;
    }
  >();

  for (const reg of historial) {
    const estado = clasificarRegistroAsignatura(reg, umbralAprobatorio);
    const claveAsignatura = reg.materia_plan_clave ?? reg.clave;
    const nombreAsignatura = reg.nombre ?? claveAsignatura;

    if (!intentosPorMateria.has(claveAsignatura)) {
      intentosPorMateria.set(claveAsignatura, {
        nombre: nombreAsignatura,
        oportunidades: [],
        reprobaciones: 0,
        acreditada: false,
      });
    }
    const infoMateria = intentosPorMateria.get(claveAsignatura)!;
    infoMateria.oportunidades.push(reg.oportunidad);

    if (estado === 'inconsistencia') {
      inconsistencias.push(
        `Asignatura ${claveAsignatura} (${nombreAsignatura}) presenta contradicción: calificación ${reg.calificacion} con resultado '${reg.resultado}' en periodo ${reg.periodo}.`,
      );
    } else if (estado === 'acreditada') {
      // Si no se había contado antes como acreditada (para evitar duplicar créditos si fue aprobada)
      if (!materiasAcreditadasClaves.has(claveAsignatura)) {
        materiasAcreditadasClaves.add(claveAsignatura);
        creditosAcreditados += reg.creditos;
      }
      infoMateria.acreditada = true;
    } else if (estado === 'en_curso') {
      if (!materiasEnCursoClaves.has(claveAsignatura)) {
        materiasEnCursoClaves.add(claveAsignatura);
        creditosEnCurso += reg.creditos;
      }
    } else if (estado === 'no_acreditada') {
      creditosReprobados += reg.creditos;
      materiasReprobadasConteo += 1;
      infoMateria.reprobaciones += 1;
    }
  }

  // Identificar reprobaciones repetidas (oportunidad >= 2 o más de 1 reprobación)
  const reprobacionesRepetidas: ReprobacionRepetida[] = [];
  for (const [clave, datos] of intentosPorMateria.entries()) {
    const maxOportunidad = Math.max(...datos.oportunidades, 1);
    if (maxOportunidad >= 2 || datos.reprobaciones > 1) {
      reprobacionesRepetidas.push({
        clave,
        nombre: datos.nombre,
        oportunidad_maxima: maxOportunidad,
        veces_cursada: datos.oportunidades.length,
        veces_reprobada: datos.reprobaciones,
      });
    }
  }

  // Identificar materias pendientes de la retícula hasta el semestre actual del estudiante
  const materiasPendientes: MateriaPlan[] = [];
  for (const matPlan of plan.materias) {
    if (matPlan.semestre <= semestreActual) {
      // Si no ha sido acreditada
      const normOficial = matPlan.clave_oficial ? normalizarClave(matPlan.clave_oficial) : null;
      const acreditada =
        materiasAcreditadasClaves.has(matPlan.clave_local) ||
        (matPlan.clave_oficial !== null && materiasAcreditadasClaves.has(matPlan.clave_oficial)) ||
        (normOficial !== null &&
          [...materiasAcreditadasClaves].some((c) => normalizarClave(c) === normOficial)) ||
        // Búsqueda por nombre normalizado
        [...intentosPorMateria.entries()].some(
          ([_, d]) =>
            d.acreditada &&
            normalizarNombreMateria(d.nombre).toLowerCase() ===
              matPlan.nombre_normalizado.toLowerCase(),
        );

      if (!acreditada) {
        materiasPendientes.push(matPlan);
      }
    }
  }

  const creditosPlan = plan.creditos_totales;
  const porcentajeReal =
    creditosPlan > 0 ? Math.min(100, Math.round((creditosAcreditados / creditosPlan) * 1000) / 10) : 0;

  const creditosEsperados = calcularCreditosEsperados(plan, semestreActual);
  const porcentajeEsperado =
    creditosPlan > 0 ? Math.min(100, Math.round((creditosEsperados / creditosPlan) * 1000) / 10) : 0;

  const brechaCreditos = Math.max(0, creditosEsperados - creditosAcreditados);

  return {
    creditos_plan_declarados: creditosPlan,
    creditos_acreditados: creditosAcreditados,
    creditos_en_curso: creditosEnCurso,
    creditos_reprobados: creditosReprobados,
    porcentaje_avance_real: porcentajeReal,
    creditos_esperados_hasta_semestre: creditosEsperados,
    porcentaje_avance_esperado: porcentajeEsperado,
    brecha_creditos: brechaCreditos,
    materias_acreditadas_conteo: materiasAcreditadasClaves.size,
    materias_reprobadas_conteo: materiasReprobadasConteo,
    materias_en_curso_conteo: materiasEnCursoClaves.size,
    materias_pendientes_reticula: materiasPendientes,
    reprobaciones_repetidas: reprobacionesRepetidas,
    inconsistencias_detectadas: inconsistencias,
  };
}

