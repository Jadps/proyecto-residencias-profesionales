-- Migración 004: Catálogo de planes de estudio y asignaturas curriculares.
-- Permite asociar estudiantes y trayectorias a una retícula oficial o piloto
-- sin romper esquemas ni datos existentes.

create table if not exists plan_estudio (
  id bigint generated always as identity primary key,
  institucion_id bigint references institucion (id) on delete set null,
  clave text not null unique,
  carrera_clave text not null,
  nombre text not null,
  especialidad text not null default '',
  vigente boolean not null default true,
  creditos_totales integer not null check (creditos_totales > 0),
  total_asignaturas integer not null check (total_asignaturas > 0),
  fuente text not null default 'reticula_ittla',
  reticula_pdf text,
  objetivos_pdf text,
  creado_en timestamptz not null default now()
);

create index if not exists plan_estudio_carrera_idx
  on plan_estudio (carrera_clave, vigente);

create table if not exists materia_plan (
  id bigint generated always as identity primary key,
  plan_estudio_id bigint not null references plan_estudio (id) on delete cascade,
  clave_local text not null,
  clave_oficial text,
  nombre text not null,
  nombre_normalizado text not null,
  semestre smallint not null check (semestre between 1 and 12),
  orden smallint not null check (orden >= 1),
  creditos smallint not null check (creditos >= 0),
  es_especialidad boolean not null default false,
  es_optativa boolean not null default false,
  temario_pdf text,
  creado_en timestamptz not null default now(),
  unique (plan_estudio_id, clave_local)
);

create index if not exists materia_plan_plan_semestre_idx
  on materia_plan (plan_estudio_id, semestre, orden);

-- Vínculo compatible hacia adelante con estudiante
alter table estudiante
  add column if not exists plan_estudio_id bigint references plan_estudio (id) on delete set null;

create index if not exists estudiante_plan_estudio_idx
  on estudiante (plan_estudio_id);

-- Vínculo compatible hacia adelante con asignatura_resultado
alter table asignatura_resultado
  add column if not exists materia_plan_id bigint references materia_plan (id) on delete set null;

create index if not exists asignatura_resultado_materia_plan_idx
  on asignatura_resultado (materia_plan_id);

-- Ampliación de resultados reconocidos (incluyendo en_curso y pendiente)
alter table asignatura_resultado
  drop constraint if exists asignatura_resultado_resultado_check;

alter table asignatura_resultado
  add constraint asignatura_resultado_resultado_check check (resultado in (
    'aprobado', 'reprobado', 'sin_registro', 'en_curso', 'pendiente'
  ));

-- RLS para las nuevas tablas
alter table plan_estudio enable row level security;
alter table materia_plan enable row level security;

