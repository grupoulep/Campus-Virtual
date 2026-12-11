export type CourseCategory =
  | 'Tecnología'
  | 'Gestión'
  | 'Emprendimiento'
  | 'Servicio y Liderazgo';

export type CourseLevel = 'Básico' | 'Intermedio' | 'Avanzado';

export type CampusRole = 'student' | 'teacher' | 'admin';

export type AccountStatus = 'pending' | 'approved' | 'rejected';

export type TeacherSectionId =
  | 'teacher-dashboard'
  | 'teacher-grading'
  | 'teacher-assignments'
  | 'teacher-students'
  | 'teacher-teachers'
  | 'teacher-templates'
  | 'teacher-active-courses'
  | 'teacher-audit'
  | 'teacher-sql-status';

export const ASSIGNABLE_TEACHER_PANELS: {
  id: Exclude<TeacherSectionId, 'teacher-teachers'>;
  label: string;
  description: string;
}[] = [
  {
    id: 'teacher-dashboard',
    label: 'Panel docente',
    description: 'Resumen general e indicadores del campus',
  },
  {
    id: 'teacher-grading',
    label: 'Calificar',
    description: 'Revisar secciones vistas, enlaces de trabajos, exámenes y notas',
  },
  {
    id: 'teacher-assignments',
    label: 'Asignación de curso',
    description: 'Matricular o retirar estudiantes en los cursos asignados',
  },
  {
    id: 'teacher-students',
    label: 'Estudiantes',
    description: 'Consultar perfiles de estudiantes y notas internas docentes',
  },
  {
    id: 'teacher-templates',
    label: 'Plantillas',
    description: 'Crear, editar y publicar plantillas de cursos',
  },
  {
    id: 'teacher-active-courses',
    label: 'Cursos activos',
    description: 'Administrar fases, actividades y contenido de cursos asignados',
  },
  {
    id: 'teacher-audit',
    label: 'Auditoría',
    description: 'Consultar el registro de acciones realizadas en el campus',
  },
  {
    id: 'teacher-sql-status',
    label: 'Estado SQL',
    description: 'Monitorear estado y capacidad de la base de datos SQL',
  },
];

export const DEFAULT_NEW_TEACHER_PANELS: TeacherSectionId[] = [
  'teacher-dashboard',
  'teacher-grading',
  'teacher-active-courses',
];

export type CampusSection =
  | 'dashboard'
  | 'catalog'
  | 'my-courses'
  | 'course-detail'
  | 'profile'
  | 'admin-approvals'
  | 'admin'
  | TeacherSectionId;

export type AuditTargetType =
  | 'course'
  | 'template'
  | 'lesson'
  | 'student'
  | 'enrollment'
  | 'note';

export const COURSE_CATEGORIES: CourseCategory[] = [
  'Tecnología',
  'Gestión',
  'Emprendimiento',
  'Servicio y Liderazgo',
];

export const COURSE_LEVELS: CourseLevel[] = ['Básico', 'Intermedio', 'Avanzado'];

export const CAMPUS_COVER_OPTIONS: { label: string; path: string }[] = [
  { label: 'Herramientas Digitales', path: '/assets/media/curso-herramientas-digitales.jpg' },
  { label: 'Gestión Administrativa', path: '/assets/media/curso-gestion-admin.jpg' },
  { label: 'Emprendimiento e Innovación', path: '/assets/media/curso-emprendimiento.jpg' },
  { label: 'Servicio al Cliente y Liderazgo', path: '/assets/media/curso-servicio-cliente.jpg' },
  { label: 'Campus Virtual Institucional', path: '/assets/media/campus-virtual.jpg' },
];

export const BLUEPRINT_LIMITS = {
  cedulaMin: 5,
  cedulaMax: 15,
  passwordMin: 6,
  registrationPasswordMin: 8,
  passwordMax: 128,
  namePartMax: 60,
  displayNameMax: 160,
  phoneMin: 7,
  phoneMax: 20,
  contactEmailMax: 160,
  emailMax: 160,
  photoUrlMax: 500,
  programMax: 120,
  bioMax: 400,
  courseTitleMin: 1,
  courseTitleMax: 140,
  courseSlugMax: 100,
  durationMax: 40,
  instructorMax: 120,
  priceLabelMax: 40,
  summaryMin: 0,
  summaryMax: 320,
  descriptionMin: 0,
  descriptionMax: 150000,
  coverImageMax: 300,
  lessonTitleMax: 160,
  moduleTitleMax: 120,
  lessonContentMax: 150000,
  videoUrlMax: 400,
  quizQuestionMax: 300,
  quizOptionMax: 200,
  maxQuizOptions: 4,
  maxCompletedLessons: 50,
  paymentRefMax: 80,
  noteContentMax: 1500,
  auditActionMax: 80,
  auditDetailsMax: 1000,
  ipAddressMax: 80,
  deviceInfoMax: 260,
} as const;

export interface CampusUserProfile {
  uid: string;
  cedula: string;
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
  displayName: string;
  phone: string;
  birthDate: string;
  issueDate: string;
  contactEmail: string;
  email: string;
  photoURL: string;
  role: CampusRole;
  accountStatus: AccountStatus;
  program: string;
  bio: string;
  assignedCourseIds?: string[];
  allowedPanels?: TeacherSectionId[];
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CampusCourse {
  id: string;
  code?: string;
  title: string;
  slug: string;
  category: CourseCategory;
  level: CourseLevel;
  duration: string;
  instructorName: string;
  priceLabel: string;
  summary: string;
  description: string;
  coverImage: string;
  lessonCount: number;
  isPublished: boolean;
  startDate?: string;
  endDate?: string;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

const KNOWN_COURSE_CODES: Record<string, string> = {
  'herramientas-digitales-productividad': 'ULEP-HD01',
  'gestion-administrativa-financiera': 'ULEP-GA02',
  'emprendimiento-modelos-negocio': 'ULEP-EM03',
  'servicio-cliente-liderazgo': 'ULEP-SC04',
};

export function getCourseCode(course: Pick<CampusCourse, 'id' | 'slug' | 'title' | 'code'>): string {
  if (course.code && course.code.trim()) return course.code.trim().toUpperCase();
  if (KNOWN_COURSE_CODES[course.id]) return KNOWN_COURSE_CODES[course.id];
  if (KNOWN_COURSE_CODES[course.slug]) return KNOWN_COURSE_CODES[course.slug];
  const letters = course.title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  const suffix = course.id.replace(/[^a-zA-Z0-9]/g, '').slice(-3).toUpperCase() || '001';
  return `ULEP-${letters || 'CUR'}-${suffix}`;
}

export interface CampusLesson {
  id: string;
  courseId: string;
  order: number;
  title: string;
  moduleTitle: string;
  durationMinutes: number;
  content: string;
  videoUrl: string;
  quizQuestion: string;
  quizOptions: string[];
  quizCorrectIndex: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CampusEnrollment {
  id: string;
  userId: string;
  userCedula: string;
  userName: string;
  userEmail: string;
  courseId: string;
  courseTitle: string;
  paymentReference: string;
  status: 'active' | 'completed';
  completedLessonIds: string[];
  lessonGrades?: Record<string, number>;
  progressPercent: number;
  enrolledAt: Date | null;
  updatedAt: Date | null;
}

export interface TeacherStudentNote {
  id: string;
  studentId: string;
  studentCedula: string;
  studentName: string;
  authorUid: string;
  authorName: string;
  authorCedula: string;
  content: string;
  createdAt: Date | null;
}

export interface TeacherAuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorCedula: string;
  actorRole: 'teacher' | 'admin';
  action: string;
  targetType: AuditTargetType;
  targetName: string;
  details: string;
  ipAddress: string;
  deviceInfo: string;
  createdAt: Date | null;
}

export type CourseNodeType = 'phase' | 'activity' | 'panel';

export type CoursePanelType =
  | 'lectura'
  | 'guia'
  | 'examen'
  | 'entrega'
  | 'entrega_final'
  | 'biblioteca'
  | 'foro'
  | 'video';

export const COURSE_PANEL_OPTIONS: {
  type: CoursePanelType;
  label: string;
  description: string;
}[] = [
  { type: 'lectura', label: 'Lectura', description: 'Texto explicativo o material de estudio' },
  { type: 'guia', label: 'Guía', description: 'Instrucciones paso a paso o enlace de guía' },
  { type: 'examen', label: 'Examen', description: 'Pregunta evaluativa de selección múltiple' },
  { type: 'entrega', label: 'Entrega', description: 'Espacio para que el estudiante envíe su trabajo' },
  { type: 'entrega_final', label: 'Proyecto', description: 'Proyecto o entrega definitiva de la fase' },
  { type: 'biblioteca', label: 'Biblioteca', description: 'Referencias, libros y enlaces de consulta' },
  { type: 'foro', label: 'Foro', description: 'Espacio de debate y aportes entre estudiantes y docente' },
  { type: 'video', label: 'Video', description: 'Enlace a video explicativo o recurso externo' },
];

export interface ExamQuestionItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  points: number;
}

export interface ExamConfig {
  isActive: boolean;
  maxAttempts: number;
  durationMinutes: number;
  questions: ExamQuestionItem[];
}

export interface ExamAttemptQuestionGrade {
  questionId: string;
  questionText: string;
  selectedOptionIndex: number;
  selectedOptionText: string;
  correctOptionIndex: number;
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
}

export interface ExamAttemptRecord {
  attemptNumber: number;
  maxAttempts: number;
  durationMinutes?: number;
  timeUsedSeconds?: number;
  timedOut?: boolean;
  earnedPoints: number;
  maxPoints: number;
  questionGrades: ExamAttemptQuestionGrade[];
  submittedAtIso: string;
}

export interface CourseStructureNode {
  id: string;
  courseId: string;
  nodeType: CourseNodeType;
  parentId: string;
  order: number;
  title: string;
  description: string;
  panelType: CoursePanelType | '';
  content: string;
  resourceUrl: string;
  dueDate: string;
  quizQuestion: string;
  quizOptions: string[];
  quizCorrectIndex: number;
  examConfigJson?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CoursePanelEntry {
  id: string;
  courseId: string;
  panelId: string;
  entryType: 'forum_post' | 'submission';
  authorUid: string;
  authorName: string;
  authorCedula: string;
  authorRole: CampusRole;
  content: string;
  attachmentUrl: string;
  gradeScore?: number;
  gradeFeedback?: string;
  gradedByName?: string;
  gradedAtIso?: string;
  createdAt: Date | null;
}

const EXAM_ATTEMPT_PREFIX = 'EXAM_ATTEMPT_V1:';

export function roundExamPoints(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function createEmptyExamQuestion(index = 1, defaultPoints = 2.5): ExamQuestionItem {
  return {
    id: `q-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 5)}`,
    question: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    points: defaultPoints,
  };
}

export function serializeExamConfig(config: ExamConfig): string {
  const safeQuestions: ExamQuestionItem[] = config.questions
    .map((q, idx) => {
      const cleanedOpts = (Array.isArray(q.options) ? q.options : [])
        .map((o) => String(o ?? '').trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
        .filter(Boolean)
        .slice(0, 4);
      const safePoints = Math.max(0.1, Math.min(100, roundExamPoints(q.points || 1)));
      return {
        id: String(q.id || `q-${idx + 1}`).slice(0, 60),
        question: String(q.question ?? '').trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax),
        options: cleanedOpts,
        correctIndex:
          cleanedOpts.length > 0
            ? Math.max(0, Math.min(cleanedOpts.length - 1, Number(q.correctIndex) || 0))
            : 0,
        points: safePoints,
      };
    })
    .filter((q) => q.question.length > 0 && q.options.length >= 2)
    .slice(0, 25);

  const normalized: ExamConfig = {
    isActive: Boolean(config.isActive),
    maxAttempts: Math.max(1, Math.min(20, Math.round(Number(config.maxAttempts) || 1))),
    durationMinutes: Math.max(1, Math.min(240, Math.round(Number(config.durationMinutes) || 20))),
    questions: safeQuestions,
  };

  return JSON.stringify(normalized);
}

export function parseExamConfig(
  node: Pick<
    CourseStructureNode,
    'examConfigJson' | 'quizQuestion' | 'quizOptions' | 'quizCorrectIndex'
  >
): ExamConfig {
  if (node.examConfigJson && node.examConfigJson.trim().startsWith('{')) {
    try {
      const raw = JSON.parse(node.examConfigJson) as Partial<ExamConfig>;
      const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
      const questions: ExamQuestionItem[] = rawQuestions
        .map((q, idx) => {
          const opts = Array.isArray(q?.options)
            ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean).slice(0, 4)
            : [];
          return {
            id: String(q?.id || `q-${idx + 1}`),
            question: String(q?.question ?? '').trim(),
            options: opts,
            correctIndex:
              opts.length > 0
                ? Math.max(0, Math.min(opts.length - 1, Number(q?.correctIndex) || 0))
                : 0,
            points: Math.max(0.1, Math.min(100, roundExamPoints(Number(q?.points) || 1))),
          };
        })
        .filter((q) => q.question.length > 0 && q.options.length >= 2);

      return {
        isActive: Boolean(raw.isActive),
        maxAttempts: Math.max(1, Math.min(20, Math.round(Number(raw.maxAttempts) || 1))),
        durationMinutes: Math.max(1, Math.min(240, Math.round(Number(raw.durationMinutes) || 20))),
        questions,
      };
    } catch {
      // Fallback below
    }
  }

  const fallbackOptions = (node.quizOptions ?? []).map((o) => o.trim()).filter(Boolean);
  const fallbackQuestions: ExamQuestionItem[] =
    node.quizQuestion && fallbackOptions.length >= 2
      ? [
          {
            id: 'q-1',
            question: node.quizQuestion.trim(),
            options: fallbackOptions,
            correctIndex: Math.max(
              0,
              Math.min(fallbackOptions.length - 1, node.quizCorrectIndex >= 0 ? node.quizCorrectIndex : 0)
            ),
            points: 5.0,
          },
        ]
      : [];

  return {
    isActive: false,
    maxAttempts: 2,
    durationMinutes: 20,
    questions: fallbackQuestions,
  };
}

export function serializeExamAttemptContent(record: ExamAttemptRecord): string {
  return `${EXAM_ATTEMPT_PREFIX}${JSON.stringify(record)}`;
}

export function parseExamAttemptContent(content: string): ExamAttemptRecord | null {
  if (!content || !content.startsWith(EXAM_ATTEMPT_PREFIX)) return null;
  try {
    const raw = JSON.parse(content.slice(EXAM_ATTEMPT_PREFIX.length)) as ExamAttemptRecord;
    if (
      typeof raw.attemptNumber === 'number' &&
      typeof raw.earnedPoints === 'number' &&
      typeof raw.maxPoints === 'number' &&
      Array.isArray(raw.questionGrades)
    ) {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}


