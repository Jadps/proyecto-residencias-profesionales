export type NivelAlerta =
  | 'verde'
  | 'amarillo'
  | 'rojo'
  | 'informacion_insuficiente'
  | 'inconsistencia'
  | 'sin_historial';

export type EstadoDatos =
  | 'clasificado'
  | 'informacion_insuficiente'
  | 'inconsistencia'
  | 'sin_historial';

export type ResultadoAsignatura =
  | 'aprobado'
  | 'reprobado'
  | 'sin_registro'
  | 'en_curso'
  | 'pendiente';

export type AsignaturaHecho = {
  clave: string;
  calificacion: number | null;
  resultado: ResultadoAsignatura;
  oportunidad?: number;
};

export type ParcialHecho = {
  clave: string;
  numero: number;
  calificacion: number | null;
  exigible: boolean;
  acreditada: boolean | null;
};

export type CursoEspecialHecho = {
  clave: string;
  registrado: boolean;
};

export type HechosSemaforo = {
  periodo: string;
  periodoReferencia: string | null;
  asignaturasReferencia: AsignaturaHecho[];
  asignaturasActuales: AsignaturaHecho[];
  parcialesActuales: ParcialHecho[];
  cursoEspecial: CursoEspecialHecho[];
  antecedenteReprobacion: boolean;
  asignaturasEsperadasPeriodo: number;
  cargaInscritaReferencia?: number;
  esPrimerIngreso?: boolean;
  umbralAprobatorio?: number;
};

export type CondicionRegla =
  | { tipo: 'todas_acreditadas_anterior' }
  | { tipo: 'no_acreditadas_anterior'; exacto?: number; minimo?: number; maximo?: number }
  | { tipo: 'parciales_no_acreditados_misma_asignatura'; minimo: number }
  | { tipo: 'curso_especial_registrado' }
  | { tipo: 'antecedente_reprobacion_desempeno_actual_acreditado' }
  | { tipo: 'reprobacion_repetida'; oportunidad_minima: number }
  | { tipo: 'datos_faltantes' }
  | { tipo: 'inconsistencia' };

export type ReglaSemaforo = {
  codigo: string;
  version: string;
  prioridad: number;
  nivel: NivelAlerta;
  titulo: string;
  descripcion: string;
  condicion: CondicionRegla;
  accion: string;
  activa: boolean;
};

export type ReglaActivada = {
  codigo: string;
  titulo: string;
  nivel: NivelAlerta;
  prioridad: number;
  accion: string;
  detalle: string;
};

export type CoberturaDatos = {
  porcentaje: number;
  faltantes: string[];
  inconsistencias: string[];
  asignaturas_referencia: number;
  asignaturas_esperadas: number;
};

export type ResultadoEvaluacion = {
  version: string;
  estado_datos: EstadoDatos;
  nivel: NivelAlerta;
  puntos: number;
  reglas_activadas: ReglaActivada[];
  cobertura: CoberturaDatos;
  senales: string[];
  accion_sugerida: string;
};

const MENSAJE_INCONSISTENCIA =
  'Los datos del corte se contradicen entre sí; se bloquea la clasificación hasta validarlos.';
const MENSAJE_INSUFICIENTE =
  'Falta información indispensable del corte; no se presume acreditación ni reprobación.';
const MENSAJE_SIN_HISTORIAL =
  'Estudiante de primer ingreso sin historial académico previo para corte de referencia.';

/**
 * Evalúa el catálogo de reglas versionadas contra los hechos del estudiante.
 * Función pura: no consulta la base, para poder probarla y auditar cada decisión.
 */
export function evaluarReglas(
  hechos: HechosSemaforo,
  reglas: ReglaSemaforo[],
  version: string,
): ResultadoEvaluacion {
  const cobertura = calcularCobertura(hechos);
  const activadas: ReglaActivada[] = [];

  const estadoSistema = clasificarEstadoSistema(hechos, cobertura);
  if (estadoSistema) {
    let codigo = 'RA-07';
    let titulo = 'Faltan datos indispensables para el corte evaluado';
    let accion = 'Verificar la captura de datos antes de clasificar.';
    let detalle = cobertura.faltantes.join('; ');
    let senales = [MENSAJE_INSUFICIENTE, ...cobertura.faltantes];
    let prioridad = 100;

    if (estadoSistema === 'inconsistencia') {
      codigo = 'SIS-INC';
      titulo = 'Datos contradictorios en el corte';
      accion = 'Validar el origen del dato con Servicios Escolares antes de clasificar.';
      detalle = cobertura.inconsistencias.join('; ');
      senales = [MENSAJE_INCONSISTENCIA, ...cobertura.inconsistencias];
      prioridad = 100;
    } else if (estadoSistema === 'sin_historial') {
      codigo = 'SIS-INI';
      titulo = 'Primer ingreso institucional sin historial previo';
      accion = 'Acompañamiento tutorial de inducción e integración institucional.';
      detalle = MENSAJE_SIN_HISTORIAL;
      senales = [MENSAJE_SIN_HISTORIAL];
      prioridad = 0;
    } else {
      const reglaSistema = reglas.find((regla) => regla.codigo === codigo);
      if (reglaSistema) {
        titulo = reglaSistema.titulo;
        accion = reglaSistema.accion;
      }
    }

    activadas.push({
      codigo,
      titulo,
      nivel: estadoSistema,
      prioridad,
      accion,
      detalle,
    });
    return {
      version,
      estado_datos: estadoSistema,
      nivel: estadoSistema,
      puntos: prioridad,
      reglas_activadas: activadas,
      cobertura,
      senales,
      accion_sugerida: accion,
    };
  }

  for (const regla of reglas) {
    if (!regla.activa) continue;
    const coincide = evaluarCondicion(regla.condicion, hechos, cobertura);
    if (!coincide) continue;
    activadas.push({
      codigo: regla.codigo,
      titulo: regla.titulo,
      nivel: regla.nivel,
      prioridad: regla.prioridad,
      accion: regla.accion,
      detalle: detalleRegla(regla, hechos, cobertura),
    });
  }

  activadas.sort((a, b) => b.prioridad - a.prioridad);
  const nivel = activadas[0]?.nivel ?? 'verde';
  // P9: Los puntos corresponden a la prioridad máxima activada en el corte
  const puntos = activadas[0]?.prioridad ?? 0;

  return {
    version,
    estado_datos: 'clasificado',
    nivel,
    puntos,
    reglas_activadas: activadas,
    cobertura,
    senales: activadas.map((regla) => `${regla.codigo}: ${regla.titulo}`),
    accion_sugerida: activadas[0]?.accion ?? 'Mantener el seguimiento ordinario del periodo.',
  };
}

export function calcularCobertura(hechos: HechosSemaforo): CoberturaDatos {
  const faltantes: string[] = [];
  const inconsistencias: string[] = [];
  const umbral = hechos.umbralAprobatorio ?? 70;

  if (!hechos.periodoReferencia) {
    if (!hechos.esPrimerIngreso) {
      faltantes.push('No existe un periodo de referencia anterior para este corte.');
    }
  } else {
    if (hechos.asignaturasReferencia.length === 0) {
      faltantes.push('No hay resultados del periodo de referencia.');
    }
    const esperadas =
      hechos.cargaInscritaReferencia !== undefined
        ? Math.max(hechos.cargaInscritaReferencia, 1)
        : Math.max(hechos.asignaturasEsperadasPeriodo, hechos.asignaturasReferencia.length);

    if (hechos.asignaturasReferencia.length < esperadas) {
      faltantes.push(
        `Sólo ${hechos.asignaturasReferencia.length} de ${esperadas} asignaturas del periodo de referencia están registradas.`,
      );
    }
    for (const asignatura of hechos.asignaturasReferencia) {
      if (
        asignatura.resultado === 'sin_registro' ||
        asignatura.resultado === 'en_curso' ||
        asignatura.resultado === 'pendiente'
      ) {
        faltantes.push(`Sin registro del resultado de ${asignatura.clave} en el periodo de referencia.`);
      }
    }
  }

  const claves = new Set<string>();
  for (const asignatura of hechos.asignaturasActuales) {
    // P4: 'en_curso' y 'pendiente' son estados normales en el periodo actual.
    // Solo 'sin_registro' representa una ausencia irregular de captura.
    if (asignatura.resultado === 'sin_registro') {
      faltantes.push(`Sin registro del resultado actual de ${asignatura.clave}.`);
    }
  }
  for (const asignatura of hechos.asignaturasReferencia) {
    if (claves.has(asignatura.clave)) {
      inconsistencias.push(`La asignatura ${asignatura.clave} está duplicada en el periodo de referencia.`);
    }
    claves.add(asignatura.clave);
    if (asignatura.resultado === 'aprobado' && asignatura.calificacion !== null && asignatura.calificacion < umbral) {
      inconsistencias.push(
        `${asignatura.clave} figura aprobada con calificación ${asignatura.calificacion}.`,
      );
    }
    if (asignatura.resultado === 'reprobado' && asignatura.calificacion !== null && asignatura.calificacion >= umbral) {
      inconsistencias.push(
        `${asignatura.clave} figura reprobada con calificación ${asignatura.calificacion}.`,
      );
    }
  }

  for (const parcial of hechos.parcialesActuales) {
    if (parcial.exigible && parcial.calificacion === null) {
      faltantes.push(
        `Falta la calificación del parcial ${parcial.numero} de ${parcial.clave}, que ya es exigible.`,
      );
    }
    if (parcial.acreditada === true && parcial.calificacion !== null && parcial.calificacion < umbral) {
      inconsistencias.push(
        `El parcial ${parcial.numero} de ${parcial.clave} figura acreditado con calificación ${parcial.calificacion}.`,
      );
    }
    if (parcial.acreditada === false && parcial.calificacion !== null && parcial.calificacion >= umbral) {
      inconsistencias.push(
        `El parcial ${parcial.numero} de ${parcial.clave} figura no acreditado con calificación ${parcial.calificacion}.`,
      );
    }
  }

  const esperadas =
    hechos.cargaInscritaReferencia !== undefined
      ? Math.max(hechos.cargaInscritaReferencia, 1)
      : Math.max(hechos.asignaturasEsperadasPeriodo, 1);

  const validas = hechos.asignaturasReferencia.filter(
    (asignatura) => asignatura.resultado === 'aprobado' || asignatura.resultado === 'reprobado',
  ).length;
  const porcentaje = hechos.periodoReferencia
    ? Math.max(0, Math.min(100, Math.round((validas / esperadas) * 100)))
    : hechos.esPrimerIngreso
      ? 100
      : 0;

  return {
    porcentaje,
    faltantes: [...new Set(faltantes)],
    inconsistencias: [...new Set(inconsistencias)],
    asignaturas_referencia: hechos.asignaturasReferencia.length,
    asignaturas_esperadas: esperadas,
  };
}

function clasificarEstadoSistema(
  hechos: HechosSemaforo,
  cobertura: CoberturaDatos,
): 'informacion_insuficiente' | 'inconsistencia' | 'sin_historial' | null {
  if (cobertura.inconsistencias.length > 0) return 'inconsistencia';
  if (hechos.esPrimerIngreso && !hechos.periodoReferencia) {
    return 'sin_historial';
  }
  if (cobertura.faltantes.length > 0) return 'informacion_insuficiente';
  if (!hechos.periodoReferencia) return 'informacion_insuficiente';
  return null;
}

function evaluarCondicion(
  condicion: CondicionRegla,
  hechos: HechosSemaforo,
  cobertura: CoberturaDatos,
): boolean {
  const umbral = hechos.umbralAprobatorio ?? 70;
  switch (condicion.tipo) {
    case 'todas_acreditadas_anterior': {
      return (
        hechos.asignaturasReferencia.length > 0 &&
        hechos.asignaturasReferencia.every((asignatura) => asignatura.resultado === 'aprobado')
      );
    }
    case 'no_acreditadas_anterior': {
      const noAcreditadas = contarNoAcreditadas(hechos.asignaturasReferencia);
      if (condicion.exacto !== undefined) return noAcreditadas === condicion.exacto;
      if (condicion.minimo !== undefined && noAcreditadas < condicion.minimo) return false;
      if (condicion.maximo !== undefined && noAcreditadas > condicion.maximo) return false;
      return true;
    }
    case 'parciales_no_acreditados_misma_asignatura': {
      const porAsignatura = new Map<string, number>();
      for (const parcial of hechos.parcialesActuales) {
        if (!parcial.exigible) continue;
        const noAcreditado =
          parcial.acreditada === false ||
          (parcial.calificacion !== null && parcial.calificacion < umbral);
        if (!noAcreditado) continue;
        porAsignatura.set(parcial.clave, (porAsignatura.get(parcial.clave) ?? 0) + 1);
      }
      return [...porAsignatura.values()].some((total) => total >= condicion.minimo);
    }
    case 'curso_especial_registrado':
      return hechos.cursoEspecial.some((curso) => curso.registrado);
    case 'antecedente_reprobacion_desempeno_actual_acreditado': {
      if (!hechos.antecedenteReprobacion) return false;
      const referenciaAcreditada = hechos.asignaturasReferencia.every(
        (asignatura) => asignatura.resultado === 'aprobado',
      );
      const parcialesAcreditados = hechos.parcialesActuales
        .filter((parcial) => parcial.exigible)
        .every(
          (parcial) =>
            parcial.acreditada === true ||
            (parcial.calificacion !== null && parcial.calificacion >= umbral),
        );
      return referenciaAcreditada && parcialesAcreditados;
    }
    case 'reprobacion_repetida': {
      const minOportunidad = condicion.oportunidad_minima ?? 2;
      return hechos.asignaturasReferencia.some(
        (asignatura) =>
          asignatura.resultado === 'reprobado' &&
          (asignatura.oportunidad ?? 1) >= minOportunidad,
      );
    }
    case 'datos_faltantes':
      return cobertura.faltantes.length > 0;
    case 'inconsistencia':
      return cobertura.inconsistencias.length > 0;
    default:
      return false;
  }
}

function contarNoAcreditadas(asignaturas: AsignaturaHecho[]): number {
  return asignaturas.filter((asignatura) => asignatura.resultado === 'reprobado').length;
}

function detalleRegla(
  regla: ReglaSemaforo,
  hechos: HechosSemaforo,
  cobertura: CoberturaDatos,
): string {
  const condicion = regla.condicion;
  if (condicion.tipo === 'no_acreditadas_anterior') {
    const noAcreditadas = contarNoAcreditadas(hechos.asignaturasReferencia);
    return `${noAcreditadas} asignatura(s) no acreditada(s) en ${hechos.periodoReferencia}.`;
  }
  if (condicion.tipo === 'parciales_no_acreditados_misma_asignatura') {
    return 'Se detectaron parciales exigibles no acreditados en la misma asignatura.';
  }
  if (condicion.tipo === 'todas_acreditadas_anterior') {
    return `El periodo ${hechos.periodoReferencia} está completamente acreditado.`;
  }
  if (condicion.tipo === 'curso_especial_registrado') {
    return 'Hay un curso especial registrado; el nivel es provisional hasta validarlo.';
  }
  if (condicion.tipo === 'antecedente_reprobacion_desempeno_actual_acreditado') {
    return 'Hay antecedentes de reprobación, pero el corte de referencia está acreditado.';
  }
  if (condicion.tipo === 'reprobacion_repetida') {
    const repetidas = hechos.asignaturasReferencia.filter(
      (asignatura) =>
        asignatura.resultado === 'reprobado' &&
        (asignatura.oportunidad ?? 1) >= (condicion.oportunidad_minima ?? 2),
    );
    return `Asignatura(s) no acreditada(s) en oportunidad repetida (≥ ${condicion.oportunidad_minima}): ${repetidas.map((a) => a.clave).join(', ')}.`;
  }
  if (condicion.tipo === 'datos_faltantes') {
    return cobertura.faltantes.join('; ');
  }
  if (condicion.tipo === 'inconsistencia') {
    return cobertura.inconsistencias.join('; ');
  }
  return '';
}
