# Especificación Formal del Modelo Predictivo de Riesgo Académico
## Variable Objetivo, Rasgos Curriculares y Restricciones Arquitectónicas

**Proyecto:** Apoyo Tutorial — Residencia Profesional  
**Institución:** Instituto Tecnológico de Tlalnepantla (TecNM / ITTLA)  
**Versión:** 1.0.0 (Etapa E4)  
**Fecha:** Noviembre 2026  

---

## 1. Definición Formal de la Variable Objetivo

### 1.1 Denominación Oficial
La variable dependiente a predecir se denomina estrictamente:  
**Acreditación insuficiente en el siguiente periodo** (`acreditacion_insuficiente_t1`).

> [!IMPORTANT]
> Esta variable **no es deserción** ni abandono escolar, ni abandono del plan de estudios. Modela el riesgo inmediato a corto plazo ($T+1$) de no cumplir con un avance académico satisfactorio en los créditos que el propio estudiante decidió inscribir.

### 1.2 Formulación Matemática
Para un estudiante $i$ en un periodo de corte $T$, la etiqueta observada en el periodo inmediato siguiente $T+1$ es una variable binaria:

$$Y_{i, T+1} = \begin{cases} 
1 & \text{si } \text{TasaAcreditacion}_{i, T+1} < \theta \\ 
0 & \text{si } \text{TasaAcreditacion}_{i, T+1} \ge \theta 
\end{cases}$$

Donde:
$$\text{TasaAcreditacion}_{i, T+1} = \frac{\text{Créditos Acreditados}_{i, T+1}}{\text{Créditos Inscritos}_{i, T+1}}$$

- **Umbral institucional base:** $\theta = 0.80$ (80% de créditos inscritos acreditados).
- **Umbrales para análisis de sensibilidad:** $\theta \in \{0.70, 0.90\}$.
- **Criterio de acreditación:** Calificación final $\ge 70$ (escala estándar TecNM).

### 1.3 Criterios de Exclusión (Registros Inválidos para ML)
Un par longitudinal $(T, T+1)$ **no es válido para entrenamiento ni evaluación** y debe ser excluido si:
1. **Ausencia de inscripción en $T+1$:** $\text{Créditos Inscritos}_{i, T+1} = 0$. Puede corresponder a baja temporal reglamentaria, conclusión del plan de estudios o registro administrativo incompleto. No debe imputarse como reprobación.
2. **Corte incompleto en $T+1$:** Todas las materias de $T+1$ tienen resultado `en_curso`, `pendiente` o `sin_registro` sin calificaciones numéricas auditables al momento del corte.
3. **Inconsistencia lógica insalvable:** Registros donde una materia reporta `aprobado` con calificación $< 70$ o `reprobado` con calificación $\ge 70$.

---

## 2. Vector de Rasgos Observable en el Periodo $T$

El modelo predictivo dispone **únicamente** de información consolidada hasta el periodo $T$. Se prohíbe estrictamente cualquier fuga de información (*data leakage*) proveniente de $T+1$.

| # | Clave del Rasgo | Tipo | Rango / Dominio | Descripción Técnica |
|---|---|---|---|---|
| 1 | `semestre_t` | Entero | $1 \le s \le 12$ | Semestre numérico alcanzado por el estudiante en el corte $T$ (dinámico por trayectoria, no fijo). |
| 2 | `creditos_inscritos_t` | Entero | $0 \le c \le 36$ | Suma total de créditos inscritos en el periodo de corte $T$. |
| 3 | `tasa_acreditacion_t` | Flotante | $[0.0, 1.0]$ | $\frac{\text{créditos acreditados}_T}{\text{créditos inscritos}_T}$. Si inscritos = 0, se define como 0.0. |
| 4 | `promedio_t` | Flotante | $[0.0, 100.0]$ | Promedio aritmético o ponderado de calificaciones en el periodo $T$. |
| 5 | `reprobadas_t` | Entero | $0 \le r \le 10$ | Conteo de materias no acreditadas (calificación $< 70$) en el periodo $T$. |
| 6 | `reprobadas_acumuladas` | Entero | $0 \le r_{\text{acum}} \le 40$ | Conteo total acumulado de reprobaciones en toda la trayectoria histórica hasta $T$. |
| 7 | `repeticiones_t` | Entero | $0 \le rep \le 8$ | Asignaturas cursadas en oportunidad $\ge 2$ (repetición o especial) en el periodo $T$. |
| 8 | `delta_promedio` | Flotante | $[-100.0, +100.0]$ | $\text{promedio}_T - \text{promedio}_{T-1}$. Para primer ingreso o sin periodo $T-1$, se define como $0.0$. |
| 9 | `periodos_con_reprobacion` | Entero | $0 \le p \le 12$ | Conteo de periodos semestrales previos en los que el estudiante reprobó al menos 1 asignatura. |
| 10 | `brecha_avance_pct` | Flotante | $[0.0, 1.0]$ | $\max\left(0, \frac{\text{Créditos Esperados Retícula}_T - \text{Créditos Acumulados}_T}{260}\right)$. |

---

## 3. Variables Explícitamente Excluidas y Justificación

1. **Porcentaje de asistencia (`porcentaje_asistencia`):**  
   *Justificación institucional:* En el ITTLA, la asistencia se registra tradicionalmente de forma física en papel por unidad temática (3 a 6 unidades según los créditos de la materia) y se entrega al finalizar el semestre a la División de Apoyo Académico. No se captura en tiempo real en el portal Ámbar. Incluirla crearía una señal falsa o inoperable en producción.
2. **Acuerdos tutoriales vencidos (`acuerdos_vencidos`):**  
   *Justificación metodológica:* En la versión preliminar sintética, los acuerdos vencidos generaban fuga circular con la variable a predecir. Un modelo predictivo debe anticipar el riesgo antes de que un tutor genere o incumpla una cita.
3. **Variables sociodemográficas y de agrupamiento:**  
   *Justificación ética y de equidad:* Identificadores de tutor, número de grupo, edad o género se excluyen para evitar sesgos discriminatorios y sobreajuste espurio. El modelo se fundamenta exclusivamente en la trayectoria curricular auditable.

---

## 4. Restricciones de Despliegue e Inferencia (Hosting Compartido)

1. **Inferencia sin Python en tiempo de ejecución:**
   El modelo final entrenado se serializa en una estructura JSON transparente (árbol de decisión CART).
2. **Paridad de implementación:**
   - La inferencia se ejecuta con una función pura en TypeScript en el backend actual (NestJS).
   - La misma función pura se trasladará a PHP nativo cuando se ejecute la fase de hosting compartido.
   - No requiere extensiones compiladas C, ni bibliotecas externas en producción.
3. **Determinismo y auditabilidad:**
   Cada predicción debe acompañarse de los umbrales de decisión que la activaron (e.g. `tasa_acreditacion_t <= 0.60` y `repeticiones_t >= 1`), ofreciendo interpretabilidad total tanto para tutores como para auditorías institucionales.

