import dotenv from 'dotenv';
import path from 'node:path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import { crearSql } from '../src/base-datos/conexion';

async function main() {
  const sql = crearSql();
  try {
    const estudiantes = await sql`select count(*)::int as total from estudiante`;
    const porGrupo = await sql`select grupo, count(*)::int as total from estudiante group by grupo order by grupo`;
    const porPeriodo = await sql`select periodo, count(*)::int as total from trayectoria_periodo group by periodo order by periodo`;
    const alertas = await sql`select count(*)::int as total from alerta where estado = 'pendiente'`;

    console.log('TOTAL ESTUDIANTES:', estudiantes[0].total);
    console.log('POR GRUPO:', porGrupo);
    console.log('POR PERIODO EN TRAYECTORIA:', porPeriodo);
    console.log('ALERTAS PENDIENTES:', alertas[0].total);
  } finally {
    await sql.end();
  }
}

main().catch(console.error);
