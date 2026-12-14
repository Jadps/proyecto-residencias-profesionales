-- Migración 005: Soporte para estado 'sin_historial'
-- Distingue a estudiantes de primer ingreso (sin periodo de referencia)
-- de fallas de captura o falta de datos indispensables ('informacion_insuficiente').

alter table evaluacion_riesgo
  drop constraint if exists evaluacion_riesgo_estado_datos_check;
alter table evaluacion_riesgo
  add constraint evaluacion_riesgo_estado_datos_check check (
    estado_datos in ('clasificado', 'informacion_insuficiente', 'inconsistencia', 'sin_historial')
  );

alter table evaluacion_riesgo
  drop constraint if exists evaluacion_riesgo_nivel_check;
alter table evaluacion_riesgo
  add constraint evaluacion_riesgo_nivel_check check (
    nivel in ('verde', 'amarillo', 'rojo', 'informacion_insuficiente', 'inconsistencia', 'sin_historial')
  );

alter table trayectoria_periodo
  drop constraint if exists trayectoria_periodo_estado_datos_check;
alter table trayectoria_periodo
  add constraint trayectoria_periodo_estado_datos_check check (
    estado_datos in ('clasificado', 'informacion_insuficiente', 'inconsistencia', 'sin_historial')
  );

alter table trayectoria_periodo
  drop constraint if exists trayectoria_periodo_nivel_alerta_check;
alter table trayectoria_periodo
  add constraint trayectoria_periodo_nivel_alerta_check check (
    nivel_alerta in ('verde', 'amarillo', 'rojo', 'informacion_insuficiente', 'inconsistencia', 'sin_historial')
  );

alter table regla_semaforo
  drop constraint if exists regla_semaforo_nivel_check;
alter table regla_semaforo
  add constraint regla_semaforo_nivel_check check (
    nivel in ('verde', 'amarillo', 'rojo', 'informacion_insuficiente', 'inconsistencia', 'sin_historial')
  );

