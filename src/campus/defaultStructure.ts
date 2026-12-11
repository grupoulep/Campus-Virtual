import {
  serializeExamConfig,
  type CampusCourse,
  type CampusLesson,
  type CourseStructureNode,
} from './types';

/**
 * Generates an initial Phases -> Activities -> Panels structure for a course
 * based on its existing lessons (or sensible defaults if the course has no lessons yet).
 */
export function buildDefaultCourseStructure(
  course: Pick<CampusCourse, 'id' | 'title' | 'summary' | 'endDate'>,
  lessons: CampusLesson[]
): CourseStructureNode[] {
  const now = new Date();
  const nodes: CourseStructureNode[] = [];

  const phase1Id = 'fase-1';
  const phase2Id = 'fase-2';

  nodes.push({
    id: phase1Id,
    courseId: course.id,
    nodeType: 'phase',
    parentId: '',
    order: 1,
    title: 'Fase 1 · Fundamentos y exploración',
    description: `Conceptos base, guías iniciales y primeras actividades prácticas de ${course.title}.`,
    panelType: '',
    content: '',
    resourceUrl: '',
    dueDate: '',
    quizQuestion: '',
    quizOptions: [],
    quizCorrectIndex: -1,
    createdAt: now,
    updatedAt: now,
  });

  nodes.push({
    id: phase2Id,
    courseId: course.id,
    nodeType: 'phase',
    parentId: '',
    order: 2,
    title: 'Fase 2 · Aplicación y cierre',
    description: 'Desarrollo práctico, debate colaborativo, biblioteca y entrega final del curso.',
    panelType: '',
    content: '',
    resourceUrl: '',
    dueDate: '',
    quizQuestion: '',
    quizOptions: [],
    quizCorrectIndex: -1,
    createdAt: now,
    updatedAt: now,
  });

  const sortedLessons = [...lessons].sort((a, b) => a.order - b.order);

  // Activity 1 in Phase 1
  const act1Id = 'act-1-1';
  const firstLesson = sortedLessons[0];
  nodes.push({
    id: act1Id,
    courseId: course.id,
    nodeType: 'activity',
    parentId: phase1Id,
    order: 1,
    title: firstLesson ? `Actividad 1 · ${firstLesson.title}` : 'Actividad 1 · Introducción',
    description: firstLesson?.moduleTitle || 'Lectura principal, guía de orientación y examen diagnóstico.',
    panelType: '',
    content: '',
    resourceUrl: '',
    dueDate: '',
    quizQuestion: '',
    quizOptions: [],
    quizCorrectIndex: -1,
    createdAt: now,
    updatedAt: now,
  });

  nodes.push(
    {
      id: 'pan-1-1-lectura',
      courseId: course.id,
      nodeType: 'panel',
      parentId: act1Id,
      order: 1,
      title: firstLesson ? `Lectura: ${firstLesson.title}` : 'Lectura principal',
      description: 'Material de lectura obligatorio para comprender los fundamentos.',
      panelType: 'lectura',
      content:
        firstLesson?.content ||
        `${course.summary}\n\nRevisa este contenido base antes de iniciar las actividades prácticas de la fase.`,
      resourceUrl: '',
      dueDate: '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'pan-1-1-guia',
      courseId: course.id,
      nodeType: 'panel',
      parentId: act1Id,
      order: 2,
      title: 'Guía de aprendizaje · Fase 1',
      description: 'Orientaciones paso a paso para organizar tu estudio y evidencias.',
      panelType: 'guia',
      content:
        '1. Lee atentamente el material de la actividad.\n2. Toma apuntes de los conceptos clave y ejemplos.\n3. Resuelve la evaluación de comprobación para validar tu avance.',
      resourceUrl: firstLesson?.videoUrl || '',
      dueDate: '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    }
  );

  if (firstLesson?.quizQuestion && firstLesson.quizOptions.length >= 2) {
    const secondQuizLesson = sortedLessons.find(
      (l, idx) => idx > 0 && l.quizQuestion && l.quizOptions.length >= 2
    );
    const defaultQuestions = [
      {
        id: 'q-1',
        question: firstLesson.quizQuestion,
        options: [...firstLesson.quizOptions],
        correctIndex: firstLesson.quizCorrectIndex,
        points: secondQuizLesson ? 2.5 : 5.0,
      },
      ...(secondQuizLesson
        ? [
            {
              id: 'q-2',
              question: secondQuizLesson.quizQuestion,
              options: [...secondQuizLesson.quizOptions],
              correctIndex: secondQuizLesson.quizCorrectIndex,
              points: 2.5,
            },
          ]
        : []),
    ];

    nodes.push({
      id: 'pan-1-1-examen',
      courseId: course.id,
      nodeType: 'panel',
      parentId: act1Id,
      order: 3,
      title: 'Examen de comprensión · Actividad 1',
      description: 'Evaluación cronometrada con calificación individual por cada pregunta.',
      panelType: 'examen',
      content:
        'Lee con atención cada pregunta antes de iniciar tu intento. Recuerda que el examen cuenta con límite de tiempo e intentos.',
      resourceUrl: '',
      dueDate: '',
      quizQuestion: firstLesson.quizQuestion,
      quizOptions: [...firstLesson.quizOptions],
      quizCorrectIndex: firstLesson.quizCorrectIndex,
      examConfigJson: serializeExamConfig({
        isActive: false,
        maxAttempts: 2,
        durationMinutes: 15,
        questions: defaultQuestions,
      }),
      createdAt: now,
      updatedAt: now,
    });
  }

  // Activity 2 in Phase 1 (from second lesson if available)
  const act2Id = 'act-1-2';
  const secondLesson = sortedLessons[1];
  nodes.push({
    id: act2Id,
    courseId: course.id,
    nodeType: 'activity',
    parentId: phase1Id,
    order: 2,
    title: secondLesson ? `Actividad 2 · ${secondLesson.title}` : 'Actividad 2 · Práctica guiada',
    description: secondLesson?.moduleTitle || 'Aplicación de conceptos con entrega y foro de dudas.',
    panelType: '',
    content: '',
    resourceUrl: '',
    dueDate: '',
    quizQuestion: '',
    quizOptions: [],
    quizCorrectIndex: -1,
    createdAt: now,
    updatedAt: now,
  });

  nodes.push(
    {
      id: 'pan-1-2-lectura',
      courseId: course.id,
      nodeType: 'panel',
      parentId: act2Id,
      order: 1,
      title: secondLesson ? `Lectura: ${secondLesson.title}` : 'Lectura complementaria',
      description: 'Profundización práctica de los contenidos de la fase.',
      panelType: 'lectura',
      content:
        secondLesson?.content ||
        'Aplica los conceptos estudiados en casos reales del entorno productivo y comunitario.',
      resourceUrl: secondLesson?.videoUrl || '',
      dueDate: '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'pan-1-2-entrega',
      courseId: course.id,
      nodeType: 'panel',
      parentId: act2Id,
      order: 2,
      title: 'Entrega de actividad 2',
      description: 'Sube el enlace o redacta tu evidencia de desarrollo práctico.',
      panelType: 'entrega',
      content:
        'Describe brevemente el resultado de tu ejercicio práctico o comparte el enlace al documento trabajado.',
      resourceUrl: '',
      dueDate: course.endDate || '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'pan-1-2-foro',
      courseId: course.id,
      nodeType: 'panel',
      parentId: act2Id,
      order: 3,
      title: 'Foro de discusión · Fase 1',
      description: 'Comparte tus aprendizajes, inquietudes y comenta aportes del grupo.',
      panelType: 'foro',
      content:
        '¿Cuál fue el aprendizaje más útil de esta fase y cómo lo aplicarías en tu contexto laboral o personal?',
      resourceUrl: '',
      dueDate: '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    }
  );

  // Activity 1 in Phase 2
  const act3Id = 'act-2-1';
  const thirdLesson = sortedLessons[2];
  nodes.push({
    id: act3Id,
    courseId: course.id,
    nodeType: 'activity',
    parentId: phase2Id,
    order: 1,
    title: thirdLesson ? `Actividad 1 · ${thirdLesson.title}` : 'Actividad 1 · Proyecto y cierre',
    description: thirdLesson?.moduleTitle || 'Biblioteca de apoyo y entrega final del curso.',
    panelType: '',
    content: '',
    resourceUrl: '',
    dueDate: '',
    quizQuestion: '',
    quizOptions: [],
    quizCorrectIndex: -1,
    createdAt: now,
    updatedAt: now,
  });

  nodes.push(
    {
      id: 'pan-2-1-biblioteca',
      courseId: course.id,
      nodeType: 'panel',
      parentId: act3Id,
      order: 1,
      title: 'Biblioteca y recursos de consulta',
      description: 'Lecturas recomendadas y referencias oficiales del curso.',
      panelType: 'biblioteca',
      content:
        thirdLesson?.content ||
        'Consulta el material complementario institucional, plantillas de trabajo y referencias recomendadas por el docente.',
      resourceUrl: thirdLesson?.videoUrl || '',
      dueDate: '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'pan-2-1-entrega-final',
      courseId: course.id,
      nodeType: 'panel',
      parentId: act3Id,
      order: 2,
      title: 'Entrega final del curso',
      description: 'Presentación de la evidencia final integradora para evaluación docente.',
      panelType: 'entrega_final',
      content:
        'Consolida los productos desarrollados durante el curso y adjunta el enlace o resumen ejecutivo para calificación final.',
      resourceUrl: '',
      dueDate: course.endDate || '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    }
  );

  return nodes;
}
