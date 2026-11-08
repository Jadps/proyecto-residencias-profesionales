import assert from 'node:assert/strict';
import test from 'node:test';
import { cargarPlanEstudioItic } from '../academico/reticula.loader';
import { simularDatasetLongitudinal } from './generador-dataset';

test('generador de dataset longitudinal sintético', async (t) => {
  const plan = await cargarPlanEstudioItic();

  await t.test('es determinista y reproducible con la misma semilla', () => {
    const resA = simularDatasetLongitudinal(plan, { semilla: 42 });
    const resB = simularDatasetLongitudinal(plan, { semilla: 42 });

    assert.equal(resA.resumen.total_estudiantes, resB.resumen.total_estudiantes);
    assert.equal(resA.resumen.total_pares_longitudinales, resB.resumen.total_pares_longitudinales);
    assert.equal(resA.resumen.etiqueta_1_insuficiente, resB.resumen.etiqueta_1_insuficiente);
    assert.equal(resA.ejemplos.length, resB.ejemplos.length);
    assert.deepEqual(resA.ejemplos[0], resB.ejemplos[0]);
    assert.deepEqual(resA.ejemplos[resA.ejemplos.length - 1], resB.ejemplos[resB.ejemplos.length - 1]);
  });

  await t.test('cumple estrictamente las reglas académicas institucionales del TecNM', () => {
    const res = simularDatasetLongitudinal(plan, { semilla: 42 });

    for (const est of res.estudiantes) {
      // Agrupar materias por periodo para verificar carga
      const porPeriodo = new Map<string, number>();

      for (const reg of est.historial) {
        // Regla 1: Umbral de acreditación 70
        if (reg.resultado === 'aprobado') {
          assert.ok(
            reg.calificacion !== null && reg.calificacion >= 70,
            `Materia ${reg.clave} aprobada con calif < 70 (${reg.calificacion})`,
          );
        } else if (reg.resultado === 'reprobado') {
          assert.ok(
            reg.calificacion !== null && reg.calificacion < 70,
            `Materia ${reg.clave} reprobada con calif >= 70 (${reg.calificacion})`,
          );
        }

        // Regla 2: Oportunidades válidas (1 = ordinario, 2 = repetición, 3 = especial)
        assert.ok(
          reg.oportunidad >= 1 && reg.oportunidad <= 3,
          `Oportunidad fuera de rango reglamentario (${reg.oportunidad})`,
        );

        const suma = (porPeriodo.get(reg.periodo) ?? 0) + reg.creditos;
        porPeriodo.set(reg.periodo, suma);
      }

      // Regla 3: Límite máximo de carga institucional de 36 créditos
      for (const [periodo, creditos] of porPeriodo.entries()) {
        assert.ok(
          creditos <= 36,
          `Estudiante ${est.id} superó carga máxima de 36 créditos en ${periodo} (${creditos} créditos)`,
        );
      }

      // Regla 4: Alumnos dados de baja definitiva no deben tener periodos posteriores
      if (est.estado_final === 'baja_definitiva') {
        const tieneEspecialReprobado = est.historial.some(
          (r) => r.oportunidad === 3 && r.resultado === 'reprobado',
        );
        assert.ok(
          tieneEspecialReprobado,
          `Estudiante ${est.id} marcado como baja_definitiva sin registrar curso especial reprobado`,
        );
      }
    }
  });

  await t.test('consistencia matemática estricta de la etiqueta objetivo y rasgos', () => {
    const res = simularDatasetLongitudinal(plan, { semilla: 42 });

    assert.ok(res.ejemplos.length >= 800, `Se esperaban >= 800 pares longitudinales, se obtuvieron ${res.ejemplos.length}`);

    // Proporción de riesgo realista (entre 12% y 30%)
    assert.ok(
      res.resumen.proporcion_insuficiente >= 0.12 && res.resumen.proporcion_insuficiente <= 0.30,
      `Proporción de riesgo inesperada: ${res.resumen.proporcion_insuficiente}`,
    );

    for (const ej of res.ejemplos) {
      // La etiqueta debe coincidir exactamente con el umbral del 80%
      const esperada = ej.tasa_acreditacion_t1 < 0.80 ? 1 : 0;
      assert.equal(
        ej.etiqueta,
        esperada,
        `Etiqueta inconsistente para estudiante ${ej.estudiante_id} en ${ej.periodo_t}->${ej.periodo_t1}: tasa ${ej.tasa_acreditacion_t1}`,
      );

      // Rasgos en rango válido
      assert.ok(ej.rasgos.semestre_t >= 1 && ej.rasgos.semestre_t <= 12, 'semestre_t');
      assert.ok(ej.rasgos.creditos_inscritos_t >= 0 && ej.rasgos.creditos_inscritos_t <= 36, 'creditos_inscritos_t');
      assert.ok(ej.rasgos.tasa_acreditacion_t >= 0 && ej.rasgos.tasa_acreditacion_t <= 1.0, 'tasa_acreditacion_t');
      assert.ok(ej.rasgos.promedio_t >= 0 && ej.rasgos.promedio_t <= 100, 'promedio_t');
      assert.ok(ej.rasgos.reprobadas_t >= 0, 'reprobadas_t');
      assert.ok(ej.rasgos.reprobadas_acumuladas >= ej.rasgos.reprobadas_t, 'reprobadas_acumuladas >= reprobadas_t');
      assert.ok(ej.rasgos.repeticiones_t >= 0, 'repeticiones_t');
      assert.ok(ej.rasgos.brecha_avance_pct >= 0 && ej.rasgos.brecha_avance_pct <= 1.0, 'brecha_avance_pct');
    }
  });
});

