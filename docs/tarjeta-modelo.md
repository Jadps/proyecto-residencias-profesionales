# Tarjeta de Modelo (Model Card)
## Modelo Predictivo de Acreditación Insuficiente en el Siguiente Periodo

**Nombre del Modelo:** Árbol de Decisión CART para Apoyo Tutorial (ITTLA)  
**Versión:** 1.0.0-cart  
**Fecha:** Noviembre 2026  
**Tipo de Modelo:** Árbol de clasificación binaria (CART), inferencia puramente determinista y explicable  
**Licencia:** Académica / Uso Institucional ITTLA  

---

## 1. Resumen Ejecutivo y Propósito

El propósito de este modelo es proporcionar una **estimación preventiva y explicable** a los tutores académicos del Instituto Tecnológico de Tlalnepantla sobre el riesgo a corto plazo de que un estudiante enfrente una **acreditación insuficiente en el siguiente periodo ($T+1$)**, definida como acreditar menos del 80% de los créditos que decida inscribir.

> [!IMPORTANT]
> **Declaración de Alcance:**  
> - El modelo **no predice deserción ni abandono definitivo**, sino la probabilidad de rezago inmediato en la carga inscrita del siguiente ciclo.
> - El modelo funciona estrictamente como **herramienta de asistencia y alerta temprana** para el tutor.  
> - **Nunca** debe utilizarse para tomar decisiones punitivas, limitar la matrícula del estudiante ni denegar servicios institucionales.

---

## 2. Factores y Datos de Entrada

El modelo evalúa un vector de **10 rasgos curriculares consolidados al corte del periodo $T$**, garantizando la ausencia de fuga de datos (*data leakage*):

1. `semestre_t`: Semestre que cursa el estudiante en el corte $T$ ($1 \le s \le 12$).
2. `creditos_inscritos_t`: Suma de créditos inscritos en el periodo $T$.
3. `tasa_acreditacion_t`: Razón entre créditos aprobados e inscritos en $T$ ($\in [0.0, 1.0]$).
4. `promedio_t`: Calificación promedio del periodo $T$ ($0.0 \le p \le 100.0$).
5. `reprobadas_t`: Asignaturas reprobadas (calificación $< 70$) en el periodo $T$.
6. `reprobadas_acumuladas`: Total acumulado de reprobaciones en la historia académica hasta $T$.
7. `repeticiones_t`: Asignaturas cursadas en oportunidad $\ge 2$ (repetición o especial) en $T$.
8. `delta_promedio`: Diferencia de promedio respecto al periodo anterior ($\text{promedio}_T - \text{promedio}_{T-1}$).
9. `periodos_con_reprobacion`: Número de semestres previos con al menos una materia reprobada.
10. `brecha_avance_pct`: Brecha de créditos respecto a la retícula ideal ponderada a 260 créditos.

### Variables Excluidas y Consideraciones Éticas
- **Asistencia en tiempo real:** Excluida formalmente porque en el ITTLA se toma en listas físicas por unidad temática (3 a 6 unidades) y se entrega al finalizar el semestre a la División de Apoyo Académico; no existe captura digital en tiempo real en el portal Ámbar.
- **Acuerdos tutoriales previos:** Excluidos para evitar fuga circular sintética con la variable objetivo.
- **Variables demográficas y de grupo:** Se excluyen género, edad, turno, grupo o tutor asignado para evitar sesgos discriminatorios y garantizar que la predicción se base exclusivamente en el mérito y la trayectoria académica auditable.

---

## 3. Datos de Entrenamiento y Validación

- **Origen de los datos:** Dataset sintético longitudinal generado a partir del plan de estudios oficial de Ingeniería en Tecnologías de la Información y Comunicaciones (ITIC, retícula piloto de 54 asignaturas y 260 créditos oficiales).
- **Semilla de reproducibilidad:** `42`.
- **Estructura temporal:** 10 periodos académicos (`2021-1` a `2025-2`) sobre 4 cohortes de ingreso.
- **Volumen total:** 180 estudiantes, 6,785 registros de materias cursadas y **998 observaciones longitudinales válidas $(T, T+1)$**.
- **Distribución de la etiqueta:**
  - `Clase 0` (Acreditación suficiente $\ge 80\%$): 807 ejemplos (80.86%).
  - `Clase 1` (Acreditación insuficiente $< 80\%$): 191 ejemplos (19.14%).
- **Protocolo de partición:** División estratificada 70% entrenamiento (699 observaciones) y 30% prueba independiente (299 observaciones).

---

## 4. Métricas Comparativas de Benchmarking (Conjunto de Prueba Independiente)

| Modelo | Exactitud Global | Balanced Accuracy | Recall (Riesgo) | Precisión (Riesgo) | F1-Score | Brier Score | Explicabilidad / Despliegue |
|---|---|---|---|---|---|---|---|
| **1. Línea Base Mayoritaria (Zero-R)** | 80.9% | 50.0% | 0.0% | 0.0% | 0.0% | 0.1906 | Nula (ignora el riesgo) |
| **2. Línea Base Semáforo (Reglas en $T$)** | 64.9% | 64.9% | **64.9%** | 30.3% | 41.3% | 0.3512 | Alta (reglas administrativas fijas) |
| **3. Regresión Logística L2** | 81.9% | **67.4%** | 43.9% | 53.2% | **48.1%** | 0.1346 | Media (coeficientes continuos) |
| **4. Árbol CART (Seleccionado)** | **83.3%** | 63.5% | 31.6% | **62.1%** | 41.9% | 0.1263 | **Máxima (reglas discretas si/no)** |
| **5. Bosque Aleatorio (Ensamble)** | 81.9% | 64.0% | 35.1% | 54.0% | 42.5% | **0.1231** | Baja (caja negra) |

### Análisis de Rendimiento
- **Semáforo vs. Modelo ML:** El semáforo administrativo tradicional exhibe alta cobertura (Recall 64.9%) pero una **precisión muy baja (30.3%)**, lo que genera un 70% de falsas alarmas que saturan la capacidad de atención tutorial. El Árbol CART eleva la precisión al **62.1%** con un Brier Score de solo **0.1263**, lo que significa que cuando el modelo predictivo señala riesgo, el tutor tiene más del doble de probabilidad de estar ante un caso real de acreditación insuficiente.
- **Árbol CART vs. Bosque:** El Árbol individual CART alcanza una exactitud superior al bosque aleatorio (83.3% vs 81.9%) con calibración casi idéntica (0.126 vs 0.123), ofreciendo la ventaja decisiva de ser serializable a un JSON transparente de solo 15 nodos.

---

## 5. Reglas de Inferencia del Árbol Seleccionado

El árbol evalúa una jerarquía transparente de umbrales:
1. **Primer nodo de decisión (`promedio_t <= 70.08`):**  
   Si el promedio del corte actual está en el límite de reprobación ($\le 70$) y el estudiante acumula $> 2$ reprobadas históricas en semestres tempranos ($\le 2$), la probabilidad de acreditación insuficiente en $T+1$ salta al **80.5%** (Clase: Riesgo).
2. **Segundo nodo de decisión (`promedio_t > 70.08` pero carga baja `creditos_inscritos <= 25.5`):**  
   Si el estudiante inscribe carga reducida pero acumula $> 2$ reprobadas previas, la probabilidad de rezago en $T+1$ es del **79.0%** (Clase: Riesgo).
3. **Casos regulares (`promedio_t > 81.38`):**  
   Estudiantes regulares con promedio superior a 81 y $\le 2$ semestres con reprobación presentan una probabilidad de riesgo de apenas **3.1%** (Clase: Regular).

---

## 6. Restricciones Técnicas y Compatibilidad con Hosting Compartido

- **Sin dependencias pesadas:** No requiere Python, PyTorch, TensorFlow ni scikit-learn en producción.
- **Inferencia en NestJS y PHP:** La inferencia consiste en evaluar la estructura de nodos exportada en [`backend/datos/modelo-arbol.json`](file:///c:/Users/elalo/source/repos/proyecto-residencias-profesionales/backend/datos/modelo-arbol.json), requiriendo menos de 20 líneas de código tanto en TypeScript como en PHP nativo.
- **Tiempo de ejecución:** $< 0.1$ milisegundos por estudiante.

