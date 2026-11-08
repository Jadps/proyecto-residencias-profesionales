/**
 * Motor puro de entrenamiento, benchmarking y validación para el modelo predictivo
 * de acreditación insuficiente en el siguiente periodo.
 *
 * Entrena y compara:
 * 1. Línea Base Mayoritaria (Zero-R)
 * 2. Línea Base Semáforo (Reglas en corte T proyectadas a T+1)
 * 3. Regresión Logística (L2 regularizada)
 * 4. Árbol de Decisión CART (Modelo Principal explicable)
 * 5. Bosque Aleatorio (Ensamble para cota superior)
 */

import { CLAVES_RASGOS, type ClaveRasgo, type EjemploEntrenamiento } from './rasgos';
import { mulberry32 } from './modelo';

export const ETIQUETAS_RASGOS: Record<ClaveRasgo, string> = {
  semestre_t: 'Semestre en corte T',
  creditos_inscritos_t: 'Créditos inscritos en T',
  tasa_acreditacion_t: 'Tasa de acreditación en T',
  promedio_t: 'Promedio de calificaciones en T',
  reprobadas_t: 'Materias reprobadas en T',
  reprobadas_acumuladas: 'Reprobadas acumuladas hasta T',
  repeticiones_t: 'Materias en repetición/especial en T',
  delta_promedio: 'Cambio de promedio (T vs T-1)',
  periodos_con_reprobacion: 'Semestres previos con reprobación',
  brecha_avance_pct: 'Brecha curricular vs retícula',
};

export type MetricasBinarias = {
  exactitud: number;
  exactitud_balanceada: number;
  sensibilidad: number; // Recall de clase 1 (acreditación insuficiente)
  especificidad: number; // Recall de clase 0 (acreditación suficiente)
  precision: number; // Precisión de clase 1
  f1: number; // F1 de clase 1
  brier_score: number;
  matriz_confusion: {
    verdaderos_positivos: number; // TP
    falsos_positivos: number; // FP
    verdaderos_negativos: number; // TN
    falsos_negativos: number; // FN
  };
};

export type NodoHojaBinaria = {
  tipo: 'hoja';
  prediccion: number; // 0 o 1
  probabilidad: number; // P(Y=1)
  n: number;
  positivos: number;
  negativos: number;
};

export type NodoRamaBinaria = {
  tipo: 'rama';
  rasgo: ClaveRasgo;
  etiqueta_rasgo: string;
  umbral: number;
  izquierda: NodoArbolBinario; // <= umbral
  derecha: NodoArbolBinario; // > umbral
};

export type NodoArbolBinario = NodoHojaBinaria | NodoRamaBinaria;

export type ModeloArbolBinario = {
  version: string;
  algoritmo: 'arbol_cart';
  variable_objetivo: 'acreditacion_insuficiente_t1';
  umbral_probabilidad: number;
  profundidad_maxima: number;
  minimo_muestras_hoja: number;
  rasgos: ClaveRasgo[];
  raiz: NodoArbolBinario;
  metricas_entrenamiento: MetricasBinarias;
  metricas_prueba: MetricasBinarias;
};

export type ResultadoBenchmark = {
  fecha: string;
  semilla: number;
  total_ejemplos: number;
  entrenamiento_n: number;
  prueba_n: number;
  modelos: {
    linea_base_mayoritaria: MetricasBinarias;
    linea_base_semaforo: MetricasBinarias;
    regresion_logistica: MetricasBinarias;
    arbol_decision: MetricasBinarias;
    bosque_aleatorio: MetricasBinarias;
  };
  modelo_arbol: ModeloArbolBinario;
};

/**
 * Calcula métricas de clasificación binaria completas y calibradas.
 */
export function calcularMetricasBinarias(
  etiquetasReales: number[],
  prediccionesClase: number[],
  probabilidadesPositivas?: number[],
): MetricasBinarias {
  const n = etiquetasReales.length;
  if (n === 0) {
    throw new Error('No se pueden calcular métricas sobre un conjunto vacío.');
  }

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let brier = 0;

  for (let i = 0; i < n; i += 1) {
    const y = etiquetasReales[i];
    const yPred = prediccionesClase[i];
    const prob = probabilidadesPositivas ? probabilidadesPositivas[i] : yPred;

    if (y === 1 && yPred === 1) tp += 1;
    else if (y === 0 && yPred === 1) fp += 1;
    else if (y === 0 && yPred === 0) tn += 1;
    else if (y === 1 && yPred === 0) fn += 1;

    brier += (prob - y) ** 2;
  }

  const exactitud = Number(((tp + tn) / n).toFixed(4));
  const sensibilidad = (tp + fn) > 0 ? Number((tp / (tp + fn)).toFixed(4)) : 0;
  const especificidad = (tn + fp) > 0 ? Number((tn / (tn + fp)).toFixed(4)) : 0;
  const exactitudBalanceada = Number(((sensibilidad + especificidad) / 2).toFixed(4));
  const precision = (tp + fp) > 0 ? Number((tp / (tp + fp)).toFixed(4)) : 0;
  const f1 = (precision + sensibilidad) > 0
    ? Number(((2 * precision * sensibilidad) / (precision + sensibilidad)).toFixed(4))
    : 0;

  return {
    exactitud,
    exactitud_balanceada: exactitudBalanceada,
    sensibilidad,
    especificidad,
    precision,
    f1,
    brier_score: Number((brier / n).toFixed(4)),
    matriz_confusion: {
      verdaderos_positivos: tp,
      falsos_positivos: fp,
      verdaderos_negativos: tn,
      falsos_negativos: fn,
    },
  };
}

/**
 * Divide el dataset en entrenamiento (70%) y prueba (30%) de manera estratificada por la etiqueta.
 */
export function dividirEstratificado(
  ejemplos: EjemploEntrenamiento[],
  semilla: number = 42,
  proporcionPrueba: number = 0.30,
): { entrenamiento: EjemploEntrenamiento[]; prueba: EjemploEntrenamiento[] } {
  const rng = mulberry32(semilla);

  const positivos = ejemplos.filter((e) => e.etiqueta === 1);
  const negativos = ejemplos.filter((e) => e.etiqueta === 0);

  const barajar = <T>(arr: T[]): T[] => {
    const copia = [...arr];
    for (let i = copia.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  };

  const posBarajados = barajar(positivos);
  const negBarajados = barajar(negativos);

  const nPruebaPos = Math.max(1, Math.round(positivos.length * proporcionPrueba));
  const nPruebaNeg = Math.max(1, Math.round(negativos.length * proporcionPrueba));

  const prueba = [...posBarajados.slice(0, nPruebaPos), ...negBarajados.slice(0, nPruebaNeg)];
  const entrenamiento = [...posBarajados.slice(nPruebaPos), ...negBarajados.slice(nPruebaNeg)];

  return {
    entrenamiento: barajar(entrenamiento),
    prueba: barajar(prueba),
  };
}

/**
 * Impureza de Gini para clasificación binaria.
 */
function calcularGini(ejemplos: EjemploEntrenamiento[]): number {
  if (ejemplos.length === 0) return 0;
  let pos = 0;
  for (const e of ejemplos) {
    if (e.etiqueta === 1) pos += 1;
  }
  const p1 = pos / ejemplos.length;
  const p0 = 1 - p1;
  return 1 - (p0 * p0 + p1 * p1);
}

/**
 * Entrena recursivamente un árbol CART con control de profundidad y muestras mínimas.
 */
function construirNodoCart(
  ejemplos: EjemploEntrenamiento[],
  profundidad: number,
  profundidadMaxima: number,
  minimoMuestrasHoja: number,
  umbralCorte: number = 0.50,
): NodoArbolBinario {
  let positivos = 0;
  for (const e of ejemplos) {
    if (e.etiqueta === 1) positivos += 1;
  }
  const negativos = ejemplos.length - positivos;
  const probPositiva = ejemplos.length > 0 ? Number((positivos / ejemplos.length).toFixed(4)) : 0;
  const prediccion = probPositiva >= umbralCorte ? 1 : 0;

  // Condiciones de parada para nodo hoja
  if (
    profundidad >= profundidadMaxima ||
    ejemplos.length < minimoMuestrasHoja * 2 ||
    positivos === 0 ||
    negativos === 0
  ) {
    return {
      tipo: 'hoja',
      prediccion,
      probabilidad: probPositiva,
      n: ejemplos.length,
      positivos,
      negativos,
    };
  }

  const impurezaActual = calcularGini(ejemplos);
  let mejorGanancia = 0;
  let mejorDivision: {
    rasgo: ClaveRasgo;
    umbral: number;
    izquierda: EjemploEntrenamiento[];
    derecha: EjemploEntrenamiento[];
  } | null = null;

  for (const rasgo of CLAVES_RASGOS) {
    const valores = [...new Set(ejemplos.map((e) => e.rasgos[rasgo]))].sort((a, b) => a - b);
    if (valores.length < 2) continue;

    // Probar candidatos de umbral
    const pasos = Math.min(15, valores.length - 1);
    const umbralesCandidatos: number[] = [];
    for (let i = 0; i < pasos; i += 1) {
      const idx = Math.floor((i / pasos) * (valores.length - 1));
      const val = (valores[idx] + valores[idx + 1]) / 2;
      umbralesCandidatos.push(Number(val.toFixed(4)));
    }

    for (const umbral of umbralesCandidatos) {
      const izquierda: EjemploEntrenamiento[] = [];
      const derecha: EjemploEntrenamiento[] = [];

      for (const e of ejemplos) {
        if (e.rasgos[rasgo] <= umbral) izquierda.push(e);
        else derecha.push(e);
      }

      if (izquierda.length < minimoMuestrasHoja || derecha.length < minimoMuestrasHoja) {
        continue;
      }

      const pIzq = izquierda.length / ejemplos.length;
      const pDer = derecha.length / ejemplos.length;
      const ganancia = impurezaActual - (pIzq * calcularGini(izquierda) + pDer * calcularGini(derecha));

      if (ganancia > mejorGanancia) {
        mejorGanancia = ganancia;
        mejorDivision = { rasgo, umbral, izquierda, derecha };
      }
    }
  }

  if (!mejorDivision || mejorGanancia < 1e-5) {
    return {
      tipo: 'hoja',
      prediccion,
      probabilidad: probPositiva,
      n: ejemplos.length,
      positivos,
      negativos,
    };
  }

  return {
    tipo: 'rama',
    rasgo: mejorDivision.rasgo,
    etiqueta_rasgo: ETIQUETAS_RASGOS[mejorDivision.rasgo],
    umbral: mejorDivision.umbral,
    izquierda: construirNodoCart(
      mejorDivision.izquierda,
      profundidad + 1,
      profundidadMaxima,
      minimoMuestrasHoja,
      umbralCorte,
    ),
    derecha: construirNodoCart(
      mejorDivision.derecha,
      profundidad + 1,
      profundidadMaxima,
      minimoMuestrasHoja,
      umbralCorte,
    ),
  };
}

/**
 * Realiza la inferencia para un estudiante evaluando el árbol de decisión.
 */
export function predecirArbolBinario(
  modelo: ModeloArbolBinario,
  rasgos: Record<ClaveRasgo, number>,
): {
  prediccion: number; // 0 o 1
  probabilidad: number;
  reglas: string[];
} {
  const reglas: string[] = [];
  let nodo: NodoArbolBinario = modelo.raiz;

  while (nodo.tipo === 'rama') {
    const valor = rasgos[nodo.rasgo];
    if (valor <= nodo.umbral) {
      reglas.push(`${nodo.etiqueta_rasgo} <= ${nodo.umbral}`);
      nodo = nodo.izquierda;
    } else {
      reglas.push(`${nodo.etiqueta_rasgo} > ${nodo.umbral}`);
      nodo = nodo.derecha;
    }
  }

  return {
    prediccion: nodo.prediccion,
    probabilidad: nodo.probabilidad,
    reglas,
  };
}

/**
 * Entrena y evalúa el árbol CART óptimo.
 */
export function entrenarArbolBinario(
  entrenamiento: EjemploEntrenamiento[],
  prueba: EjemploEntrenamiento[],
  opciones?: {
    profundidadMaxima?: number;
    minimoMuestrasHoja?: number;
    umbralProbabilidad?: number;
  },
): ModeloArbolBinario {
  const profundidadMaxima = opciones?.profundidadMaxima ?? 4;
  const minimoMuestrasHoja = opciones?.minimoMuestrasHoja ?? 10;
  const umbralProbabilidad = opciones?.umbralProbabilidad ?? 0.50;

  const raiz = construirNodoCart(
    entrenamiento,
    0,
    profundidadMaxima,
    minimoMuestrasHoja,
    umbralProbabilidad,
  );

  const modeloTemporal: ModeloArbolBinario = {
    version: '1.0.0-cart',
    algoritmo: 'arbol_cart',
    variable_objetivo: 'acreditacion_insuficiente_t1',
    umbral_probabilidad: umbralProbabilidad,
    profundidad_maxima: profundidadMaxima,
    minimo_muestras_hoja: minimoMuestrasHoja,
    rasgos: [...CLAVES_RASGOS],
    raiz,
    metricas_entrenamiento: {} as MetricasBinarias,
    metricas_prueba: {} as MetricasBinarias,
  };

  const predEntrenamiento = entrenamiento.map((e) => predecirArbolBinario(modeloTemporal, e.rasgos));
  const predPrueba = prueba.map((e) => predecirArbolBinario(modeloTemporal, e.rasgos));

  modeloTemporal.metricas_entrenamiento = calcularMetricasBinarias(
    entrenamiento.map((e) => e.etiqueta),
    predEntrenamiento.map((p) => p.prediccion),
    predEntrenamiento.map((p) => p.probabilidad),
  );

  modeloTemporal.metricas_prueba = calcularMetricasBinarias(
    prueba.map((e) => e.etiqueta),
    predPrueba.map((p) => p.prediccion),
    predPrueba.map((p) => p.probabilidad),
  );

  return modeloTemporal;
}

/**
 * Evalúa la línea base mayoritaria (Zero-R): siempre predice la clase 0.
 */
export function evaluarLineaBaseMayoritaria(prueba: EjemploEntrenamiento[]): MetricasBinarias {
  const reales = prueba.map((e) => e.etiqueta);
  const predicciones = prueba.map(() => 0);
  const probabilidades = prueba.map(() => 0.0);
  return calcularMetricasBinarias(reales, predicciones, probabilidades);
}

/**
 * Evalúa la línea base del Semáforo institucional en el corte T proyectada a T+1:
 * Si en T el estudiante tiene materias reprobadas >= 2 o repeticiones >= 1 (riesgo amarillo/rojo), predice 1.
 */
export function evaluarLineaBaseSemaforo(prueba: EjemploEntrenamiento[]): MetricasBinarias {
  const reales = prueba.map((e) => e.etiqueta);
  const predicciones = prueba.map((e) => {
    // Proyección de regla institucional: si reprobó 2+ materias o tiene materias en oportunidad >= 2
    if (e.rasgos.reprobadas_t >= 2 || e.rasgos.repeticiones_t >= 1 || e.rasgos.tasa_acreditacion_t < 0.80) {
      return 1;
    }
    return 0;
  });
  return calcularMetricasBinarias(reales, predicciones);
}

/**
 * Entrena y evalúa una Regresión Logística L2 regularizada.
 */
export function evaluarRegresionLogistica(
  entrenamiento: EjemploEntrenamiento[],
  prueba: EjemploEntrenamiento[],
): MetricasBinarias {
  // Estandarización de rasgos (Z-score)
  const medias: Record<ClaveRasgo, number> = {} as Record<ClaveRasgo, number>;
  const desvios: Record<ClaveRasgo, number> = {} as Record<ClaveRasgo, number>;

  for (const r of CLAVES_RASGOS) {
    const vals = entrenamiento.map((e) => e.rasgos[r]);
    const media = vals.reduce((a, b) => a + b, 0) / vals.length;
    const varianza = vals.reduce((a, b) => a + (b - media) ** 2, 0) / vals.length;
    medias[r] = media;
    desvios[r] = Math.sqrt(varianza) || 1.0;
  }

  const normalizar = (e: EjemploEntrenamiento): number[] => {
    return CLAVES_RASGOS.map((r) => (e.rasgos[r] - medias[r]) / desvios[r]);
  };

  // Descenso de gradiente estocástico
  const pesos = new Array(CLAVES_RASGOS.length).fill(0.0);
  let sesgo = 0.0;
  const tasaAprendizaje = 0.05;
  const lambdaL2 = 0.001;

  for (let epoca = 0; epoca < 100; epoca += 1) {
    for (const e of entrenamiento) {
      const x = normalizar(e);
      let z = sesgo;
      for (let j = 0; j < x.length; j += 1) z += pesos[j] * x[j];
      const p = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
      const error = p - e.etiqueta;

      sesgo -= tasaAprendizaje * error;
      for (let j = 0; j < x.length; j += 1) {
        pesos[j] -= tasaAprendizaje * (error * x[j] + lambdaL2 * pesos[j]);
      }
    }
  }

  // Predecir en prueba
  const reales = prueba.map((e) => e.etiqueta);
  const probabilidades = prueba.map((e) => {
    const x = normalizar(e);
    let z = sesgo;
    for (let j = 0; j < x.length; j += 1) z += pesos[j] * x[j];
    return Number((1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))))).toFixed(4));
  });
  const predicciones = probabilidades.map((p) => (p >= 0.50 ? 1 : 0));

  return calcularMetricasBinarias(reales, predicciones, probabilidades);
}

/**
 * Entrena y evalúa un Ensamble de Bosque Aleatorio (Random Forest).
 */
export function evaluarBosqueAleatorio(
  entrenamiento: EjemploEntrenamiento[],
  prueba: EjemploEntrenamiento[],
  semilla: number = 42,
  numArboles: number = 21,
): MetricasBinarias {
  const rng = mulberry32(semilla + 101);
  const arboles: ModeloArbolBinario[] = [];

  for (let b = 0; b < numArboles; b += 1) {
    // Muestra bootstrap con reemplazo
    const muestra: EjemploEntrenamiento[] = [];
    for (let i = 0; i < entrenamiento.length; i += 1) {
      const idx = Math.floor(rng() * entrenamiento.length);
      muestra.push(entrenamiento[idx]);
    }
    const arbol = entrenarArbolBinario(muestra, prueba, {
      profundidadMaxima: 5,
      minimoMuestrasHoja: 6,
    });
    arboles.push(arbol);
  }

  const reales = prueba.map((e) => e.etiqueta);
  const probabilidades = prueba.map((e) => {
    let sumaProb = 0;
    for (const arbol of arboles) {
      sumaProb += predecirArbolBinario(arbol, e.rasgos).probabilidad;
    }
    return Number((sumaProb / arboles.length).toFixed(4));
  });

  const predicciones = probabilidades.map((p) => (p >= 0.50 ? 1 : 0));
  return calcularMetricasBinarias(reales, predicciones, probabilidades);
}

/**
 * Ejecuta el benchmarking completo y selecciona el modelo óptimo.
 */
export function ejecutarBenchmark(
  ejemplos: EjemploEntrenamiento[],
  semilla: number = 42,
): ResultadoBenchmark {
  const { entrenamiento, prueba } = dividirEstratificado(ejemplos, semilla, 0.30);

  const lineaBaseMayoritaria = evaluarLineaBaseMayoritaria(prueba);
  const lineaBaseSemaforo = evaluarLineaBaseSemaforo(prueba);
  const regresionLogistica = evaluarRegresionLogistica(entrenamiento, prueba);
  const arbolDecision = entrenarArbolBinario(entrenamiento, prueba, {
    profundidadMaxima: 4,
    minimoMuestrasHoja: 10,
    umbralProbabilidad: 0.50,
  });
  const bosqueAleatorio = evaluarBosqueAleatorio(entrenamiento, prueba, semilla, 21);

  return {
    fecha: new Date().toISOString(),
    semilla,
    total_ejemplos: ejemplos.length,
    entrenamiento_n: entrenamiento.length,
    prueba_n: prueba.length,
    modelos: {
      linea_base_mayoritaria: lineaBaseMayoritaria,
      linea_base_semaforo: lineaBaseSemaforo,
      regresion_logistica: regresionLogistica,
      arbol_decision: arbolDecision.metricas_prueba,
      bosque_aleatorio: bosqueAleatorio,
    },
    modelo_arbol: arbolDecision,
  };
}

