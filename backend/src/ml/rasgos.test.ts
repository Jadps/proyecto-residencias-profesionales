import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import type { AsignaturaCursada } from '../academico/avance';
import { cargarPlanEstudioItic } from '../academico/reticula.loader';
import {
  calcularEtiquetaObjetivo,
  compararPeriodos,
  extraerParesLongitudinales,
  extraerRasgosPeriodo,
} from './rasgos';

test('orden cronológico de periodos', async (t) => {
  await t.test('ordena periodos por año y ciclo', () => {
    const periodos = ['2025-2', '2024-1', '2026-1', '2024-2', '2025-1'];
    periodos.sort(compararPeriodos);
    assert.deepEqual(periodos, ['2024-1', '2024-2', '2025-1', '2025-2', '2026-1']);
  });
});

test('paridad de extracción de rasgos con casos canónicos', async (t) => {
  const rutaCasos = path.resolve(__dirname, '../../datos/casos-rasgos-prueba.json');
  const contenido = await readFile(rutaCasos, 'utf-8');
  const { casos } = JSON.parse(contenido);

  for (const c of casos) {
    await t.test(`caso: ${c.id} - ${c.descripcion}`, () => {
      const rasgos = extraerRasgosPeriodo(c.historial as AsignaturaCursada[], c.periodo_t);

      assert.equal(rasgos.semestre_t, c.rasgos_esperados.semestre_t, 'semestre_t');
      assert.equal(rasgos.creditos_inscritos_t, c.rasgos_esperados.creditos_inscritos_t, 'creditos_inscritos_t');
      assert.equal(rasgos.tasa_acreditacion_t, c.rasgos_esperados.tasa_acreditacion_t, 'tasa_acreditacion_t');
      assert.equal(rasgos.promedio_t, c.rasgos_esperados.promedio_t, 'promedio_t');
      assert.equal(rasgos.reprobadas_t, c.rasgos_esperados.reprobadas_t, 'reprobadas_t');
      assert.equal(rasgos.reprobadas_acumuladas, c.rasgos_esperados.reprobadas_acumuladas, 'reprobadas_acumuladas');
      assert.equal(rasgos.repeticiones_t, c.rasgos_esperados.repeticiones_t, 'repeticiones_t');
      assert.equal(rasgos.delta_promedio, c.rasgos_esperados.delta_promedio, 'delta_promedio');
      assert.equal(rasgos.periodos_con_reprobacion, c.rasgos_esperados.periodos_con_reprobacion, 'periodos_con_reprobacion');
    });
  }
});

test('cálculo de etiqueta objetivo en periodo T+1', async (t) => {
  const rutaCasos = path.resolve(__dirname, '../../datos/casos-rasgos-prueba.json');
  const contenido = await readFile(rutaCasos, 'utf-8');
  const { casos_etiqueta } = JSON.parse(contenido);

  for (const c of casos_etiqueta) {
    await t.test(`etiqueta: ${c.id}`, () => {
      const res = calcularEtiquetaObjetivo(c.registros_t1 as AsignaturaCursada[], c.periodo_t1);

      assert.equal(res.valida, c.esperado.valida, 'valida');
      assert.equal(res.etiqueta, c.esperado.etiqueta, 'etiqueta');
      assert.equal(res.creditos_inscritos, c.esperado.creditos_inscritos, 'creditos_inscritos');
      assert.equal(res.creditos_acreditados, c.esperado.creditos_acreditados, 'creditos_acreditados');

      if (c.esperado.tasa_acreditacion !== undefined) {
        assert.equal(res.tasa_acreditacion, c.esperado.tasa_acreditacion, 'tasa_acreditacion');
      }
    });
  }

  await t.test('sensibilidad de umbral (0.70, 0.80, 0.90)', () => {
    // 30 inscritos, 23 acreditados = 23/30 = 0.7667
    const historial: AsignaturaCursada[] = [
      { clave: 'M1', periodo: '2025-2', creditos: 15, calificacion: 80, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'M2', periodo: '2025-2', creditos: 8, calificacion: 85, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'M3', periodo: '2025-2', creditos: 7, calificacion: 50, resultado: 'reprobado', oportunidad: 1 },
    ];

    // Con umbral 0.80: 0.7667 < 0.80 -> insuficiente (1)
    const res80 = calcularEtiquetaObjetivo(historial, '2025-2', 0.80);
    assert.equal(res80.etiqueta, 1);

    // Con umbral 0.70: 0.7667 >= 0.70 -> suficiente (0)
    const res70 = calcularEtiquetaObjetivo(historial, '2025-2', 0.70);
    assert.equal(res70.etiqueta, 0);

    // Con umbral 0.90: 0.7667 < 0.90 -> insuficiente (1)
    const res90 = calcularEtiquetaObjetivo(historial, '2025-2', 0.90);
    assert.equal(res90.etiqueta, 1);
  });
});

test('extracción de pares longitudinales y brecha curricular', async (t) => {
  const plan = await cargarPlanEstudioItic();

  const historial: AsignaturaCursada[] = [
    // 2024-1 (Semestre 1 completo de ITIC: 26 créditos)
    { clave: 'ACF0901', periodo: '2024-1', semestre_cursado: 1, creditos: 5, calificacion: 85, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'AEF1032', periodo: '2024-1', semestre_cursado: 1, creditos: 5, calificacion: 90, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'TIF1019', periodo: '2024-1', semestre_cursado: 1, creditos: 5, calificacion: 80, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'TIP1017', periodo: '2024-1', semestre_cursado: 1, creditos: 3, calificacion: 95, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'ACA0907', periodo: '2024-1', semestre_cursado: 1, creditos: 4, calificacion: 75, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'ACC0906', periodo: '2024-1', semestre_cursado: 1, creditos: 4, calificacion: 88, resultado: 'aprobado', oportunidad: 1 },

    // 2024-2 (Semestre 2: 29 créditos inscritos, reprueba Cálculo Integral ACF0902)
    { clave: 'ACF0902', periodo: '2024-2', semestre_cursado: 2, creditos: 5, calificacion: 55, resultado: 'reprobado', oportunidad: 1 },
    { clave: 'AEB1054', periodo: '2024-2', semestre_cursado: 2, creditos: 5, calificacion: 80, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'TIF1020', periodo: '2024-2', semestre_cursado: 2, creditos: 5, calificacion: 82, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'ACF0903', periodo: '2024-2', semestre_cursado: 2, creditos: 5, calificacion: 85, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'TIF1009', periodo: '2024-2', semestre_cursado: 2, creditos: 5, calificacion: 78, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'AEC1053', periodo: '2024-2', semestre_cursado: 2, creditos: 4, calificacion: 90, resultado: 'aprobado', oportunidad: 1 },

    // 2025-1 (Semestre 3: acredita 19 de 27 créditos -> insuficiente)
    { clave: 'TIE1018', periodo: '2025-1', semestre_cursado: 3, creditos: 4, calificacion: 70, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'TID1012', periodo: '2025-1', semestre_cursado: 3, creditos: 5, calificacion: 80, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'AEF1031', periodo: '2025-1', semestre_cursado: 3, creditos: 5, calificacion: 50, resultado: 'reprobado', oportunidad: 1 },
    { clave: 'TIC1002', periodo: '2025-1', semestre_cursado: 3, creditos: 4, calificacion: 85, resultado: 'aprobado', oportunidad: 1 },
    { clave: 'TIC1011', periodo: '2025-1', semestre_cursado: 3, creditos: 4, calificacion: 55, resultado: 'reprobado', oportunidad: 1 },
    { clave: 'ACD0908', periodo: '2025-1', semestre_cursado: 3, creditos: 5, calificacion: 75, resultado: 'aprobado', oportunidad: 1 },
  ];

  await t.test('calcula brecha curricular con plan de estudio', () => {
    // Al corte 2024-1: 26 acreditados de 26 esperados -> brecha = 0
    const rasgosP1 = extraerRasgosPeriodo(historial, '2024-1', plan);
    assert.equal(rasgosP1.brecha_avance_pct, 0.0);

    // Al corte 2024-2: esperados sem 1+2 = 26 + 30 = 56. Acreditados = 26 + 24 = 50.
    // Brecha = 6 créditos / 260 = 0.0231
    const rasgosP2 = extraerRasgosPeriodo(historial, '2024-2', plan);
    assert.equal(rasgosP2.brecha_avance_pct, 0.0231);
  });

  await t.test('extrae pares longitudinales válidos', () => {
    const pares = extraerParesLongitudinales(historial, plan, { estudianteId: 'EST-PILOTO' });
    assert.equal(pares.length, 2, 'Debe haber 2 pares: (2024-1 -> 2024-2) y (2024-2 -> 2025-1)');

    // Par 1: T=2024-1 predice T+1=2024-2 (24/29 = 0.8276 >= 0.80 -> etiqueta 0)
    assert.equal(pares[0].periodo_t, '2024-1');
    assert.equal(pares[0].periodo_t1, '2024-2');
    assert.equal(pares[0].etiqueta, 0);

    // Par 2: T=2024-2 predice T+1=2025-1 (18/27 = 0.6667 < 0.80 -> etiqueta 1)
    assert.equal(pares[1].periodo_t, '2024-2');
    assert.equal(pares[1].periodo_t1, '2025-1');
    assert.equal(pares[1].etiqueta, 1);
  });
});
