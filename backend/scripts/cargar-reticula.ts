import 'dotenv/config';
import { crearSql } from '../src/base-datos/conexion';
import { institucionActiva } from '../src/comun/periodo';
import { cargarPlanEstudioItic, sembrarPlanEnBaseDatos } from '../src/academico/reticula.loader';

async function main() {
  const sql = crearSql();
  try {
    const institucion = await institucionActiva(sql).catch(() => null);
    const plan = await cargarPlanEstudioItic();

    console.log(`Cargando plan: ${plan.nombre} (${plan.clave})`);
    console.log(`Total materias: ${plan.total_asignaturas}, Créditos declarados: ${plan.creditos_totales}`);

    const resultado = await sembrarPlanEnBaseDatos(sql, plan, institucion?.id);
    console.log(`Éxito: Plan ID ${resultado.planId} con ${resultado.materiasInsertadas} materias sembradas en la base.`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  console.error('Error cargando retícula:', error instanceof Error ? error.message : error);
  process.exit(1);
});

