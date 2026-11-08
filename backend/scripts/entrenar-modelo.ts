import 'dotenv/config';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ejecutarBenchmark, type ModeloArbolBinario, type NodoArbolBinario } from '../src/ml/entrenador';
import type { EjemploEntrenamiento } from '../src/ml/rasgos';

function imprimirReglasArbol(nodo: NodoArbolBinario, prefijo = '', sangria = '  '): void {
  if (nodo.tipo === 'hoja') {
    const claseDesc = nodo.prediccion === 1 ? 'Riesgo (Insuficiente)' : 'Regular (Suficiente)';
    console.log(`${prefijo}➔ PREDICCIÓN: [${claseDesc}] (P(Y=1) = ${(nodo.probabilidad * 100).toFixed(1)}%, n=${nodo.n})`);
    return;
  }

  console.log(`${prefijo}SI [${nodo.etiqueta_rasgo}] <= ${nodo.umbral}:`);
  imprimirReglasArbol(nodo.izquierda, prefijo + sangria);
  console.log(`${prefijo}SINO ([${nodo.etiqueta_rasgo}] > ${nodo.umbral}):`);
  imprimirReglasArbol(nodo.derecha, prefijo + sangria);
}

async function main() {
  console.log('Cargando dataset longitudinal...');
  const rutaJson = path.resolve(__dirname, '../datos/dataset-longitudinal.json');
  const raw = await readFile(rutaJson, 'utf-8');
  const data = JSON.parse(raw);
  const ejemplos: EjemploEntrenamiento[] = data.ejemplos;

  console.log(`Ejemplos longitudinales cargados: ${ejemplos.length}`);
  console.log('Ejecutando benchmarking de modelos con partición estratificada (70/30)...');

  const benchmark = ejecutarBenchmark(ejemplos, 42);

  console.log('\n========================================================================================');
  console.log('               TABLA COMPARATIVA DE MODELOS (CONJUNTO DE PRUEBA INDEPENDIENTE)');
  console.log('========================================================================================');
  console.log(
    'Modelo                    | Exactitud | Bal. Acc. | Recall (Riesgo) | Precisión | F1-Score | Brier',
  );
  console.log('----------------------------------------------------------------------------------------');

  const m = benchmark.modelos;

  const fmt = (nombre: string, met: any) => {
    const n = nombre.padEnd(25, ' ');
    const acc = (met.exactitud * 100).toFixed(1).padStart(7, ' ') + '%';
    const bAcc = (met.exactitud_balanceada * 100).toFixed(1).padStart(7, ' ') + '%';
    const rec = (met.sensibilidad * 100).toFixed(1).padStart(13, ' ') + '%';
    const prec = (met.precision * 100).toFixed(1).padStart(7, ' ') + '%';
    const f1 = (met.f1 * 100).toFixed(1).padStart(6, ' ') + '%';
    const brier = met.brier_score.toFixed(4).padStart(7, ' ');
    return `${n} | ${acc} | ${bAcc} | ${rec} | ${prec} | ${f1} | ${brier}`;
  };

  console.log(fmt('1. Línea Base Mayoritaria', m.linea_base_mayoritaria));
  console.log(fmt('2. Línea Base Semáforo', m.linea_base_semaforo));
  console.log(fmt('3. Regresión Logística', m.regresion_logistica));
  console.log(fmt('4. Árbol CART (Elegido)', m.arbol_decision));
  console.log(fmt('5. Bosque Aleatorio', m.bosque_aleatorio));
  console.log('========================================================================================\n');

  console.log('Matriz de Confusión del Árbol de Decisión (Prueba):');
  const mc = m.arbol_decision.matriz_confusion;
  console.log(`  Verdaderos Positivos (Riesgo anticipado correctamente): ${mc.verdaderos_positivos}`);
  console.log(`  Falsos Positivos (Falsa alarma de riesgo):              ${mc.falsos_positivos}`);
  console.log(`  Verdaderos Negativos (Regular confirmado):             ${mc.verdaderos_negativos}`);
  console.log(`  Falsos Negativos (Riesgo no detectado):                ${mc.falsos_negativos}\n`);

  console.log('Estructura de Reglas del Árbol de Decisión Seleccionado:');
  imprimirReglasArbol(benchmark.modelo_arbol.raiz);

  const rutaModeloSalida = path.resolve(__dirname, '../datos/modelo-arbol.json');
  console.log(`\nGuardando modelo serializado en: ${rutaModeloSalida}`);
  await writeFile(rutaModeloSalida, JSON.stringify(benchmark.modelo_arbol, null, 2), 'utf-8');
  console.log('Entrenamiento y benchmarking completados exitosamente.');
}

main().catch((err) => {
  console.error('Error entrenando modelo:', err);
  process.exit(1);
});

