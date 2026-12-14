import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularTendenciaRiesgo } from './tutorados.service';

describe('cálculo de tendencia de riesgo entre periodos (E3 / P12)', () => {
  it('devuelve inicial para el primer periodo de la trayectoria o periodo no encontrado', () => {
    const historial = [
      { periodo: '2025-2', nivel_alerta: 'sin_historial', estado_datos: 'sin_historial' },
      { periodo: '2026-1', nivel_alerta: 'verde', estado_datos: 'clasificado' },
    ];
    assert.equal(calcularTendenciaRiesgo(historial, '2025-2'), 'inicial');
    assert.equal(calcularTendenciaRiesgo(historial, '2024-1'), 'inicial');
  });

  it('detecta mejora de riesgo (rojo -> amarillo, amarillo -> verde)', () => {
    const historialMejora = [
      { periodo: '2025-2', nivel_alerta: 'rojo', estado_datos: 'clasificado' },
      { periodo: '2026-1', nivel_alerta: 'amarillo', estado_datos: 'clasificado' },
      { periodo: '2026-2', nivel_alerta: 'verde', estado_datos: 'clasificado' },
    ];
    assert.equal(calcularTendenciaRiesgo(historialMejora, '2026-1'), 'mejora');
    assert.equal(calcularTendenciaRiesgo(historialMejora, '2026-2'), 'mejora');
  });

  it('detecta empeoramiento de riesgo (verde -> amarillo, amarillo -> rojo)', () => {
    const historialEmpeora = [
      { periodo: '2025-2', nivel_alerta: 'verde', estado_datos: 'clasificado' },
      { periodo: '2026-1', nivel_alerta: 'amarillo', estado_datos: 'clasificado' },
      { periodo: '2026-2', nivel_alerta: 'rojo', estado_datos: 'clasificado' },
    ];
    assert.equal(calcularTendenciaRiesgo(historialEmpeora, '2026-1'), 'empeora');
    assert.equal(calcularTendenciaRiesgo(historialEmpeora, '2026-2'), 'empeora');
  });

  it('detecta trayectoria estable cuando el nivel se mantiene igual', () => {
    const historialEstable = [
      { periodo: '2025-2', nivel_alerta: 'verde', estado_datos: 'clasificado' },
      { periodo: '2026-1', nivel_alerta: 'verde', estado_datos: 'clasificado' },
    ];
    assert.equal(calcularTendenciaRiesgo(historialEstable, '2026-1'), 'estable');

    const historialAmarillo = [
      { periodo: '2025-2', nivel_alerta: 'amarillo', estado_datos: 'clasificado' },
      { periodo: '2026-1', nivel_alerta: 'amarillo', estado_datos: 'clasificado' },
    ];
    assert.equal(calcularTendenciaRiesgo(historialAmarillo, '2026-1'), 'estable');
  });

  it('trata cortes con problemas de calidad de datos como estable', () => {
    const historialCalidad = [
      { periodo: '2025-2', nivel_alerta: 'informacion_insuficiente', estado_datos: 'informacion_insuficiente' },
      { periodo: '2026-1', nivel_alerta: 'verde', estado_datos: 'clasificado' },
    ];
    assert.equal(calcularTendenciaRiesgo(historialCalidad, '2026-1'), 'estable');
  });
});

