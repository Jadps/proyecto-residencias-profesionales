import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Sql } from '../base-datos/conexion';
import {
  generarClaveLocal,
  normalizarNombreMateria,
  type MateriaPlan,
  type PlanEstudio,
} from './avance';

export type ReticulaJsonRaw = {
  idCarrera: number;
  carrera_clave?: string;
  plan_clave?: string;
  clave_especialidad?: string;
  creditos_totales_oficiales?: number;
  reticulas: Array<{
    id_reticula: number;
    nombre_plan: string;
    especialidad: string;
    vigente: number;
    reticula_pdf: string;
    objetivos_pdf: string;
    materias: Array<{
      semestre: number;
      semestres?: number;
      orden: number;
      clave_oficial?: string;
      nombre: string;
      creditos: number;
      es_especialidad?: boolean;
      es_optativa?: boolean;
      temario_pdf: string;
    }>;
  }>;
};

/**
 * Carga y transforma el archivo JSON de la retícula en una estructura PlanEstudio.
 * Genera claves locales únicas y deterministas sin inventar claves oficiales.
 */
export function transformarReticulaJson(raw: ReticulaJsonRaw): PlanEstudio {
  const reticula = raw.reticulas[0];
  if (!reticula) {
    throw new Error('El archivo de retícula no contiene ninguna retícula válida.');
  }

  const carreraClave = raw.carrera_clave ?? 'ITIC';
  const planClave = raw.plan_clave ?? 'ITIC-2010-CYCF';

  // Contador de ocurrencias para (semestre, orden) para evitar colisiones
  const conteoOrdenPorSemestre = new Map<string, number>();

  const materias: MateriaPlan[] = [];
  let creditosTotales = 0;

  for (const m of reticula.materias) {
    const key = `${m.semestre}-${m.orden}`;
    const ocurrenciasPrevias = conteoOrdenPorSemestre.get(key) ?? 0;
    conteoOrdenPorSemestre.set(key, ocurrenciasPrevias + 1);

    const claveLocal = generarClaveLocal(
      carreraClave,
      m.semestre,
      m.orden,
      ocurrenciasPrevias,
    );

    creditosTotales += m.creditos;

    materias.push({
      clave_local: claveLocal,
      clave_oficial: m.clave_oficial ?? null,
      nombre: m.nombre, // Exacto de la fuente, preservando inconsistencias
      nombre_normalizado: normalizarNombreMateria(m.nombre),
      semestre: m.semestre,
      orden: m.orden,
      creditos: m.creditos,
      es_especialidad: Boolean(m.es_especialidad),
      es_optativa: Boolean(m.es_optativa),
      temario_pdf: m.temario_pdf ?? null,
    });
  }

  return {
    clave: planClave,
    carrera_clave: carreraClave,
    nombre: reticula.nombre_plan,
    especialidad: reticula.especialidad,
    clave_especialidad: raw.clave_especialidad,
    vigente: Boolean(reticula.vigente),
    creditos_totales: creditosTotales,
    creditos_totales_oficiales: raw.creditos_totales_oficiales ?? 260,
    total_asignaturas: materias.length,
    materias,
  };
}

/**
 * Lee el archivo de retícula del disco y lo transforma.
 */
export async function cargarPlanEstudioItic(
  rutaRelativa: string = 'datos/reticulas/itic-ciberseguridad.json',
): Promise<PlanEstudio> {
  const rutaCompleta = path.resolve(process.cwd(), rutaRelativa);
  const contenido = await readFile(rutaCompleta, 'utf-8');
  const raw = JSON.parse(contenido) as ReticulaJsonRaw;
  return transformarReticulaJson(raw);
}

/**
 * Inserta o actualiza el plan de estudios y sus materias en PostgreSQL de forma idempotente.
 */
export async function sembrarPlanEnBaseDatos(
  sql: Sql,
  plan: PlanEstudio,
  institucionId?: number | null,
): Promise<{ planId: number; materiasInsertadas: number }> {
  // Upsert plan_estudio
  const filasPlan = await sql<Array<{ id: number }>>`
    insert into plan_estudio (
      institucion_id, clave, carrera_clave, nombre, especialidad,
      vigente, creditos_totales, total_asignaturas, fuente
    ) values (
      ${institucionId ?? null},
      ${plan.clave},
      ${plan.carrera_clave},
      ${plan.nombre},
      ${plan.especialidad},
      ${plan.vigente},
      ${plan.creditos_totales},
      ${plan.total_asignaturas},
      'reticula_ittla'
    )
    on conflict (clave) do update
    set nombre = excluded.nombre,
        especialidad = excluded.especialidad,
        vigente = excluded.vigente,
        creditos_totales = excluded.creditos_totales,
        total_asignaturas = excluded.total_asignaturas
    returning id
  `;

  const planId = Number(filasPlan[0].id);

  // Insertar o actualizar materias
  let insertadas = 0;
  for (const m of plan.materias) {
    await sql`
      insert into materia_plan (
        plan_estudio_id, clave_local, clave_oficial, nombre,
        nombre_normalizado, semestre, orden, creditos,
        es_especialidad, es_optativa, temario_pdf
      ) values (
        ${planId},
        ${m.clave_local},
        ${m.clave_oficial},
        ${m.nombre},
        ${m.nombre_normalizado},
        ${m.semestre},
        ${m.orden},
        ${m.creditos},
        ${m.es_especialidad},
        ${m.es_optativa},
        ${m.temario_pdf}
      )
      on conflict (plan_estudio_id, clave_local) do update
      set clave_oficial = excluded.clave_oficial,
          nombre = excluded.nombre,
          nombre_normalizado = excluded.nombre_normalizado,
          semestre = excluded.semestre,
          orden = excluded.orden,
          creditos = excluded.creditos,
          es_especialidad = excluded.es_especialidad,
          es_optativa = excluded.es_optativa,
          temario_pdf = excluded.temario_pdf
    `;
    insertadas += 1;
  }

  return { planId, materiasInsertadas: insertadas };
}

