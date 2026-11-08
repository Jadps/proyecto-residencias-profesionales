import 'dotenv/config';
import path from 'node:path';
import { cargarPlanEstudioItic } from '../src/academico/reticula.loader';
import {
  exportarDatasetCsv,
  exportarDatasetJson,
  simularDatasetLongitudinal,
} from '../src/ml/generador-dataset';

async function main() {
  console.log('Iniciando simulación del dataset longitudinal...');
  const plan = await cargarPlanEstudioItic();

  const resultado = simularDatasetLongitudinal(plan, {
    semilla: 42,
  });

  const rutaJson = path.resolve(__dirname, '../datos/dataset-longitudinal.json');
  const rutaCsv = path.resolve(__dirname, '../../ml/datos/dataset-longitudinal.csv');

  console.log(`Guardando JSON en: ${rutaJson}`);
  await exportarDatasetJson(resultado, rutaJson);

  console.log(`Guardando CSV en: ${rutaCsv}`);
  await exportarDatasetCsv(resultado.ejemplos, rutaCsv);

  console.log('\n--- Resumen del Dataset Longitudinal Generado ---');
  console.log(`Semilla utilizada: ${resultado.semilla}`);
  console.log(`Total estudiantes simulados: ${resultado.resumen.total_estudiantes}`);
  console.log(`Total registros de asignaturas: ${resultado.resumen.total_registros_asignaturas}`);
  console.log(`Total pares longitudinales (T, T+1) válidos: ${resultado.resumen.total_pares_longitudinales}`);
  console.log(`Etiqueta 0 (Acreditación suficiente >= 80%): ${resultado.resumen.etiqueta_0_suficiente}`);
  console.log(`Etiqueta 1 (Acreditación insuficiente < 80%): ${resultado.resumen.etiqueta_1_insuficiente}`);
  console.log(`Proporción de riesgo positivo: ${(resultado.resumen.proporcion_insuficiente * 100).toFixed(2)}%`);
  console.log(`Estudiantes egresados: ${resultado.resumen.egresados}`);
  console.log(`Bajas definitivas (por curso especial reprobado): ${resultado.resumen.bajas_definitivas}`);
  console.log(`Estudiantes activos en último corte: ${resultado.resumen.activos}`);
  console.log('--------------------------------------------------\n');
}

main().catch((err) => {
  console.error('Error generando dataset:', err);
  process.exit(1);
});

