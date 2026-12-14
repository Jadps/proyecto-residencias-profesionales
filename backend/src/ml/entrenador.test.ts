import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  calcularMetricasBinarias,
  dividirEstratificado,
  ejecutarBenchmark,
  entrenarArbolBinario,
  predecirArbolBinario,
  type ModeloArbolBinario,
} from './entrenador';
import type { EjemploEntrenamiento } from './rasgos';

test('métricas de clasificación binaria', async (t) => {
  await t.test('calcula matriz de confusión y métricas exactas', () => {
    // 10 TP, 5 FP, 80 TN, 5 FN (total 100)
    const reales = [
      ...new Array(10).fill(1),
      ...new Array(5).fill(0),
      ...new Array(80).fill(0),
      ...new Array(5).fill(1),
    ];
    const preds = [
      ...new Array(10).fill(1),
      ...new Array(5).fill(1),
      ...new Array(80).fill(0),
      ...new Array(5).fill(0),
    ];

    const met = calcularMetricasBinarias(reales, preds);

    assert.equal(met.matriz_confusion.verdaderos_positivos, 10);
    assert.equal(met.matriz_confusion.falsos_positivos, 5);
    assert.equal(met.matriz_confusion.verdaderos_negativos, 80);
    assert.equal(met.matriz_confusion.falsos_negativos, 5);

    assert.equal(met.exactitud, 0.90);
    assert.equal(met.sensibilidad, 0.6667);
    assert.equal(met.precision, 0.6667);
    assert.equal(met.f1, 0.6667);
  });
});

test('partición estratificada de dataset', async (t) => {
  await t.test('preserva la proporción de clases en entrenamiento y prueba', () => {
    const ejemplos: EjemploEntrenamiento[] = [];
    for (let i = 0; i < 100; i += 1) {
      ejemplos.push({
        periodo_t: '2024-1',
        periodo_t1: '2024-2',
        etiqueta: i < 20 ? 1 : 0, // 20% clase positiva
        tasa_acreditacion_t1: i < 20 ? 0.6 : 1.0,
        rasgos: {
          semestre_t: 1,
          creditos_inscritos_t: 26,
          tasa_acreditacion_t: 1,
          promedio_t: 80,
          reprobadas_t: 0,
          reprobadas_acumuladas: 0,
          repeticiones_t: 0,
          delta_promedio: 0,
          periodos_con_reprobacion: 0,
          brecha_avance_pct: 0,
        },
      });
    }

    const { entrenamiento, prueba } = dividirEstratificado(ejemplos, 42, 0.30);

    assert.equal(entrenamiento.length + prueba.length, 100);
    assert.equal(prueba.length, 30);
    assert.equal(entrenamiento.length, 70);

    // Verificar proporción en prueba: ~6 positivos de 30 (20%)
    const posPrueba = prueba.filter((e) => e.etiqueta === 1).length;
    assert.equal(posPrueba, 6);
  });
});

test('entrenamiento y explicabilidad del Árbol CART', async (t) => {
  const rutaJson = path.resolve(__dirname, '../../datos/dataset-longitudinal.json');
  const raw = await readFile(rutaJson, 'utf-8');
  const { ejemplos } = JSON.parse(raw);

  const { entrenamiento, prueba } = dividirEstratificado(ejemplos, 42, 0.30);
  const modelo = entrenarArbolBinario(entrenamiento, prueba, {
    profundidadMaxima: 4,
    minimoMuestrasHoja: 10,
  });

  await t.test('construye un árbol válido con métricas consistentes', () => {
    assert.equal(modelo.algoritmo, 'arbol_cart');
    assert.ok(modelo.metricas_prueba.exactitud > 0.75, 'Exactitud en prueba debe ser > 75%');
    assert.ok(modelo.metricas_prueba.brier_score < 0.20, 'Brier score debe ser < 0.20');
  });

  await t.test('la inferencia produce reglas explicables legibles para tutores', () => {
    const estudianteEnRiesgo = {
      semestre_t: 2,
      creditos_inscritos_t: 22,
      tasa_acreditacion_t: 0.5,
      promedio_t: 65,
      reprobadas_t: 3,
      reprobadas_acumuladas: 4,
      repeticiones_t: 1,
      delta_promedio: -12,
      periodos_con_reprobacion: 1,
      brecha_avance_pct: 0.05,
    };

    const pred = predecirArbolBinario(modelo, estudianteEnRiesgo);

    assert.ok(pred.probabilidad > 0.50, 'Estudiante con bajo promedio y reprobadas debe tener probabilidad > 50%');
    assert.equal(pred.prediccion, 1);
    assert.ok(pred.reglas.length >= 1, 'Debe incluir al menos una regla de decisión');
  });
});

test('benchmarking y persistencia del modelo en disco', async (t) => {
  const rutaModelo = path.resolve(__dirname, '../../datos/modelo-arbol.json');
  const raw = await readFile(rutaModelo, 'utf-8');
  const modeloCargado: ModeloArbolBinario = JSON.parse(raw);

  await t.test('el archivo modelo-arbol.json es válido y está listo para producción', () => {
    assert.equal(modeloCargado.algoritmo, 'arbol_cart');
    assert.equal(modeloCargado.variable_objetivo, 'acreditacion_insuficiente_t1');
    assert.ok(modeloCargado.rasgos.length === 10);
    assert.ok(modeloCargado.metricas_prueba.exactitud >= 0.80);
  });
});
