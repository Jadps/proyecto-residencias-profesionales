-- Migración 006: Asociar acciones tutoriales al periodo de la evaluación (P13)
alter table accion_tutorial
  add column if not exists periodo text;

