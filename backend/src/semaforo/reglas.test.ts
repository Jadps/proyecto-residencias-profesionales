import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluarReglas,
  type HechosSemaforo,
  type ReglaSemaforo,
} from './reglas';

const reglasV1: ReglaSemaforo[] = [
  regla('RA-01', 10, 'verde', { tipo: 'todas_acreditadas_anterior' }),
  regla('RA-02', 40, 'amarillo', { tipo: 'no_acreditadas_anterior', exacto: 1 }),
  regla('RA-03', 50, 'amarillo', { tipo: 'no_acreditadas_anterior', exacto: 2 }),
  regla('RA-04', 80, 'rojo', { tipo: 'no_acreditadas_anterior', minimo: 3 }),
  regla('RA-05', 60, 'amarillo', { tipo: 'parciales_no_acreditados_misma_asignatura', minimo: 2 }),
  regla('RA-06', 90, 'rojo', { tipo: 'curso_especial_registrado' }),
  regla('RA-07', 100, 'informacion_insuficiente', { tipo: 'datos_faltantes' }),
  regla('RA-08', 20, 'verde', { tipo: 'antecedente_reprobacion_desempeno_actual_acreditado' }),
];

const reglasV2: ReglaSemaforo[] = [
  ...reglasV1.map((r) => ({ ...r, version: 'v2' })),
  regla('RA-09', 75, 'amarillo', { tipo: 'reprobacion_repetida', oportunidad_minima: 2 }, 'v2'),
];

describe('motor de reglas RA-01 a RA-08 (Versión 1)', () => {
  it('RA-01: verde cuando el corte de referencia está completamente acreditado', () => {
    const resultado = evaluarReglas(hechos({ aprobadas: 6 }), reglasV1, 'v1');
    assert.equal(resultado.estado_datos, 'clasificado');
    assert.equal(resultado.nivel, 'verde');
    assert.deepEqual(resultado.reglas_activadas.map((fila) => fila.codigo), ['RA-01']);
  });

  it('RA-02: amarillo con una asignatura no acreditada', () => {
    const resultado = evaluarReglas(hechos({ aprobadas: 5 }), reglasV1, 'v1');
    assert.equal(resultado.nivel, 'amarillo');
    assert.ok(resultado.reglas_activadas.some((fila) => fila.codigo === 'RA-02'));
  });

  it('RA-03: amarillo con dos asignaturas no acreditadas', () => {
    const resultado = evaluarReglas(hechos({ aprobadas: 4 }), reglasV1, 'v1');
    assert.equal(resultado.nivel, 'amarillo');
    assert.ok(resultado.reglas_activadas.some((fila) => fila.codigo === 'RA-03'));
  });

  it('RA-04: rojo con tres asignaturas no acreditadas', () => {
    const resultado = evaluarReglas(hechos({ aprobadas: 3 }), reglasV1, 'v1');
    assert.equal(resultado.nivel, 'rojo');
    assert.equal(resultado.reglas_activadas[0]?.codigo, 'RA-04');
  });

  it('RA-05: amarillo por dos parciales no acreditados en la misma asignatura', () => {
    const resultado = evaluarReglas(
      hechos({
        aprobadas: 6,
        parciales: [
          { clave: 'ASG-01', numero: 1, calificacion: 60, exigible: true, acreditada: false },
          { clave: 'ASG-01', numero: 2, calificacion: 65, exigible: true, acreditada: false },
        ],
      }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.nivel, 'amarillo');
    assert.ok(resultado.reglas_activadas.some((fila) => fila.codigo === 'RA-05'));
  });

  it('RA-06: rojo provisional por curso especial registrado', () => {
    const resultado = evaluarReglas(
      hechos({ aprobadas: 6, cursos: [{ clave: 'ASG-03', registrado: true }] }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.nivel, 'rojo');
    assert.ok(resultado.reglas_activadas.some((fila) => fila.codigo === 'RA-06'));
  });

  it('RA-07: información insuficiente cuando no existe periodo de referencia', () => {
    const resultado = evaluarReglas(
      hechos({ aprobadas: 6, referencia: null, asignaturasReferencia: [] }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.estado_datos, 'informacion_insuficiente');
    assert.equal(resultado.nivel, 'informacion_insuficiente');
    assert.ok(resultado.reglas_activadas.some((fila) => fila.codigo === 'RA-07'));
  });

  it('bloquea por inconsistencia cuando una calificación contradice el resultado', () => {
    const resultado = evaluarReglas(
      hechos({ aprobadas: 5, contradiccion: true }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.estado_datos, 'inconsistencia');
    assert.equal(resultado.nivel, 'inconsistencia');
    assert.ok(resultado.cobertura.inconsistencias.length > 0);
  });

  it('RA-07: marca faltante una calificación parcial exigible sin registrar', () => {
    const resultado = evaluarReglas(
      hechos({
        aprobadas: 6,
        parciales: [
          { clave: 'ASG-02', numero: 1, calificacion: null, exigible: true, acreditada: null },
        ],
      }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.estado_datos, 'informacion_insuficiente');
  });

  it('RA-08: antecedentes con desempeño actual acreditado se quedan en verde', () => {
    const resultado = evaluarReglas(
      hechos({ aprobadas: 6, antecedente: true }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.nivel, 'verde');
    assert.ok(resultado.reglas_activadas.some((fila) => fila.codigo === 'RA-08'));
  });

  it('aplica precedencia de severidad y conserva todas las reglas activadas', () => {
    const resultado = evaluarReglas(
      hechos({
        aprobadas: 5,
        cursos: [{ clave: 'ASG-03', registrado: true }],
      }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.nivel, 'rojo');
    assert.equal(resultado.reglas_activadas[0]?.codigo, 'RA-06');
    assert.ok(resultado.reglas_activadas.some((fila) => fila.codigo === 'RA-02'));
  });
});

describe('mejoras arquitectónicas del motor de reglas (E2)', () => {
  it('P3: un estudiante con carga inscrita de 4 asignaturas acreditadas queda clasificado en verde', () => {
    const cuatroAsignaturas: HechosSemaforo['asignaturasReferencia'] = [
      { clave: 'ASG-01', calificacion: 85, resultado: 'aprobado' },
      { clave: 'ASG-02', calificacion: 90, resultado: 'aprobado' },
      { clave: 'ASG-03', calificacion: 78, resultado: 'aprobado' },
      { clave: 'ASG-04', calificacion: 82, resultado: 'aprobado' },
    ];
    const resultado = evaluarReglas(
      hechos({
        aprobadas: 4,
        asignaturasReferencia: cuatroAsignaturas,
        cargaInscritaReferencia: 4,
      }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.estado_datos, 'clasificado');
    assert.equal(resultado.nivel, 'verde');
    assert.equal(resultado.cobertura.faltantes.length, 0);
    assert.equal(resultado.cobertura.porcentaje, 100);
    assert.deepEqual(resultado.reglas_activadas.map((r) => r.codigo), ['RA-01']);
  });

  it('P4: asignaturas en_curso y pendientes en el periodo actual no bloquean la clasificación', () => {
    const actuales: HechosSemaforo['asignaturasActuales'] = [
      { clave: 'ACT-01', calificacion: null, resultado: 'en_curso' },
      { clave: 'ACT-02', calificacion: null, resultado: 'pendiente' },
      { clave: 'ACT-03', calificacion: null, resultado: 'en_curso' },
    ];
    const resultado = evaluarReglas(
      {
        ...hechos({ aprobadas: 6 }),
        asignaturasActuales: actuales,
      },
      reglasV1,
      'v1',
    );
    assert.equal(resultado.estado_datos, 'clasificado');
    assert.equal(resultado.nivel, 'verde');
    assert.equal(resultado.cobertura.faltantes.length, 0);
  });

  it('P4: asignaturas con sin_registro o en_curso en periodo de referencia detonan informacion_insuficiente', () => {
    const referenciaIncompleta: HechosSemaforo['asignaturasReferencia'] = [
      { clave: 'REF-01', calificacion: 85, resultado: 'aprobado' },
      { clave: 'REF-02', calificacion: null, resultado: 'en_curso' },
    ];
    const resultado = evaluarReglas(
      hechos({
        aprobadas: 1,
        asignaturasReferencia: referenciaIncompleta,
        cargaInscritaReferencia: 2,
      }),
      reglasV1,
      'v1',
    );
    assert.equal(resultado.estado_datos, 'informacion_insuficiente');
    assert.ok(resultado.cobertura.faltantes.some((f) => f.includes('REF-02')));
  });

  it('P5: umbral configurable detecta inconsistencias con umbral no estándar (ej. 80)', () => {
    // Alumno con calif 75 y marcado como 'aprobado'. Con umbral 70 es válido, pero con umbral 80 es inconsistente.
    const asignaturas: HechosSemaforo['asignaturasReferencia'] = [
      { clave: 'ASG-01', calificacion: 75, resultado: 'aprobado' },
    ];
    const resultadoCon80 = evaluarReglas(
      {
        ...hechos({ aprobadas: 1, asignaturasReferencia: asignaturas }),
        cargaInscritaReferencia: 1,
        umbralAprobatorio: 80,
      },
      reglasV1,
      'v1',
    );
    assert.equal(resultadoCon80.estado_datos, 'inconsistencia');
    assert.ok(resultadoCon80.cobertura.inconsistencias.some((i) => i.includes('ASG-01')));

    // Con umbral 70 por defecto, calif 75 no es inconsistente
    const resultadoCon70 = evaluarReglas(
      {
        ...hechos({ aprobadas: 1, asignaturasReferencia: asignaturas }),
        cargaInscritaReferencia: 1,
        umbralAprobatorio: 70,
      },
      reglasV1,
      'v1',
    );
    assert.equal(resultadoCon70.estado_datos, 'clasificado');
  });

  it('P8: estudiante de primer ingreso queda en estado y nivel sin_historial sin alertas administrativas', () => {
    const resultado = evaluarReglas(
      {
        periodo: '2025-2',
        periodoReferencia: null,
        asignaturasReferencia: [],
        asignaturasActuales: [
          { clave: 'CALC-01', calificacion: null, resultado: 'en_curso' },
          { clave: 'PROG-01', calificacion: null, resultado: 'en_curso' },
        ],
        parcialesActuales: [],
        cursoEspecial: [],
        antecedenteReprobacion: false,
        asignaturasEsperadasPeriodo: 6,
        esPrimerIngreso: true,
      },
      reglasV1,
      'v1',
    );
    assert.equal(resultado.estado_datos, 'sin_historial');
    assert.equal(resultado.nivel, 'sin_historial');
    assert.equal(resultado.puntos, 0);
    assert.equal(resultado.reglas_activadas[0]?.codigo, 'SIS-INI');
    assert.equal(resultado.cobertura.faltantes.length, 0);
  });

  it('P9: los puntos representan la prioridad máxima activada (ordenamiento interpretable)', () => {
    // Caso con RA-01 (10) y RA-08 (20)
    const resultadoVerde = evaluarReglas(
      hechos({ aprobadas: 6, antecedente: true }),
      reglasV1,
      'v1',
    );
    assert.equal(resultadoVerde.puntos, 20); // Prioridad de RA-08, no la suma de 10 + 20

    // Caso con RA-04 (80)
    const resultadoRojo = evaluarReglas(
      hechos({ aprobadas: 3 }),
      reglasV1,
      'v1',
    );
    assert.equal(resultadoRojo.puntos, 80);
  });
});

describe('catálogo experimental v2 (RA-09 reprobación repetida)', () => {
  it('no activa RA-09 si la reprobación ocurre en primera oportunidad (oportunidad = 1)', () => {
    const asignaturas: HechosSemaforo['asignaturasReferencia'] = [
      { clave: 'ASG-01', calificacion: 85, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-02', calificacion: 80, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-03', calificacion: 82, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-04', calificacion: 88, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-05', calificacion: 90, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-06', calificacion: 55, resultado: 'reprobado', oportunidad: 1 },
    ];
    const resultado = evaluarReglas(
      hechos({ aprobadas: 5, asignaturasReferencia: asignaturas }),
      reglasV2,
      'v2',
    );
    assert.equal(resultado.nivel, 'amarillo');
    assert.equal(resultado.puntos, 40);
    assert.ok(resultado.reglas_activadas.some((r) => r.codigo === 'RA-02'));
    assert.ok(!resultado.reglas_activadas.some((r) => r.codigo === 'RA-09'));
  });

  it('no activa RA-09 si dos materias distintas se reprueban en primera oportunidad (oportunidad = 1)', () => {
    const asignaturas: HechosSemaforo['asignaturasReferencia'] = [
      { clave: 'ASG-01', calificacion: 85, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-02', calificacion: 80, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-03', calificacion: 82, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-04', calificacion: 88, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-05', calificacion: 50, resultado: 'reprobado', oportunidad: 1 },
      { clave: 'ASG-06', calificacion: 55, resultado: 'reprobado', oportunidad: 1 },
    ];
    const resultado = evaluarReglas(
      hechos({ aprobadas: 4, asignaturasReferencia: asignaturas }),
      reglasV2,
      'v2',
    );
    assert.equal(resultado.nivel, 'amarillo');
    assert.equal(resultado.puntos, 50); // RA-03
    assert.ok(resultado.reglas_activadas.some((r) => r.codigo === 'RA-03'));
    assert.ok(!resultado.reglas_activadas.some((r) => r.codigo === 'RA-09'));
  });

  it('activa RA-09 cuando una asignatura se reprueba en oportunidad >= 2 (repetición)', () => {
    const asignaturas: HechosSemaforo['asignaturasReferencia'] = [
      { clave: 'ASG-01', calificacion: 85, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-02', calificacion: 80, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-03', calificacion: 82, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-04', calificacion: 88, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-05', calificacion: 90, resultado: 'aprobado', oportunidad: 1 },
      { clave: 'ASG-06', calificacion: 55, resultado: 'reprobado', oportunidad: 2 }, // Repetición no acreditada
    ];
    const hechosEstudiante = hechos({ aprobadas: 5, asignaturasReferencia: asignaturas });

    // Evaluado con v1: solo activa RA-02 (prioridad 40)
    const resultadoV1 = evaluarReglas(hechosEstudiante, reglasV1, 'v1');
    assert.equal(resultadoV1.puntos, 40);
    assert.ok(!resultadoV1.reglas_activadas.some((r) => r.codigo === 'RA-09'));

    // Evaluado con v2: activa RA-09 (prioridad 75) y se convierte en la regla prioritaria
    const resultadoV2 = evaluarReglas(hechosEstudiante, reglasV2, 'v2');
    assert.equal(resultadoV2.nivel, 'amarillo');
    assert.equal(resultadoV2.puntos, 75);
    assert.equal(resultadoV2.reglas_activadas[0]?.codigo, 'RA-09');
    assert.ok(resultadoV2.reglas_activadas.some((r) => r.codigo === 'RA-02'));
  });
});

function regla(
  codigo: string,
  prioridad: number,
  nivel: ReglaSemaforo['nivel'],
  condicion: ReglaSemaforo['condicion'],
  version = 'v1',
): ReglaSemaforo {
  return {
    codigo,
    version,
    prioridad,
    nivel,
    titulo: codigo,
    descripcion: '',
    condicion,
    accion: `Acción ${codigo}`,
    activa: true,
  };
}

function hechos(opciones: {
  aprobadas: number;
  referencia?: string | null;
  asignaturasReferencia?: HechosSemaforo['asignaturasReferencia'];
  asignaturasActuales?: HechosSemaforo['asignaturasActuales'];
  parciales?: HechosSemaforo['parcialesActuales'];
  cursos?: HechosSemaforo['cursoEspecial'];
  antecedente?: boolean;
  contradiccion?: boolean;
  cargaInscritaReferencia?: number;
  esPrimerIngreso?: boolean;
  umbralAprobatorio?: number;
}): HechosSemaforo {
  const total = 6;
  const referencia = opciones.referencia === undefined ? '2026-1' : opciones.referencia;
  const asignaturas =
    opciones.asignaturasReferencia ??
    Array.from({ length: total }, (_, indice) => ({
      clave: `ASG-0${indice + 1}`,
      calificacion: indice < opciones.aprobadas ? 85 : 55,
      resultado: (indice < opciones.aprobadas ? 'aprobado' : 'reprobado') as
        | 'aprobado'
        | 'reprobado',
    }));
  if (opciones.contradiccion) {
    asignaturas[0] = { clave: 'ASG-01', calificacion: 85, resultado: 'reprobado' };
  }
  return {
    periodo: '2026-2',
    periodoReferencia: referencia,
    asignaturasReferencia: referencia ? asignaturas : [],
    asignaturasActuales: opciones.asignaturasActuales ?? [],
    parcialesActuales: opciones.parciales ?? [],
    cursoEspecial: opciones.cursos ?? [],
    antecedenteReprobacion: opciones.antecedente ?? false,
    asignaturasEsperadasPeriodo: total,
    cargaInscritaReferencia: opciones.cargaInscritaReferencia,
    esPrimerIngreso: opciones.esPrimerIngreso,
    umbralAprobatorio: opciones.umbralAprobatorio,
  };
}
