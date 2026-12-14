import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calcularAvanceEstudiante,
  calcularCreditosEsperados,
  calcularTotalesPlan,
  clasificarRegistroAsignatura,
  generarClaveLocal,
  normalizarClave,
  normalizarNombreMateria,
  type AsignaturaCursada,
  type PlanEstudio,
} from './avance';
import { cargarPlanEstudioItic } from './reticula.loader';

test('normalización y claves locales sin colisión', async (t) => {
  await t.test('normaliza espacios pero preserva caracteres', () => {
    assert.equal(normalizarNombreMateria('Sistemas   Operativos I'), 'Sistemas Operativos I');
    assert.equal(normalizarNombreMateria('  Cálculo   Diferencial  '), 'Cálculo Diferencial');
  });

  await t.test('normaliza claves eliminando guiones y espacios (compatibilidad Ámbar)', () => {
    assert.equal(normalizarClave('ACF-0901'), 'ACF0901');
    assert.equal(normalizarClave('acf 0901'), 'ACF0901');
    assert.equal(normalizarClave('CCD-2401'), 'CCD2401');
  });

  await t.test('genera claves distintas cuando dos materias comparten semestre y orden', () => {
    const claveA = generarClaveLocal('ITIC', 7, 8, 0);
    const claveB = generarClaveLocal('ITIC', 7, 8, 1);
    assert.equal(claveA, 'ITIC-S07-O08');
    assert.equal(claveB, 'ITIC-S07-O08B');
    assert.notEqual(claveA, claveB);
  });
});

test('retícula piloto ITIC - Ciberseguridad y Cómputo Forense', async (t) => {
  const plan = await cargarPlanEstudioItic();

  await t.test('contiene exactamente 54 asignaturas y 250 créditos declarados', () => {
    assert.equal(plan.total_asignaturas, 54, 'Debe tener exactamente 54 materias declaradas');
    assert.equal(plan.creditos_totales, 250, 'La suma debe ser de 250 créditos');
    assert.equal(plan.materias.length, 54);
  });

  await t.test('distribución por semestre coincide con la fuente', () => {
    const { porSemestre, totalCreditos, totalMaterias } = calcularTotalesPlan(plan.materias);
    assert.equal(totalMaterias, 54);
    assert.equal(totalCreditos, 250);

    // Semestre 1: 6 materias, 26 créditos
    assert.deepEqual(porSemestre[1], { materias: 6, creditos: 26 });
    // Semestre 2: 6 materias, 30 créditos
    assert.deepEqual(porSemestre[2], { materias: 6, creditos: 30 });
    // Semestre 3: 6 materias, 27 créditos
    assert.deepEqual(porSemestre[3], { materias: 6, creditos: 27 });
    // Semestre 4: 7 materias, 32 créditos
    assert.deepEqual(porSemestre[4], { materias: 7, creditos: 32 });
    // Semestre 5: 6 materias, 28 créditos
    assert.deepEqual(porSemestre[5], { materias: 6, creditos: 28 });
    // Semestre 6: 6 materias, 28 créditos
    assert.deepEqual(porSemestre[6], { materias: 6, creditos: 28 });
    // Semestre 7: 9 materias, 42 créditos
    assert.deepEqual(porSemestre[7], { materias: 9, creditos: 42 });
    // Semestre 8: 6 materias, 28 créditos
    assert.deepEqual(porSemestre[8], { materias: 6, creditos: 28 });
    // Semestre 9: 2 materias, 9 créditos
    assert.deepEqual(porSemestre[9], { materias: 2, creditos: 9 });
  });

  await t.test('todas las claves locales generadas son únicas', () => {
    const claves = plan.materias.map((m) => m.clave_local);
    const unicas = new Set(claves);
    assert.equal(unicas.size, 54, 'Todas las claves locales deben ser estrictamente únicas');

    // Verificar las materias del semestre 7 con orden 8
    const s7o8 = plan.materias.filter((m) => m.semestre === 7 && m.orden === 8);
    assert.equal(s7o8.length, 2, 'Deben existir 2 materias en semestre 7 con orden 8');
    assert.equal(s7o8[0].nombre, 'Análisis de Riesgos Informáticos');
    assert.equal(s7o8[1].nombre, 'Seguridad para Aplicaciones en Línea');
    assert.notEqual(s7o8[0].clave_local, s7o8[1].clave_local);
  });

  await t.test('preserva fielmente grafías e inconsistencias de la fuente original', () => {
    const so1 = plan.materias.find((m) => m.semestre === 5 && m.orden === 5);
    assert.ok(so1);
    assert.equal(so1.nombre, 'Sistemas   Operativos I', 'Debe conservar los 3 espacios originales');
    assert.equal(so1.nombre_normalizado, 'Sistemas Operativos I');

    const algebra = plan.materias.find((m) => m.semestre === 2 && m.orden === 4);
    assert.ok(algebra);
    assert.equal(algebra.nombre, 'Álgebra Líneal', 'Debe conservar el acento original en Líneal');

    const tics = plan.materias.find((m) => m.semestre === 1 && m.orden === 4);
    assert.ok(tics);
    assert.equal(tics.nombre, 'Introducción a las TIC´s');
  });

  await t.test('contiene claves oficiales y banderas de especialidad / optativas', () => {
    // 54 materias con clave oficial no nula
    for (const m of plan.materias) {
      assert.ok(m.clave_oficial, `La materia ${m.nombre} debe tener clave oficial`);
    }

    // Comprobar claves representativas
    assert.equal(plan.materias.find((m) => m.nombre === 'Cálculo Diferencial')?.clave_oficial, 'ACF-0901');
    assert.equal(plan.materias.find((m) => m.nombre === 'Fundamentos de Programación')?.clave_oficial, 'AEF-1032');
    assert.equal(plan.materias.find((m) => m.nombre === 'Introducción a las TIC´s')?.clave_oficial, 'TIP-1017');

    // Comprobar las 9 materias de especialidad y las 3 optativas de semestre 7
    const especialidades = plan.materias.filter((m) => m.es_especialidad);
    assert.equal(especialidades.length, 9, 'Deben existir 9 materias de especialidad en el catálogo');

    const optativas = plan.materias.filter((m) => m.es_optativa);
    assert.equal(optativas.length, 3, 'Deben existir 3 optativas en semestre 7');
    assert.deepEqual(
      optativas.map((o) => o.clave_oficial).sort(),
      ['CCD-2406', 'CCD-2407', 'CCD-2408'],
    );
  });

  await t.test('créditos acumulados esperados por semestre', () => {
    assert.equal(calcularCreditosEsperados(plan, 1), 26);
    assert.equal(calcularCreditosEsperados(plan, 2), 56);
    assert.equal(calcularCreditosEsperados(plan, 3), 83);
    assert.equal(calcularCreditosEsperados(plan, 4), 115);
    assert.equal(calcularCreditosEsperados(plan, 5), 143);
    assert.equal(calcularCreditosEsperados(plan, 6), 171);
    assert.equal(calcularCreditosEsperados(plan, 7), 213);
    assert.equal(calcularCreditosEsperados(plan, 8), 241);
    assert.equal(calcularCreditosEsperados(plan, 9), 250);
  });
});

test('clasificación de registros individuales de asignatura', async (t) => {
  await t.test('distingue acreditada de no acreditada según umbral', () => {
    const aprobada: AsignaturaCursada = {
      clave: 'ASG-1',
      periodo: '2025-2',
      creditos: 5,
      calificacion: 85,
      resultado: 'aprobado',
      oportunidad: 1,
    };
    assert.equal(clasificarRegistroAsignatura(aprobada, 70), 'acreditada');

    const reprobada: AsignaturaCursada = {
      clave: 'ASG-2',
      periodo: '2025-2',
      creditos: 5,
      calificacion: 55,
      resultado: 'reprobado',
      oportunidad: 1,
    };
    assert.equal(clasificarRegistroAsignatura(reprobada, 70), 'no_acreditada');
  });

  await t.test('identifica materias en curso y pendientes', () => {
    const enCurso: AsignaturaCursada = {
      clave: 'ASG-3',
      periodo: '2026-2',
      creditos: 5,
      calificacion: null,
      resultado: 'en_curso',
      oportunidad: 1,
    };
    assert.equal(clasificarRegistroAsignatura(enCurso, 70), 'en_curso');

    const pendiente: AsignaturaCursada = {
      clave: 'ASG-4',
      periodo: '2026-2',
      creditos: 5,
      calificacion: null,
      resultado: 'pendiente',
      oportunidad: 1,
    };
    assert.equal(clasificarRegistroAsignatura(pendiente, 70), 'pendiente');
  });

  await t.test('detecta contradicciones entre resultado y calificación', () => {
    const contradiccion1: AsignaturaCursada = {
      clave: 'ASG-5',
      periodo: '2025-2',
      creditos: 5,
      calificacion: 85,
      resultado: 'reprobado', // > 70 pero marcado reprobado
      oportunidad: 1,
    };
    assert.equal(clasificarRegistroAsignatura(contradiccion1, 70), 'inconsistencia');

    const contradiccion2: AsignaturaCursada = {
      clave: 'ASG-6',
      periodo: '2025-2',
      creditos: 5,
      calificacion: 60,
      resultado: 'aprobado', // < 70 pero marcado aprobado
      oportunidad: 1,
    };
    assert.equal(clasificarRegistroAsignatura(contradiccion2, 70), 'inconsistencia');
  });
});

test('cálculo de avance estudiantil con retícula de TICs', async (t) => {
  const plan: PlanEstudio = await cargarPlanEstudioItic();

  await t.test('estudiante regular de semestre 2 con semestre 1 aprobado', () => {
    // Acreditó las 6 materias de semestre 1 (26 créditos)
    const historialSemestre1: AsignaturaCursada[] = plan.materias
      .filter((m) => m.semestre === 1)
      .map((m) => ({
        clave: m.clave_local,
        nombre: m.nombre,
        periodo: '2026-1',
        creditos: m.creditos,
        calificacion: 85,
        resultado: 'aprobado',
        oportunidad: 1,
        materia_plan_clave: m.clave_local,
      }));

    // Cursando las 6 materias de semestre 2 (30 créditos en curso)
    const historialSemestre2: AsignaturaCursada[] = plan.materias
      .filter((m) => m.semestre === 2)
      .map((m) => ({
        clave: m.clave_local,
        nombre: m.nombre,
        periodo: '2026-2',
        creditos: m.creditos,
        calificacion: null,
        resultado: 'en_curso',
        oportunidad: 1,
        materia_plan_clave: m.clave_local,
      }));

    const resumen = calcularAvanceEstudiante(
      plan,
      [...historialSemestre1, ...historialSemestre2],
      2, // Semestre actual
      70,
    );

    assert.equal(resumen.creditos_acreditados, 26);
    assert.equal(resumen.creditos_en_curso, 30);
    assert.equal(resumen.creditos_reprobados, 0);
    assert.equal(resumen.porcentaje_avance_real, 10.4); // 26 / 250 = 10.4%
    assert.equal(resumen.creditos_esperados_hasta_semestre, 56); // 26 + 30
    assert.equal(resumen.brecha_creditos, 30); // 56 - 26 = 30
    assert.equal(resumen.materias_acreditadas_conteo, 6);
    assert.equal(resumen.materias_en_curso_conteo, 6);
    assert.equal(resumen.materias_reprobadas_conteo, 0);
    assert.equal(resumen.reprobaciones_repetidas.length, 0);
    assert.equal(resumen.inconsistencias_detectadas.length, 0);
  });

  await t.test('detecta reprobación repetida (oportunidad >= 2) y materias pendientes', () => {
    const materiaProg = plan.materias.find((m) => m.nombre === 'Fundamentos de Programación')!;
    assert.ok(materiaProg);

    const historial: AsignaturaCursada[] = [
      // Intento 1 en 2025-2 reprobado
      {
        clave: materiaProg.clave_local,
        nombre: materiaProg.nombre,
        periodo: '2025-2',
        creditos: materiaProg.creditos,
        calificacion: 50,
        resultado: 'reprobado',
        oportunidad: 1,
        materia_plan_clave: materiaProg.clave_local,
      },
      // Intento 2 en 2026-1 reprobado de nuevo en oportunidad 2
      {
        clave: materiaProg.clave_local,
        nombre: materiaProg.nombre,
        periodo: '2026-1',
        creditos: materiaProg.creditos,
        calificacion: 62,
        resultado: 'reprobado',
        oportunidad: 2,
        materia_plan_clave: materiaProg.clave_local,
      },
    ];

    const resumen = calcularAvanceEstudiante(plan, historial, 2, 70);

    assert.equal(resumen.materias_acreditadas_conteo, 0);
    assert.equal(resumen.reprobaciones_repetidas.length, 1);
    assert.equal(resumen.reprobaciones_repetidas[0].clave, materiaProg.clave_local);
    assert.equal(resumen.reprobaciones_repetidas[0].oportunidad_maxima, 2);
    assert.equal(resumen.reprobaciones_repetidas[0].veces_reprobada, 2);

    // Fundamentos de Programación debe aparecer como pendiente de la retícula
    const pendienteProg = resumen.materias_pendientes_reticula.find(
      (m) => m.clave_local === materiaProg.clave_local,
    );
    assert.ok(pendienteProg, 'Debe identificar Fundamentos de Programación como materia pendiente');
  });

  await t.test('no confunde ausencia de inscripción con reprobación', () => {
    // Alumno en semestre 2 que cursó solo 3 materias de semestre 1 y acreditó las 3
    const tresMaterias = plan.materias.filter((m) => m.semestre === 1).slice(0, 3);
    const historial: AsignaturaCursada[] = tresMaterias.map((m) => ({
      clave: m.clave_local,
      nombre: m.nombre,
      periodo: '2026-1',
      creditos: m.creditos,
      calificacion: 90,
      resultado: 'aprobado',
      oportunidad: 1,
      materia_plan_clave: m.clave_local,
    }));

    const resumen = calcularAvanceEstudiante(plan, historial, 1, 70);

    // Reprobadas debe ser 0, NO 3
    assert.equal(resumen.materias_reprobadas_conteo, 0, 'No debe contar materias no inscritas como reprobadas');
    assert.equal(resumen.creditos_reprobados, 0);
    // Pero en materias pendientes sí deben estar las 3 materias no inscritas
    assert.equal(resumen.materias_pendientes_reticula.length, 3);
  });
});

