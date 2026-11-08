/**
 * Motor normativo simulado local (sin costo de API / zero budget).
 *
 * Basado estrictamente en el corpus institucional del TecNM:
 * - PROGRAMA DE TUTORÍAS DEL TECNOLÓGICO NACIONAL DE MÉXICO (PT TecNM, 2022)
 * - MANUAL DEL TUTOR DEL SISTEMA NACIONAL DE EDUCACIÓN SUPERIOR TECNOLÓGICA (SNIT, 2013)
 * - Lineamientos Académico-Administrativos del TecNM (Reglamento de Acreditación y Titulación)
 */

import type { FuenteRag, RespuestaAgente } from './respuesta';

export type FichaContextoEstudiante = {
  id: number;
  id_anonimo: string;
  carrera: string;
  grupo: string;
  semestre: number;
  nivel_alerta: string;
  promedio_periodo: number | null;
  materias_reprobadas: number | null;
  senales: string[];
  resumen?: string;
  probabilidad_rezago?: number | null;
};

export type EntradaPreguntaNormativa = {
  id: string;
  categoria: string;
  palabrasClave: string[];
  titulo: string;
  explicacion: string;
  evidencia: string;
  accionSugerida: string;
  fuentes: FuenteRag[];
};

export const BASE_CONOCIMIENTO_NORMATIVA: EntradaPreguntaNormativa[] = [
  {
    id: 'reprobacion_especial_baja',
    categoria: 'Acreditación y Reprobación',
    palabrasClave: [
      'especial',
      'reprob',
      'repeticion',
      'reprobo',
      'reprobar',
      'curso especial',
      'tercera oportunidad',
      'segunda oportunidad',
      'baja definitiva',
      'oportunidad',
      'ordinario',
    ],
    titulo: 'Consecuencias de reprobación en repetición y curso especial',
    explicacion:
      'Conforme a la normativa del TecNM y al Programa de Tutorías, el estudiante dispone de 3 oportunidades de acreditación para cada asignatura: Ordinario (1ª), Repetición (2ª) y Curso Especial (3ª). Cuando un estudiante no acredita una asignatura en repetición, queda forzado a cursarla obligatoriamente en curso especial en el siguiente periodo escolar. Si reprueba el curso especial, la consecuencia administrativa irreversible es la BAJA DEFINITIVA del Tecnológico Nacional de México, sin posibilidad de reingreso al mismo plan de estudios.',
    evidencia:
      '"El estudiante que no apruebe una asignatura en curso especial causa baja definitiva del Tecnológico Nacional de México sin posibilidad de reingreso al mismo plan de estudios. El tutor debe intervenir de inmediato al detectarse la inscripción en condición de especial." (Manual del Tutor del SNIT, Capítulo 2, págs. 23-25; Anexo 2, pág. 78; Programa de Tutorías del TecNM, Fase de Seguimiento, pág. 65).',
    accionSugerida:
      '1. Convocar a entrevista tutorial individual de emergencia. 2. Canalizar obligatoriamente a asesoría disciplinar o círculos de estudio en la academia correspondiente. 3. Firmar un acuerdo de seguimiento académico y limitar la carga crediticia para asegurar la concentración en la asignatura en curso especial.',
    fuentes: [
      {
        documento: 'MANUAL_DEL_TUTOR_SNIT_2013.pdf',
        emisor: 'SNIT / DGEST; marco de referencia institucional',
        version: '2013',
        vigencia_verificada: true,
        fragmento: 'Capítulo 2. Elementos para la actividad tutorial: Funciones del tutor y estatus de riesgo',
        pagina: 23,
      },
      {
        documento: 'PROGRAMA_DE_TUTORIAS_TECNM.pdf',
        emisor: 'Tecnológico Nacional de México; Dirección de Docencia',
        version: '2022',
        vigencia_verificada: true,
        fragmento: 'Fase de Acompañamiento y Seguimiento: Atención a estudiantes en riesgo por condiciones especiales',
        pagina: 65,
      },
    ],
  },
  {
    id: 'carga_academicas_creditos',
    categoria: 'Carga Académica',
    palabrasClave: [
      'credito',
      'creditos',
      'carga',
      'minima',
      'maxima',
      'limite',
      'cuantas materias',
      '36 creditos',
      '260 creditos',
      'minimo de materias',
      'carga academica',
    ],
    titulo: 'Límites de créditos y carga académica por semestre',
    explicacion:
      'En los planes de estudio del TecNM (como Ingeniería en TICs, con 260 créditos totales), la carga académica máxima autorizada es de 36 créditos por periodo escolar (para estudiantes regulares con promedio destacado o autorización de la División de Estudios Profesionales). No existe una carga mínima crediticia fija en la retícula, pero por lineamiento institucional se exige inscribir un mínimo de 3 asignaturas por periodo (aproximadamente entre 9 y 15 créditos). La carga promedio recomendada para concluir en 9 semestres es de 26 a 30 créditos por periodo.',
    evidencia:
      '"La carga académica del estudiante se define en función de su avance reticular y rendimiento, permitiendo un máximo de 36 créditos por periodo y garantizando la inscripción prioritaria de materias no acreditadas con al menos tres asignaturas en curso regular." (Manual del Tutor del SNIT, pág. 23, 38; Lineamientos Académico-Administrativos TecNM).',
    accionSugerida:
      '1. Verificar en la ficha del tutorado que no exceda 36 créditos. 2. Si el estudiante arrastra materias reprobadas, asesorarlo para inscribir una carga moderada (20-25 créditos) que garantice la aprobación.',
    fuentes: [
      {
        documento: 'MANUAL_DEL_TUTOR_SNIT_2013.pdf',
        emisor: 'SNIT / DGEST',
        version: '2013',
        vigencia_verificada: true,
        fragmento: 'Lineamiento de operación tutorial: carga de créditos y avance curricular',
        pagina: 38,
      },
      {
        documento: 'PROGRAMA_DE_TUTORIAS_TECNM.pdf',
        emisor: 'TecNM',
        version: '2022',
        vigencia_verificada: true,
        fragmento: 'Organización de la trayectoria académica y planeación de carga',
        pagina: 70,
      },
    ],
  },
  {
    id: 'modalidades_tutoria',
    categoria: 'Modalidades Tutoriales',
    palabrasClave: [
      'modalidad',
      'modalidades',
      'individual',
      'grupal',
      'tipos de tutoria',
      'tutoria grupal',
      'tutoria individual',
      'pares',
      'asesoria entre pares',
    ],
    titulo: 'Modalidades de tutoría: Individual, Grupal y Entre Pares',
    explicacion:
      'El Programa de Tutorías del TecNM establece dos modalidades esenciales de acompañamiento, complementadas por la tutoría entre pares:\n1. Tutoría Grupal: Orientada al grupo completo durante los primeros semestres (1° y 2°). Atiende inducción a la cultura institucional, métodos de estudio, integración social y competencias genéricas.\n2. Tutoría Individual: Atención personalizada a tutorados en situación de vulnerabilidad académica, rezago, semáforo amarillo/rojo o problemas personales/psicopedagógicos.\n3. Tutoría/Asesoría entre Pares: Acompañamiento disciplinar brindado por estudiantes destacados de semestres avanzados en materias de alta reprobación (ciencias básicas y programación).',
    evidencia:
      '"La tutoría comprende un conjunto de actividades que propician situaciones de aprendizaje... La tutoría individual brinda atención personalizada a lo largo del proceso formativo, mientras que la grupal fortalece la integración escolar y competencias transversales." (Programa de Tutorías del TecNM, págs. 13, 25-28, 59; Manual del Tutor del SNIT, págs. 17-19).',
    accionSugerida:
      '1. Si el grupo es de 1° o 2° semestre, programar sesiones grupales temáticas mensuales. 2. Citar a tutoría individual a todos los tutorados con alertas activas o semáforo rojo.',
    fuentes: [
      {
        documento: 'PROGRAMA_DE_TUTORIAS_TECNM.pdf',
        emisor: 'Tecnológico Nacional de México',
        version: '2022',
        vigencia_verificada: true,
        fragmento: 'Capítulo 2. Modalidades de la tutoría: Grupal, Individual y Entre pares',
        pagina: 26,
      },
      {
        documento: 'MANUAL_DEL_TUTOR_SNIT_2013.pdf',
        emisor: 'SNIT',
        version: '2013',
        vigencia_verificada: true,
        fragmento: '2.1.1 Tutoría individual y 2.1.2 Tutoría grupal',
        pagina: 17,
      },
    ],
  },
  {
    id: 'fases_pit_pat',
    categoria: 'Operación del Programa de Tutorías',
    palabrasClave: [
      'fases',
      'etapas',
      'pat',
      'pit',
      'proceso tutorial',
      'diagnostico',
      'planeacion',
      'acompañamiento',
      'seguimiento',
      'evaluacion',
      'plan de accion tutorial',
    ],
    titulo: 'Las cinco fases operativas del Programa de Tutorías (PT TecNM)',
    explicacion:
      'La operación tutorial en el TecNM se organiza cronológicamente en cinco fases continuas:\n1. Fase de Diagnóstico: Detección inicial de necesidades formativas, estilos de aprendizaje, habilidades de estudio y factores de riesgo socioeconómico.\n2. Fase de Planeación: Formulación del Plan de Acción Tutorial (PAT) semestral institucional y por carrera.\n3. Fase de Acompañamiento: Ejecución de las actividades formativas, entrevistas individuales, talleres y canalizaciones.\n4. Fase de Seguimiento: Monitoreo sistemático de calificaciones parciales, semáforo de riesgo, permanencia y cumplimiento de compromisos.\n5. Fase de Evaluación: Informe semestral de resultados, medición de impacto en reprobación/deserción y emisión de constancias a tutores.',
    evidencia:
      '"Dicha operación atiende la trayectoria académica desde cinco fases: diagnóstico, planeación, acompañamiento, seguimiento y evaluación... coordinando tres niveles de atención (Institucional, Carrera y Persona Tutora)." (Programa de Tutorías del TecNM, págs. 6, 59-68).',
    accionSugerida:
      '1. Al inicio del periodo: aplicar el diagnóstico inicial y registrar el PAT. 2. A mitad del periodo: revisar las evaluaciones parciales y semáforo. 3. Al final: rendir el informe de cumplimiento.',
    fuentes: [
      {
        documento: 'PROGRAMA_DE_TUTORIAS_TECNM.pdf',
        emisor: 'Tecnológico Nacional de México',
        version: '2022',
        vigencia_verificada: true,
        fragmento: 'Operación del Programa de Tutorías: Cinco fases de la trayectoria académica',
        pagina: 60,
      },
    ],
  },
  {
    id: 'canalizacion_apoyo',
    categoria: 'Canalizaciones y Apoyos',
    palabrasClave: [
      'canaliz',
      'psicolog',
      'asesoria',
      'asesorias',
      'apoyo',
      'ciencias basicas',
      'salud mental',
      'emocional',
      'depresion',
      'ansiedad',
      'beca',
      'becas',
      'servicios escolares',
      'problemas familiares',
    ],
    titulo: 'Protocolo de canalización a áreas especializadas',
    explicacion:
      'Cuando un estudiante presenta dificultades que superan el rol docente del tutor, es obligatorio realizar una canalización formal e inmediata a las áreas especializadas del campus:\n- Asesoría Académica/Disciplinar: Para rezago en asignaturas de ciencias básicas (cálculo, física, álgebra) o programación.\n- Orientación Psicológica / Psicopedagógica: Para problemáticas de salud mental, estrés ante exámenes, depresión, adicciones o crisis familiares.\n- Servicios Escolares: Para aclaración de estatus de kárdex, bajas temporales y prórrogas.\n- Becas / Apoyo Socioeconómico: Para vinculación con becas federales, alimentarias o exenciones institucionales.',
    evidencia:
      '"El tutor no es terapeuta ni asesor legal; al identificar problemas emocionales, médicos o socioeconómicos críticos, su responsabilidad es canalizar al estudiante formalmente a los servicios especializados correspondientes y dar seguimiento al dictamen." (Manual del Tutor del SNIT, pág. 48, 55; Programa de Tutorías del TecNM, pág. 59, 65-66).',
    accionSugerida:
      '1. Generar la ficha de canalización en el sistema. 2. Notificar a la Coordinación de Tutorías y al departamento correspondiente. 3. Registrar una acción tutorial con fecha de compromiso para verificar que el alumno asistió.',
    fuentes: [
      {
        documento: 'PROGRAMA_DE_TUTORIAS_TECNM.pdf',
        emisor: 'TecNM',
        version: '2022',
        vigencia_verificada: true,
        fragmento: 'Coordinación con programas de apoyo y canalización a instancias especializadas',
        pagina: 65,
      },
      {
        documento: 'MANUAL_DEL_TUTOR_SNIT_2013.pdf',
        emisor: 'SNIT',
        version: '2013',
        vigencia_verificada: true,
        fragmento: 'Herramientas de canalización y seguimiento institucional',
        pagina: 48,
      },
    ],
  },
  {
    id: 'herramientas_entrevista_foda',
    categoria: 'Herramientas Tutoriales',
    palabrasClave: [
      'herramienta',
      'herramientas',
      'entrevista',
      'foda',
      'linea de la vida',
      'ficha de identificacion',
      'instrumentos',
      'habitos de estudio',
      'asertividad',
      'autoestima',
    ],
    titulo: 'Herramientas diagnósticas e instrumentos para la acción tutorial',
    explicacion:
      'El Manual del Tutor del SNIT dota al tutor de cinco instrumentos técnicos estandarizados:\n1. Ficha de Identificación del Tutorado: Recopila datos demográficos, familiares, académicos previos y de salud.\n2. Entrevista Tutorial: Proceso dialógico individual basado en la empatía, confidencialidad y escucha activa.\n3. Línea de la Vida: Ejercicio introspectivo para identificar momentos significativos, éxitos y puntos de quiebre en la biografía del estudiante.\n4. Análisis FODA Personal: Reconocimiento de Fortalezas, Oportunidades, Debilidades y Amenazas académicas.\n5. Inventario de Habilidades de Estudio: Evaluación de administración del tiempo, concentración y técnicas de examen.',
    evidencia:
      '"Las herramientas para la actividad tutorial son los recursos de que se vale el tutor para desarrollar la competencia de identificar, analizar y diagnosticar deficiencias y potencialidades del estudiante... (Capítulo 4 Herramientas para la actividad tutorial)." (Manual del Tutor del SNIT, págs. 41-51, Anexos 5, 6 y 7).',
    accionSugerida:
      '1. Utilizar la Ficha de Identificación durante el primer mes. 2. Integrar los resultados del análisis FODA como base para formular metas de mejora en el plan de trabajo del estudiante.',
    fuentes: [
      {
        documento: 'MANUAL_DEL_TUTOR_SNIT_2013.pdf',
        emisor: 'SNIT / DGEST',
        version: '2013',
        vigencia_verificada: true,
        fragmento: 'Capítulo 4. Herramientas para la actividad tutorial (Entrevista, FODA, Línea de la vida)',
        pagina: 41,
      },
    ],
  },
  {
    id: 'servicio_social_residencia',
    categoria: 'Servicio Social y Residencia',
    palabrasClave: [
      'servicio social',
      'residencia',
      'residencia profesional',
      '480 horas',
      '70%',
      '80%',
      'requisitos de servicio',
      'requisitos de residencia',
      'titulacion',
    ],
    titulo: 'Requisitos y porcentajes para Servicio Social y Residencia Profesional',
    explicacion:
      'En la estructura curricular del TecNM:\n- Servicio Social (10 créditos): Es requisito indispensable haber cubierto como mínimo el 70% de los créditos del plan de estudios (182 créditos en planes de 260). Su duración es de 480 horas cumplidas en un plazo de entre 6 meses y 2 años.\n- Residencia Profesional (10 créditos): Requiere haber acreditado al menos el 80% de créditos del plan (208 créditos en planes de 260), tener liberado el Servicio Social y haber acreditado el 100% de las actividades complementarias (5 créditos acumulados en tutoría, eventos académicos, deporte o cultura).',
    evidencia:
      '"El servicio social exige un avance mínimo del 70% de créditos y 480 horas de prestación. La residencia profesional requiere un avance del 80%, servicio social liberado y no contar con asignaturas pendientes en condición de curso especial." (Lineamientos Académico-Administrativos TecNM; Manual del Tutor del SNIT, pág. 23, 79).',
    accionSugerida:
      '1. Revisar en la retícula interactiva que el alumno haya alcanzado los 182 créditos para servicio o 208 para residencia. 2. Validar que las actividades complementarias estén acreditadas en su expediente.',
    fuentes: [
      {
        documento: 'MANUAL_DEL_TUTOR_SNIT_2013.pdf',
        emisor: 'SNIT',
        version: '2013',
        vigencia_verificada: true,
        fragmento: 'Lineamientos de servicio social, residencia y actividades complementarias',
        pagina: 79,
      },
    ],
  },
  {
    id: 'baja_temporal_comite',
    categoria: 'Bajas y Prórrogas',
    palabrasClave: [
      'baja temporal',
      'prorroga',
      'tiempo limite',
      'comite academico',
      '12 semestres',
      'suspender estudios',
      'tiempo maximo',
      'baja justificada',
    ],
    titulo: 'Procedimiento para baja temporal, tiempo límite y Comité Académico',
    explicacion:
      'El tiempo máximo reglamentario para concluir una carrera de licenciatura en el TecNM es de 12 semestres (tiempo regular de 9-10 semestres más un 50% de tolerancia). El estudiante que requiera suspender temporalmente sus estudios por causas justificadas (salud, trabajo, fuerza mayor) debe solicitar una Baja Temporal por escrito al Comité Académico. Los semestres autorizados bajo baja temporal formal no se computan dentro del tiempo límite de 12 semestres.',
    evidencia:
      '"El Comité Académico dictamina las solicitudes de baja temporal justificada y solicitudes de prórroga para estudiantes próximos a agotar el tiempo máximo de doce periodos escolares." (Manual de Lineamientos TecNM; Programa de Tutorías del TecNM, pág. 60, 70; Manual del Tutor del SNIT, pág. 35, 79).',
    accionSugerida:
      '1. Asistir al tutorado en la redacción de la carta de motivos dirigida al Comité Académico. 2. Adjuntar los justificantes médicos o laborales pertinentes antes del cierre de altas y bajas del periodo.',
    fuentes: [
      {
        documento: 'PROGRAMA_DE_TUTORIAS_TECNM.pdf',
        emisor: 'Tecnológico Nacional de México',
        version: '2022',
        vigencia_verificada: true,
        fragmento: 'Fase de Planeación y Comité Académico en situaciones especiales',
        pagina: 70,
      },
      {
        documento: 'MANUAL_DEL_TUTOR_SNIT_2013.pdf',
        emisor: 'SNIT',
        version: '2013',
        vigencia_verificada: true,
        fragmento: 'Estatus del estudiante y dictámenes del Comité Académico',
        pagina: 35,
      },
    ],
  },
  {
    id: 'semaforo_niveles_alerta',
    categoria: 'Semáforo y Alertas Tempranas',
    palabrasClave: [
      'semaforo',
      'color',
      'rojo',
      'amarillo',
      'verde',
      'sin historial',
      'alertas tempranas',
      'indicadores de riesgo',
      'por que estoy en rojo',
      'por que estoy en amarillo',
      'estado',
      'estatus',
      'situacion',
      'situacion academica',
      'en que estado',
      'como esta',
      'como va',
      'desempeño',
      'desempeno',
      'diagnostico',
      'estudiante',
      'alumno',
      'alerta',
      'nivel',
      'nivel de alerta',
      'resumen del estudiante',
    ],
    titulo: 'Criterios de clasificación del semáforo institucional',
    explicacion:
      'El Semáforo Institucional clasifica objetivamente el nivel de riesgo del estudiante con base en las reglas RA-01 a RA-08:\n- Verde (Regular): 100% de asignaturas acreditadas en el periodo de referencia.\n- Amarillo (Riesgo Preventivo): 1 o 2 asignaturas no acreditadas, o dos evaluaciones parciales no acreditadas en una misma asignatura.\n- Rojo (Riesgo Crítico): 3 o más asignaturas no acreditadas en el periodo de referencia, o encontrarse cursando una asignatura en condición de Curso Especial.\n- Sin Historial: Estudiante de primer ingreso en su primer semestre, quien no cuenta con historial de corte previo.',
    evidencia:
      '"La detección oportuna mediante indicadores de desempeño en cortes previos permite segmentar la atención tutorial para priorizar a estudiantes con rezago recurrente o asignaturas críticas reprobadas." (Programa de Tutorías del TecNM, pág. 65, 68; Reglas Institucionales RA-01 a RA-08).',
    accionSugerida:
      '1. Si el alumno está en Amarillo: verificar qué materia reprobó y sugerir asesoría académica preventiva. 2. Si está en Rojo: registrar entrevista obligatoria y monitorear fechas de exámenes especiales.',
    fuentes: [
      {
        documento: 'PROGRAMA_DE_TUTORIAS_TECNM.pdf',
        emisor: 'TecNM',
        version: '2022',
        vigencia_verificada: true,
        fragmento: 'Seguimiento de la permanencia y acreditación de aprendizajes',
        pagina: 68,
      },
    ],
  },
];

/**
 * Normaliza texto para búsqueda por palabras clave: minúsculas, sin acentos ni puntuación.
 */
function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Motor de búsqueda y respuesta simulada local por palabras clave.
 */
export function responderConsultaSimulada(
  pregunta: string,
  ficha: FichaContextoEstudiante | null = null,
): RespuestaAgente & { modo: 'simulado' } {
  const preguntaNorm = normalizarTexto(pregunta);
  const palabrasPregunta = preguntaNorm.split(' ').filter((p) => p.length >= 3);

  let mejorPuntaje = 0;
  let mejorEntrada: EntradaPreguntaNormativa | null = null;

  for (const entrada of BASE_CONOCIMIENTO_NORMATIVA) {
    let puntos = 0;
    for (const kw of entrada.palabrasClave) {
      const kwNorm = normalizarTexto(kw);
      if (preguntaNorm.includes(kwNorm)) {
        puntos += kwNorm.includes(' ') ? 5 : 3;
      } else {
        for (const token of palabrasPregunta) {
          if (token.startsWith(kwNorm) || kwNorm.startsWith(token)) {
            puntos += 1;
          }
        }
      }
    }

    if (puntos > mejorPuntaje) {
      mejorPuntaje = puntos;
      mejorEntrada = entrada;
    }
  }

  // Si se proporcionó una ficha de estudiante y la pregunta inquiere sobre su estado, situación o desempeño
  // o menciona al estudiante, enlazar directamente con la clasificación del semáforo y estatus institucional
  const esConsultaEstatusEstudiante =
    Boolean(ficha) &&
    (preguntaNorm.includes('estado') ||
      preguntaNorm.includes('estatus') ||
      preguntaNorm.includes('situacion') ||
      preguntaNorm.includes('como esta') ||
      preguntaNorm.includes('como va') ||
      preguntaNorm.includes('diagnostico') ||
      preguntaNorm.includes('desempeno') ||
      preguntaNorm.includes('resumen') ||
      preguntaNorm.includes('nivel') ||
      preguntaNorm.includes('alerta') ||
      preguntaNorm.includes('semaforo'));

  if (esConsultaEstatusEstudiante && (!mejorEntrada || mejorPuntaje < 2)) {
    mejorEntrada = BASE_CONOCIMIENTO_NORMATIVA.find((e) => e.id === 'semaforo_niveles_alerta') ?? null;
    mejorPuntaje = 5;
  }

  // Umbral mínimo de relevancia: si no coincide ninguna palabra clave, abstención honesta
  if (!mejorEntrada || mejorPuntaje < 2) {
    return {
      id_estudiante_anonimo: ficha?.id_anonimo ?? null,
      nivel_alerta: ficha?.nivel_alerta ?? null,
      indicadores_activos: ficha?.senales ?? [],
      explicacion:
        'No se identificaron lineamientos o preceptos normativos aplicables en el corpus oficial del TecNM (Programa de Tutorías 2022 y Manual del Tutor 2013) para la consulta realizada. Por política institucional de integridad académica, el asistente se abstiene de especular o inventar respuestas fuera del reglamento oficial.',
      evidencia:
        'Corpus normativo consultado: PROGRAMA_DE_TUTORIAS_TECNM.pdf y MANUAL_DEL_TUTOR_SNIT_2013.pdf. Sin coincidencia concluyente.',
      accion_sugerida:
        'Formular la pregunta empleando términos institucionales (por ejemplo: "curso especial", "reprobación", "créditos", "baja temporal", "modalidades de tutoría", "servicio social" o "canalización psicológica").',
      fuentes_rag: [],
      limitaciones:
        'Modo simulado local sin costo. Las consultas normativas están limitadas a temas reglamentados en los manuales oficiales del TecNM.',
      validacion_humana_requerida: true,
      abstencion: true,
      modo: 'simulado',
    };
  }

  let explicacionFinal = mejorEntrada.explicacion;
  let accionFinal = mejorEntrada.accionSugerida;

  // Si se proporcionó la ficha de un estudiante específico, enriquecer la respuesta
  if (ficha) {
    const semaforoDesc =
      ficha.nivel_alerta === 'rojo'
        ? 'en nivel ROJO (Riesgo Crítico)'
        : ficha.nivel_alerta === 'amarillo'
          ? 'en nivel AMARILLO (Riesgo Preventivo)'
          : ficha.nivel_alerta === 'sin_historial'
            ? 'en nivel SIN HISTORIAL (Primer Ingreso)'
            : 'en nivel VERDE (Regular)';

    const rezagoDetalle =
      ficha.probabilidad_rezago !== null && ficha.probabilidad_rezago !== undefined
        ? ` · Probabilidad predictiva de rezago (CART): ${(ficha.probabilidad_rezago * 100).toFixed(1)}%`
        : '';

    const senalesDesc =
      ficha.senales && ficha.senales.length > 0
        ? `Indicadores activos:\n${ficha.senales.map((s) => `• ${s}`).join('\n')}\n\n`
        : '';

    const resumenMetricas = ficha.resumen ? `${ficha.resumen}\n\n` : '';

    explicacionFinal =
      `[Ficha académica de ${ficha.id_anonimo} - Semestre ${ficha.semestre}, Grupo ${ficha.grupo}, ${ficha.carrera}]:\n` +
      `Estatus institucional: Clasificado ${semaforoDesc}${rezagoDetalle}.\n` +
      resumenMetricas +
      senalesDesc +
      `Fundamento normativo aplicable:\n${mejorEntrada.explicacion}`;

    if (ficha.nivel_alerta === 'rojo') {
      accionFinal = `[Atención prioritaria]: ${accionFinal} Recomendar entrevista tutorial individual obligatoria antes del cierre de corte.`;
    } else if (ficha.nivel_alerta === 'amarillo') {
      accionFinal = `[Atención preventiva]: ${accionFinal} Supervisar evaluaciones parciales y programar asesoría disciplinar.`;
    } else {
      accionFinal = `[Acompañamiento regular]: ${accionFinal} El estudiante mantiene trayectoria regular; continuar con sesiones de tutoría grupal.`;
    }
  }

  return {
    id_estudiante_anonimo: ficha?.id_anonimo ?? null,
    nivel_alerta: ficha?.nivel_alerta ?? null,
    indicadores_activos: ficha?.senales ?? [],
    explicacion: explicacionFinal,
    evidencia: mejorEntrada.evidencia,
    accion_sugerida: accionFinal,
    fuentes_rag: mejorEntrada.fuentes,
    limitaciones:
      'Respuesta generada por el Motor Normativo Simulado (Local sin costo de API) con base en el corpus institucional oficial del TecNM. No reemplaza dictámenes oficiales del Comité Académico.',
    validacion_humana_requerida: true,
    abstencion: false,
    modo: 'simulado',
  };
}

