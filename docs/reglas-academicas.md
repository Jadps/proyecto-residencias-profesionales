# Marco de Reglas Académicas y Semáforo Tutorial

> **Documento de especificación técnica y metodológica — Etapa E0 (Actualizado con información institucional confirmada)**  
> Proyecto: Sistema de Apoyo Tutorial · Instituto Tecnológico de Tlalnepantla (ITTLA)  
> Carrera Piloto: **Ingeniería en Tecnologías de la Información y Comunicaciones (Plan ITIC-2010)**  
> Especialidad: **Ciberseguridad y Cómputo Forense (`ITIE-CCF-2024-01`)**  
> Fuente de validación: Portal de Control Escolar Ámbar ITTLA (`tlalnepantla.ambar.tecnm.mx`) y Retícula Oficial TecNM.

---

## 1. Contexto y Parámetros Institucionales Confirmados

A partir de la consulta de los registros oficiales de control escolar (sistema Ámbar ITTLA) y el documento oficial de retícula:

| Parámetro institucional | Valor oficial | Evidencia / Detalle operativo |
| :--- | :---: | :--- |
| **Umbral mínimo aprobatorio** | **70 / 100** | Calificación numérica mínima en escala de 0 a 100. Calificaciones $\ge 70$ acreditan; $< 70$ reprueban. |
| **Créditos totales oficiales del plan** | **260 créditos** | Desglose oficial TecNM:<br>• Estructura genérica (tronco común): 210 créditos<br>• Módulo de especialidad: 25 créditos<br>• Residencia Profesional (`RPCP`): 10 créditos<br>• Servicio Social (`SST1301`): 10 créditos<br>• Actividades Complementarias (`ACT1301`): 5 créditos |
| **Créditos típicamente cursados en aula** | **240 a 250 créditos** | Debido a que la retícula lista un abanico de optativas de especialidad (`CCD-2406`, `CCD-2407`, `CCD-2408`) de las cuales el alumno no cursa todas, el acumulado curricular en materias de aula ronda los 240–250 créditos. |
| **Límites de carga por periodo** | **Mínimo:** 3 asignaturas (~9 a 15 créditos)<br>**Máximo:** 36 créditos | No hay límite inferior estricto en créditos, pero existe restricción de inscribir al menos 3 materias por semestre ordinario. |
| **Régimen de oportunidades y bajas** | **Máximo 2 reprobaciones (3 oportunidades)** | **1ª inscripción:** Curso Ordinario.<br>**2ª inscripción:** Repetición (si reprueba ordinario).<br>**3ª inscripción:** Curso Especial (si reprueba repetición). Es **obligatorio inscribirlo de inmediato**; si no se acredita, causa **baja definitiva reglamentaria**. |
| **Registro de asistencia escolar** | **NO existe registro institucional** | El sistema de control escolar del ITTLA **no registra asistencias**. Por ende, la asistencia no es un dato institucional disponible ni auditable para el cálculo de riesgo. |
| **Seriación de asignaturas** | **Existe de forma secuencial** | Cadenas críticas clave:<br>• Cálculo Diferencial $\rightarrow$ Cálculo Integral $\rightarrow$ Probabilidad y Estadística<br>• Fundamentos de Programación $\rightarrow$ POO $\rightarrow$ Estructuras de Datos $\rightarrow$ Programación II<br>• Fundamentos de BD $\rightarrow$ Taller de BD $\rightarrow$ BD Distribuidas |

---

## 2. Catálogo Oficial de Asignaturas y Claves de TICs

### Especialidad: Ciberseguridad y Cómputo Forense (`ITIE-CCF-2024-01`)

#### Semestre 1 (26 créditos)
* `ACF-0901` Cálculo Diferencial (3-2-5)
* `AEF-1032` Fundamentos de Programación (3-2-5)
* `TIF-1019` Matemáticas Discretas I (3-2-5)
* `TIP-1017` Introducción a las TIC's (3-0-3)
* `ACA-0907` Taller de Ética (0-4-4)
* `ACC-0906` Fundamentos de Investigación (2-2-4)
* `TUT05` Tutorías TICs (0 créditos, acreditable)

#### Semestre 2 (29 a 30 créditos)
* `ACF-0902` Cálculo Integral (3-2-5)
* `AEB-1054` Programación Orientada a Objetos (1-4-5)
* `TIF-1020` Matemáticas Discretas II (3-2-5)
* `ACF-0903` Álgebra Lineal (3-2-5)
* `TIF-1009` Contabilidad y Costos (3-2-5)
* `AEC-1053` Probabilidad y Estadística (2-2-4) *(en Ámbar y retícula oficial es de 4 créditos)*

#### Semestre 3 (27 créditos)
* `TIE-1018` Matemáticas Aplicadas a Comunicaciones (3-1-4)
* `TID-1012` Estructuras y Organización de Datos (2-3-5)
* `AEF-1031` Fundamentos de Base de Datos (3-2-5)
* `TIC-1002` Administración Gerencial (2-2-4)
* `TIC-1011` Electricidad y Magnetismo (2-2-4)
* `ACD-0908` Desarrollo Sustentable (2-3-5)

#### Semestre 4 (31 a 32 créditos)
* `TID-1004` Análisis de Señales y Sistemas de Comunicación (2-3-5)
* `TIB-1024` Programación II (1-4-5)
* `AEA-1063` / `AEH-1063` Taller de Base de Datos (0-4-4)
* `TIC-1014` Ingeniería de Software (2-2-4)
* `TID-1008` Circuitos Eléctricos y Electrónicos (2-3-5)
* `TIF-1021` Matemáticas para la Toma de Decisiones (3-2-5)
* `TIC-1005` Arquitectura de Computadoras (2-2-4)

#### Semestre 5 (28 créditos)
* `TIF-1013` Fundamentos de Redes (3-2-5)
* `TIF-1030` Telecomunicación (3-2-5)
* `TIF-1007` Base de Datos Distribuidas (3-2-5)
* `TIC-1028` Taller de Ingeniería de Software (0-4-4)
* `AEC-1061` Sistemas Operativos I (2-2-4)
* `TIF-1001` Administración de Proyectos (3-2-5)

#### Semestre 6 (28 créditos)
* `TIF-1026` Redes de Computadoras (3-2-5)
* `TIB-1025` Programación WEB (1-4-5)
* `AEB-1011` Desarrollo de Aplicaciones para Dispositivos Móviles (1-4-5)
* `TIC-1029` Tecnologías Inalámbricas (2-2-4)
* `AED-1062` Sistemas Operativos II (2-3-5)
* `ACA-0909` Taller de Investigación I (0-4-4)

#### Semestre 7 (Tronco común + Especialidad)
* `TIF-1027` Redes Emergentes (3-2-5)
* `TIC-1022` Negocios Electrónicos I (2-2-4)
* `CCD-2401` Fundamentos de Ciberseguridad (2-3-5) **[Especialidad]**
* `TIH-1016` Interacción Humano Computadora (1-3-4)
* `CCD-2402` Gestión de la Seguridad de la Información (2-3-5) **[Especialidad]**
* `ACA-0910` Taller de Investigación II (0-4-4)
* **Optativas de Especialidad (el alumno selecciona el paquete requerido):**
  * `CCD-2406` Taller de Habilidades Blandas para ITICS (2-3-5)
  * `CCD-2407` Análisis de Riesgos Informáticos (2-3-5)
  * `CCD-2408` Seguridad para Aplicaciones en Línea (2-3-5)

#### Semestre 8 (Tronco común + Especialidad)
* `TIF-1003` Administración y Seguridad de Redes (1-4-5) **[Especialidad]**
* `TIC-1023` Negocios Electrónicos II (2-2-4)
* `CCD-2403` Análisis Forense Informático (2-3-5) **[Especialidad]**
* `TIC-1015` Ingeniería del Conocimiento (2-2-4)
* `CCD-2404` Seguridad en Entornos Móviles (2-3-5) **[Especialidad]**
* `TID-1010` Desarrollo de Emprendedores (2-3-5)
* `SST1301` Servicio Social (10 créditos)

#### Semestre 9 (Cierre y Titulación)
* `RPCP` Residencia Profesional (10 créditos)
* `TIC-1006` Auditoría en Tecnologías de la Información (2-2-4)
* `CCD-2405` Hardening Informático (2-3-5) **[Especialidad]**
* `ACT1301` Actividades Complementarias (5 créditos)

---

## 3. Semántica Rigurosa del Historial Académico

En correspondencia con el sistema Ámbar del ITTLA:
1. **Asignatura en curso (`en_curso` / "Carga actual"):**
   Materia inscrita en el periodo escolar activo. Cuenta para los créditos inscritos. Sus parciales están en proceso y no se computa como faltante ni reprobada.
2. **Asignatura acreditada (`aprobada` / "Materia aprobada"):**
   Materia con calificación final $\ge 70$ y resultado aprobatorio. Libera créditos de avance curricular.
3. **Asignatura no acreditada (`reprobada` / "Materia reprobada"):**
   Materia con calificación $< 70$. Aumenta el conteo de reprobadas e incrementa la oportunidad para la siguiente inscripción.
4. **Materia optativa (`optativa`):**
   Materia de especialidad ofrecida en la retícula que el alumno no requiere cursar si ya cubrió sus 25 créditos de especialidad con las asignaturas electas.
5. **Resultado pendiente o no exigible (`pendiente`):**
   Evaluación parcial o corte no exigible en la fecha de consulta.
6. **Información faltante (`sin_registro`):**
   Materia inscrita en un periodo histórico cerrado que carece de calificación final. Detona `informacion_insuficiente`.
7. **Información contradictoria (`inconsistencia`):**
   Registro con incongruencia lógica (ej. calificación 80 pero resultado 'reprobado'). Detona `inconsistencia`.
8. **Ausencia de inscripción ($\ne$ Reprobación):**
   Materia que el alumno no ha cursado. **No cuenta como reprobada**. Se computa como materia pendiente de avance.

---

## 4. Implicaciones para el Semáforo y el Modelo de ML

### 4.1 Semáforo Tutorial (Reglas RA):
* **RA-06 (Curso Especial = ROJO):** Queda plenamente justificada con la normativa confirmada: quien está en curso especial tiene su última oportunidad reglamentaria; reprobarlo implica la **baja definitiva**.
* **RA-09 (Reprobación Repetida = AMARILLO/ROJO):** Detectar si un alumno cursa una materia en oportunidad 2 (repetición) permite alertar tempranamente antes de que caiga en curso especial.
* **Eliminación de la Asistencia de las Reglas:** Al confirmarse que no se registra asistencia en el sistema escolar, el semáforo y las alertas deben operar sobre: reprobaciones, oportunidades, parciales no acreditados y créditos acumulados.

### 4.2 Variable Objetivo de Machine Learning:
* Se ratifica la definición: **Acreditación insuficiente en el siguiente periodo (`acreditacion_insuficiente_t1`)**, definida como acreditar $< 80\%$ de los créditos inscritos en $T+1$ (con análisis de sensibilidad al $70\%$ y $90\%$).
* Se separa formalmente del cálculo de avance reticular acumulado (frente a los 260 créditos oficiales).
