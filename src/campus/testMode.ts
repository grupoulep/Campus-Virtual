/**
 * TEMPORARY TEST MODE (Quick Access for Test Student & Test Teacher)
 * Isolated module so it can be cleanly removed once testing is complete.
 * Never relaxes Firestore security rules or writes test sessions to Firestore.
 */
import { buildDefaultCourseStructure } from './defaultStructure';
import { cedulaToCampusEmail, composeFullName } from './firebase';
import type {
  CourseFormPayload,
  LessonFormPayload,
  StaffStudentEditPayload,
  StructureNodePayload,
} from './firestoreCampus';
import { STARTER_COURSES } from './starterCourses';
import { DEMO_STUDENTS } from './starterStudents';
import {
  BLUEPRINT_LIMITS,
  type AuditTargetType,
  type CampusCourse,
  type CampusEnrollment,
  type CampusLesson,
  type CampusUserProfile,
  type CoursePanelEntry,
  type CourseStructureNode,
  type TeacherAuditLog,
  type TeacherStudentNote,
} from './types';

export type TestModeRole = 'student' | 'teacher';

const TEST_ROLE_KEY = 'ulep_campus_test_role_v1';
const TEST_STORE_KEY = 'ulep_campus_test_store_v3';

export interface TestModeStore {
  studentProfile: CampusUserProfile;
  teacherProfile: CampusUserProfile;
  courses: CampusCourse[];
  lessonsByCourseId: Record<string, CampusLesson[]>;
  structureByCourseId: Record<string, CourseStructureNode[]>;
  panelEntriesByCourseId: Record<string, CoursePanelEntry[]>;
  enrollments: CampusEnrollment[];
  users: CampusUserProfile[];
  teacherNotes: TeacherStudentNote[];
  auditLogs: TeacherAuditLog[];
}

function buildInitialTestStore(): TestModeStore {
  const now = new Date();

  const studentProfile: CampusUserProfile = {
    uid: 'test-student-01',
    cedula: '1061732098',
    firstName: 'Andrés',
    secondName: 'Felipe',
    firstLastName: 'Rojas',
    secondLastName: 'Vidal',
    displayName: 'Andrés Felipe Rojas Vidal',
    phone: '3158932041',
    birthDate: '1999-08-30',
    issueDate: '2017-09-18',
    contactEmail: 'andres.rojas@ejemplo.edu.co',
    email: cedulaToCampusEmail('1061732098'),
    photoURL: '',
    role: 'student',
    accountStatus: 'approved',
    program: 'Herramientas Digitales',
    bio: 'Estudiante de prueba del Campus Virtual Fundación ULEP.',
    createdAt: now,
    updatedAt: now,
  };

  const teacherProfile: CampusUserProfile = {
    uid: 'test-teacher-01',
    cedula: '76321890',
    firstName: 'Carlos',
    secondName: 'Andrés',
    firstLastName: 'Mendoza',
    secondLastName: 'Ríos',
    displayName: 'Ing. Carlos Andrés Mendoza Ríos',
    phone: '3147892341',
    birthDate: '1985-07-12',
    issueDate: '2003-08-19',
    contactEmail: 'carlos.mendoza@fundacionulep.fun',
    email: cedulaToCampusEmail('76321890'),
    photoURL: '',
    role: 'teacher',
    accountStatus: 'approved',
    program: 'Docencia y Tutoría Virtual',
    bio: 'Docente de prueba del Campus Virtual Fundación ULEP.',
    createdAt: now,
    updatedAt: now,
  };

  const defaultDates: Record<string, { startDate: string; endDate: string }> = {
    'herramientas-digitales-productividad': { startDate: '2026-02-01', endDate: '2026-05-30' },
    'gestion-administrativa-financiera': { startDate: '2026-03-01', endDate: '2026-06-20' },
    'emprendimiento-modelos-negocio': { startDate: '2026-03-15', endDate: '2026-07-10' },
    'servicio-cliente-liderazgo': { startDate: '2026-04-01', endDate: '2026-07-25' },
  };

  const activeCourses: CampusCourse[] = STARTER_COURSES.map((seed) => ({
    id: seed.id,
    title: seed.title,
    slug: seed.slug,
    category: seed.category,
    level: seed.level,
    duration: seed.duration,
    instructorName: seed.instructorName,
    priceLabel: seed.priceLabel,
    summary: seed.summary,
    description: seed.description,
    coverImage: seed.coverImage,
    lessonCount: seed.lessons.length,
    isPublished: true,
    startDate: defaultDates[seed.id]?.startDate ?? '2026-02-01',
    endDate: defaultDates[seed.id]?.endDate ?? '2026-06-30',
    createdBy: teacherProfile.uid,
    createdAt: now,
    updatedAt: now,
  }));

  const templateCourse: CampusCourse = {
    id: 'plantilla-ofimatica-inicial',
    title: 'Plantilla Base · Competencias Digitales y Ofimática',
    slug: 'plantilla-ofimatica-inicial',
    category: 'Tecnología',
    level: 'Básico',
    duration: '20 horas',
    instructorName: teacherProfile.displayName,
    priceLabel: 'Beca ULEP',
    summary:
      'Plantilla reutilizable lista para personalizar fechas, módulos y publicar en nuevas cohortes.',
    description:
      'Estructura base diseñada para abrir rápidamente cohortes de competencias digitales, documentos colaborativos y buenas prácticas de seguridad.',
    coverImage: '/assets/media/campus-virtual.jpg',
    lessonCount: 2,
    isPublished: false,
    startDate: '',
    endDate: '',
    createdBy: teacherProfile.uid,
    createdAt: now,
    updatedAt: now,
  };

  const courses: CampusCourse[] = [...activeCourses, templateCourse];

  const lessonsByCourseId: Record<string, CampusLesson[]> = {};
  for (const seed of STARTER_COURSES) {
    lessonsByCourseId[seed.id] = seed.lessons.map((l) => ({
      id: l.id,
      courseId: seed.id,
      order: l.order,
      title: l.title,
      moduleTitle: l.moduleTitle,
      durationMinutes: l.durationMinutes,
      content: l.content,
      videoUrl: l.videoUrl,
      quizQuestion: l.quizQuestion,
      quizOptions: [...l.quizOptions],
      quizCorrectIndex: l.quizCorrectIndex,
      createdAt: now,
      updatedAt: now,
    }));
  }

  lessonsByCourseId[templateCourse.id] = [
    {
      id: 'lec-01',
      courseId: templateCourse.id,
      order: 1,
      moduleTitle: 'Módulo 1 · Inducción',
      title: 'Bienvenida y manejo del entorno virtual',
      durationMinutes: 25,
      content:
        'Guía base de inducción para estudiantes de nueva cohorte. Explica la navegación del aula, entregas y criterios de evaluación.',
      videoUrl: '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'lec-02',
      courseId: templateCourse.id,
      order: 2,
      moduleTitle: 'Módulo 2 · Productividad',
      title: 'Documentos estructurados y gestión en la nube',
      durationMinutes: 35,
      content:
        'Plantilla de contenido teórico-práctico sobre gestión documental, carpetas compartidas y respaldo de información.',
      videoUrl: '',
      quizQuestion: '',
      quizOptions: [],
      quizCorrectIndex: -1,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const demoUsers: CampusUserProfile[] = DEMO_STUDENTS.map((s) => ({
    uid: s.uid,
    cedula: s.cedula,
    firstName: s.firstName,
    secondName: s.secondName,
    firstLastName: s.firstLastName,
    secondLastName: s.secondLastName,
    displayName: composeFullName({
      firstName: s.firstName,
      secondName: s.secondName,
      firstLastName: s.firstLastName,
      secondLastName: s.secondLastName,
    }),
    phone: s.phone,
    birthDate: s.birthDate,
    issueDate: s.issueDate,
    contactEmail: s.contactEmail,
    email: cedulaToCampusEmail(s.cedula),
    photoURL: '',
    role: 'student',
    accountStatus: s.accountStatus,
    program: s.program,
    bio: '',
    createdAt: now,
    updatedAt: now,
  }));

  const enrollments: CampusEnrollment[] = [
    {
      id: `${studentProfile.uid}_${courses[0].id}`,
      userId: studentProfile.uid,
      userCedula: studentProfile.cedula,
      userName: studentProfile.displayName,
      userEmail: studentProfile.email,
      courseId: courses[0].id,
      courseTitle: courses[0].title,
      paymentReference: 'BECA-ULEP-2026',
      status: 'active',
      completedLessonIds: ['lec-01'],
      lessonGrades: {
        'lec-01': 4.6,
      },
      progressPercent: 33,
      enrolledAt: now,
      updatedAt: now,
    },
    {
      id: `demo-student-05_${courses[1].id}`,
      userId: 'demo-student-05',
      userCedula: '1061765421',
      userName: 'Laura Sofía Cerón Narváez',
      userEmail: cedulaToCampusEmail('1061765421'),
      courseId: courses[1].id,
      courseTitle: courses[1].title,
      paymentReference: 'ULEP-PRUEBA-02',
      status: 'active',
      completedLessonIds: ['lec-01', 'lec-02'],
      lessonGrades: {
        'lec-01': 4.5,
        'lec-02': 4.8,
      },
      progressPercent: 67,
      enrolledAt: now,
      updatedAt: now,
    },
  ];

  const teacherNotes: TeacherStudentNote[] = [
    {
      id: 'note-demo-01',
      studentId: studentProfile.uid,
      studentCedula: studentProfile.cedula,
      studentName: studentProfile.displayName,
      authorUid: teacherProfile.uid,
      authorName: teacherProfile.displayName,
      authorCedula: teacherProfile.cedula,
      content:
        'Estudiante participativo y puntual en la entrega de la primera actividad. Pendiente seguimiento para módulo 2.',
      createdAt: now,
    },
  ];

  const auditLogs: TeacherAuditLog[] = [
    {
      id: 'aud-demo-01',
      actorUid: teacherProfile.uid,
      actorName: teacherProfile.displayName,
      actorCedula: teacherProfile.cedula,
      actorRole: 'teacher',
      action: 'INICIO_PANEL_DOCENTE',
      targetType: 'course',
      targetName: 'Campus Virtual Fundación ULEP',
      details: 'Sesión inicial del panel docente con 4 cursos activos y 1 plantilla cargada.',
      ipAddress: '127.0.0.1',
      deviceInfo: 'Ordenador · Sesión de prueba',
      createdAt: now,
    },
  ];

  const structureByCourseId: Record<string, CourseStructureNode[]> = {};
  const panelEntriesByCourseId: Record<string, CoursePanelEntry[]> = {};
  for (const course of courses) {
    structureByCourseId[course.id] = buildDefaultCourseStructure(
      course,
      lessonsByCourseId[course.id] ?? []
    );
    panelEntriesByCourseId[course.id] = [];
  }

  // Add one sample forum message in the first course
  panelEntriesByCourseId[courses[0].id] = [
    {
      id: 'ent-demo-01',
      courseId: courses[0].id,
      panelId: 'pan-1-2-foro',
      entryType: 'forum_post',
      authorUid: teacherProfile.uid,
      authorName: teacherProfile.displayName,
      authorCedula: teacherProfile.cedula,
      authorRole: 'teacher',
      content:
        '¡Bienvenidos al foro de la Fase 1! Aquí pueden compartir sus reflexiones y resolver inquietudes sobre las actividades.',
      attachmentUrl: '',
      createdAt: now,
    },
  ];

  return {
    studentProfile,
    teacherProfile,
    courses,
    lessonsByCourseId,
    structureByCourseId,
    panelEntriesByCourseId,
    enrollments,
    users: [teacherProfile, studentProfile, ...demoUsers.filter((u) => u.cedula !== studentProfile.cedula)],
    teacherNotes,
    auditLogs,
  };
}

function hydrateDates<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj), (key, value) => {
    if ((key === 'createdAt' || key === 'updatedAt' || key === 'enrolledAt') && typeof value === 'string') {
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    return value;
  }) as T;
}

export function getSavedTestModeRole(): TestModeRole | null {
  try {
    const raw = window.sessionStorage.getItem(TEST_ROLE_KEY);
    if (raw === 'student' || raw === 'teacher') return raw;
  } catch {
    // ignore storage failures
  }
  return null;
}

export function setSavedTestModeRole(role: TestModeRole | null): void {
  try {
    if (role) {
      window.sessionStorage.setItem(TEST_ROLE_KEY, role);
    } else {
      window.sessionStorage.removeItem(TEST_ROLE_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

export function loadTestModeStore(): TestModeStore {
  try {
    const raw = window.sessionStorage.getItem(TEST_STORE_KEY);
    if (raw) {
      const parsed = hydrateDates(JSON.parse(raw) as TestModeStore);
      if (
        parsed &&
        Array.isArray(parsed.courses) &&
        Array.isArray(parsed.teacherNotes) &&
        Array.isArray(parsed.auditLogs) &&
        parsed.structureByCourseId &&
        parsed.panelEntriesByCourseId &&
        parsed.studentProfile &&
        parsed.teacherProfile
      ) {
        return parsed;
      }
    }
  } catch {
    // fallback to fresh seed
  }
  const initial = buildInitialTestStore();
  saveTestModeStore(initial);
  return initial;
}

export function saveTestModeStore(store: TestModeStore): void {
  try {
    window.sessionStorage.setItem(TEST_STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function getTestProfile(role: TestModeRole): CampusUserProfile {
  const store = loadTestModeStore();
  return role === 'teacher' ? store.teacherProfile : store.studentProfile;
}

export function updateTestPhone(role: TestModeRole, phone: string): CampusUserProfile {
  const store = loadTestModeStore();
  const target = role === 'teacher' ? store.teacherProfile : store.studentProfile;
  const updated: CampusUserProfile = {
    ...target,
    phone: phone.trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
    updatedAt: new Date(),
  };
  if (role === 'teacher') {
    store.teacherProfile = updated;
  } else {
    store.studentProfile = updated;
  }
  store.users = store.users.map((u) => (u.uid === updated.uid ? updated : u));
  saveTestModeStore(store);
  return updated;
}

export function updateTestStudentProfile(
  studentId: string,
  payload: StaffStudentEditPayload
): CampusUserProfile | null {
  const store = loadTestModeStore();
  const target = store.users.find((u) => u.uid === studentId);
  if (!target) return null;

  const firstName = payload.firstName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const secondName = payload.secondName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const firstLastName = payload.firstLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const secondLastName = payload.secondLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const displayName =
    composeFullName({ firstName, secondName, firstLastName, secondLastName }) || target.displayName;

  const updated: CampusUserProfile = {
    ...target,
    firstName,
    secondName,
    firstLastName,
    secondLastName,
    displayName,
    phone: payload.phone.trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
    birthDate: payload.birthDate,
    issueDate: payload.issueDate,
    contactEmail: payload.contactEmail.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.contactEmailMax),
    program: payload.program.trim().slice(0, BLUEPRINT_LIMITS.programMax),
    bio: payload.bio.trim().slice(0, BLUEPRINT_LIMITS.bioMax),
    accountStatus: payload.accountStatus,
    updatedAt: new Date(),
  };

  store.users = store.users.map((u) => (u.uid === studentId ? updated : u));
  if (store.studentProfile.uid === studentId) {
    store.studentProfile = updated;
  }
  saveTestModeStore(store);
  return updated;
}

export function listTestCourses(includeDrafts: boolean): CampusCourse[] {
  const store = loadTestModeStore();
  return includeDrafts ? store.courses : store.courses.filter((c) => c.isPublished);
}

export function listTestCourseLessons(courseId: string): CampusLesson[] {
  const store = loadTestModeStore();
  return [...(store.lessonsByCourseId[courseId] ?? [])].sort((a, b) => a.order - b.order);
}

export function listTestUserEnrollments(uid: string): CampusEnrollment[] {
  const store = loadTestModeStore();
  return store.enrollments.filter((e) => e.userId === uid);
}

export function listTestAllEnrollments(): CampusEnrollment[] {
  return loadTestModeStore().enrollments;
}

export function listTestUsers(): CampusUserProfile[] {
  return loadTestModeStore().users;
}

export function assignTestStudentToCourse(params: {
  student: CampusUserProfile;
  course: CampusCourse;
  paymentReference: string;
}): CampusEnrollment {
  const store = loadTestModeStore();
  const now = new Date();
  const id = `${params.student.uid}_${params.course.id}`;
  const created: CampusEnrollment = {
    id,
    userId: params.student.uid,
    userCedula: params.student.cedula,
    userName: params.student.displayName,
    userEmail: params.student.email || cedulaToCampusEmail(params.student.cedula),
    courseId: params.course.id,
    courseTitle: params.course.title,
    paymentReference:
      params.paymentReference.trim().slice(0, BLUEPRINT_LIMITS.paymentRefMax) ||
      `DOCENTE-${Date.now().toString(36).toUpperCase()}`,
    status: 'active',
    completedLessonIds: [],
    lessonGrades: {},
    progressPercent: 0,
    enrolledAt: now,
    updatedAt: now,
  };
  store.enrollments = [created, ...store.enrollments.filter((e) => e.id !== id)];
  saveTestModeStore(store);
  return created;
}

export function markTestLessonCompleted(params: {
  enrollment: CampusEnrollment;
  lessonId: string;
  totalLessons: number;
}): CampusEnrollment {
  const store = loadTestModeStore();
  const nextSet = new Set(params.enrollment.completedLessonIds);
  nextSet.add(params.lessonId);
  const completedLessonIds = Array.from(nextSet).slice(0, BLUEPRINT_LIMITS.maxCompletedLessons);
  const safeTotal = Math.max(1, params.totalLessons);
  const progressPercent = Math.min(100, Math.round((completedLessonIds.length / safeTotal) * 100));
  const status: 'active' | 'completed' = progressPercent >= 100 ? 'completed' : 'active';
  const nextGrades: Record<string, number> = {
    ...(params.enrollment.lessonGrades ?? {}),
  };
  if (typeof nextGrades[params.lessonId] !== 'number') {
    nextGrades[params.lessonId] = 4.8;
  }
  const updated: CampusEnrollment = {
    ...params.enrollment,
    completedLessonIds,
    lessonGrades: nextGrades,
    progressPercent,
    status,
    updatedAt: new Date(),
  };
  store.enrollments = store.enrollments.map((e) => (e.id === updated.id ? updated : e));
  saveTestModeStore(store);
  return updated;
}

export function syncTestEnrollmentReadBlocks(params: {
  enrollment: CampusEnrollment;
  completedIds: string[];
  progressPercent: number;
}): CampusEnrollment {
  const store = loadTestModeStore();
  const cleanedIds = Array.from(new Set(params.completedIds))
    .map((id) => String(id).trim().slice(0, 128))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.maxCompletedLessons);
  const safePercent = Math.max(0, Math.min(100, Math.round(params.progressPercent)));
  const updated: CampusEnrollment = {
    ...params.enrollment,
    completedLessonIds: cleanedIds,
    progressPercent: safePercent,
    status: safePercent >= 100 ? 'completed' : 'active',
    updatedAt: new Date(),
  };
  store.enrollments = store.enrollments.map((e) => (e.id === updated.id ? updated : e));
  saveTestModeStore(store);
  return updated;
}

export function createTestCourse(
  ownerUid: string,
  payload: CourseFormPayload,
  initialLesson?: LessonFormPayload
): string {
  const store = loadTestModeStore();
  const now = new Date();
  const slug =
    payload.title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || `curso-${Date.now().toString(36)}`;
  const courseId = `${slug}-${Date.now().toString(36)}`;

  const createdCourse: CampusCourse = {
    id: courseId,
    title: payload.title.trim().slice(0, BLUEPRINT_LIMITS.courseTitleMax),
    slug,
    category: payload.category,
    level: payload.level,
    duration: payload.duration.trim().slice(0, BLUEPRINT_LIMITS.durationMax),
    instructorName: payload.instructorName.trim().slice(0, BLUEPRINT_LIMITS.instructorMax),
    priceLabel: payload.priceLabel.trim().slice(0, BLUEPRINT_LIMITS.priceLabelMax),
    summary: payload.summary.trim().slice(0, BLUEPRINT_LIMITS.summaryMax),
    description: payload.description.trim().slice(0, BLUEPRINT_LIMITS.descriptionMax),
    coverImage: payload.coverImage,
    lessonCount: initialLesson ? 1 : 0,
    isPublished: payload.isPublished,
    startDate: payload.startDate?.trim() || '',
    endDate: payload.endDate?.trim() || '',
    createdBy: ownerUid,
    createdAt: now,
    updatedAt: now,
  };

  store.courses = [createdCourse, ...store.courses];
  store.lessonsByCourseId[courseId] = initialLesson
    ? [
        {
          id: 'lec-01',
          courseId,
          order: 1,
          title: initialLesson.title.trim(),
          moduleTitle: initialLesson.moduleTitle.trim() || 'Módulo 1 · Introducción',
          durationMinutes: Math.max(1, Math.round(initialLesson.durationMinutes || 30)),
          content: initialLesson.content.trim(),
          videoUrl: initialLesson.videoUrl.trim(),
          quizQuestion: initialLesson.quizQuestion.trim(),
          quizOptions: initialLesson.quizOptions.filter(Boolean).slice(0, 4),
          quizCorrectIndex: initialLesson.quizCorrectIndex,
          createdAt: now,
          updatedAt: now,
        },
      ]
    : [];
  saveTestModeStore(store);
  return courseId;
}

export function updateTestCourse(
  courseId: string,
  payload: CourseFormPayload,
  lessonCount: number
): void {
  const store = loadTestModeStore();
  store.courses = store.courses.map((c) =>
    c.id === courseId
      ? {
          ...c,
          title: payload.title.trim(),
          category: payload.category,
          level: payload.level,
          duration: payload.duration.trim(),
          instructorName: payload.instructorName.trim(),
          priceLabel: payload.priceLabel.trim(),
          summary: payload.summary.trim(),
          description: payload.description.trim(),
          coverImage: payload.coverImage,
          isPublished: payload.isPublished,
          startDate: payload.startDate?.trim() ?? c.startDate ?? '',
          endDate: payload.endDate?.trim() ?? c.endDate ?? '',
          lessonCount,
          updatedAt: new Date(),
        }
      : c
  );
  saveTestModeStore(store);
}

export function publishTestTemplateAsActiveCourse(params: {
  ownerUid: string;
  template: CampusCourse;
  startDate: string;
  endDate: string;
}): string {
  const store = loadTestModeStore();
  const now = new Date();
  const sourceLessons = store.lessonsByCourseId[params.template.id] ?? [];
  if (!store.structureByCourseId[params.template.id]) {
    store.structureByCourseId[params.template.id] = buildDefaultCourseStructure(
      params.template,
      sourceLessons
    );
  }
  const sourceStructure = store.structureByCourseId[params.template.id] ?? [];
  const courseId = `${params.template.slug}-${Date.now().toString(36)}`;
  const activeCourse: CampusCourse = {
    ...params.template,
    id: courseId,
    title:
      params.template.title.replace(/^Plantilla\s*(Base\s*)?[·:\-]\s*/i, '').trim() ||
      params.template.title,
    isPublished: true,
    startDate: params.startDate.trim(),
    endDate: params.endDate.trim(),
    lessonCount: sourceLessons.length,
    createdBy: params.ownerUid,
    createdAt: now,
    updatedAt: now,
  };
  store.courses = [activeCourse, ...store.courses];
  store.lessonsByCourseId[courseId] = sourceLessons.map((l) => ({
    ...l,
    courseId,
    createdAt: now,
    updatedAt: now,
  }));
  store.structureByCourseId[courseId] = sourceStructure.map((n) => ({
    ...n,
    courseId,
    quizOptions: [...n.quizOptions],
    examConfigJson: n.examConfigJson ?? '',
    createdAt: now,
    updatedAt: now,
  }));
  saveTestModeStore(store);
  return courseId;
}

export function deleteTestCourse(courseId: string): void {
  const store = loadTestModeStore();
  store.courses = store.courses.filter((c) => c.id !== courseId);
  delete store.lessonsByCourseId[courseId];
  store.enrollments = store.enrollments.filter((e) => e.courseId !== courseId);
  saveTestModeStore(store);
}

export function addTestLesson(courseId: string, payload: LessonFormPayload): void {
  const store = loadTestModeStore();
  const now = new Date();
  const current = store.lessonsByCourseId[courseId] ?? [];
  const cleanedOptions = payload.quizOptions.map((o) => o.trim()).filter(Boolean).slice(0, 4);
  const hasQuiz = Boolean(payload.quizQuestion.trim()) && cleanedOptions.length >= 2;
  const nextLesson: CampusLesson = {
    id: `lec-${Date.now().toString(36)}`,
    courseId,
    order: current.length + 1,
    title: payload.title.trim(),
    moduleTitle: payload.moduleTitle.trim() || 'Módulo general',
    durationMinutes: Math.max(1, Math.round(payload.durationMinutes || 30)),
    content: payload.content.trim(),
    videoUrl: payload.videoUrl.trim(),
    quizQuestion: hasQuiz ? payload.quizQuestion.trim() : '',
    quizOptions: hasQuiz ? cleanedOptions : [],
    quizCorrectIndex: hasQuiz
      ? Math.max(0, Math.min(cleanedOptions.length - 1, payload.quizCorrectIndex))
      : -1,
    createdAt: now,
    updatedAt: now,
  };
  const updatedLessons = [...current, nextLesson];
  store.lessonsByCourseId[courseId] = updatedLessons;
  store.courses = store.courses.map((c) =>
    c.id === courseId ? { ...c, lessonCount: updatedLessons.length, updatedAt: now } : c
  );
  saveTestModeStore(store);
}

export function updateTestLesson(
  courseId: string,
  lessonId: string,
  payload: LessonFormPayload
): void {
  const store = loadTestModeStore();
  const now = new Date();
  const cleanedOptions = payload.quizOptions.map((o) => o.trim()).filter(Boolean).slice(0, 4);
  const hasQuiz = Boolean(payload.quizQuestion.trim()) && cleanedOptions.length >= 2;
  store.lessonsByCourseId[courseId] = (store.lessonsByCourseId[courseId] ?? []).map((l) =>
    l.id === lessonId
      ? {
          ...l,
          order: Math.max(1, Math.round(payload.order || l.order)),
          moduleTitle: payload.moduleTitle.trim() || 'Módulo general',
          title: payload.title.trim(),
          durationMinutes: Math.max(1, Math.round(payload.durationMinutes || 30)),
          content: payload.content.trim(),
          videoUrl: payload.videoUrl.trim(),
          quizQuestion: hasQuiz ? payload.quizQuestion.trim() : '',
          quizOptions: hasQuiz ? cleanedOptions : [],
          quizCorrectIndex: hasQuiz
            ? Math.max(0, Math.min(cleanedOptions.length - 1, payload.quizCorrectIndex))
            : -1,
          updatedAt: now,
        }
      : l
  );
  saveTestModeStore(store);
}

export function deleteTestLesson(courseId: string, lessonId: string): void {
  const store = loadTestModeStore();
  const updatedLessons = (store.lessonsByCourseId[courseId] ?? []).filter((l) => l.id !== lessonId);
  store.lessonsByCourseId[courseId] = updatedLessons;
  store.courses = store.courses.map((c) =>
    c.id === courseId ? { ...c, lessonCount: updatedLessons.length, updatedAt: new Date() } : c
  );
  saveTestModeStore(store);
}

export function deleteTestEnrollment(enrollmentId: string): void {
  const store = loadTestModeStore();
  store.enrollments = store.enrollments.filter((e) => e.id !== enrollmentId);
  saveTestModeStore(store);
}

export function listTestTeacherNotes(): TeacherStudentNote[] {
  return loadTestModeStore().teacherNotes;
}

export function createTestTeacherNote(params: {
  student: CampusUserProfile;
  author: CampusUserProfile;
  content: string;
}): TeacherStudentNote {
  const store = loadTestModeStore();
  const created: TeacherStudentNote = {
    id: `note-${Date.now().toString(36)}`,
    studentId: params.student.uid,
    studentCedula: params.student.cedula,
    studentName: params.student.displayName,
    authorUid: params.author.uid,
    authorName: params.author.displayName,
    authorCedula: params.author.cedula,
    content: params.content.trim().slice(0, BLUEPRINT_LIMITS.noteContentMax),
    createdAt: new Date(),
  };
  store.teacherNotes = [created, ...store.teacherNotes];
  saveTestModeStore(store);
  return created;
}

export function deleteTestTeacherNote(noteId: string): void {
  const store = loadTestModeStore();
  store.teacherNotes = store.teacherNotes.filter((n) => n.id !== noteId);
  saveTestModeStore(store);
}

export function listTestAuditLogs(): TeacherAuditLog[] {
  return loadTestModeStore().auditLogs;
}

export function createTestAuditLog(params: {
  actor: CampusUserProfile;
  action: string;
  targetType: AuditTargetType;
  targetName: string;
  details: string;
  ipAddress: string;
  deviceInfo: string;
}): TeacherAuditLog {
  const store = loadTestModeStore();
  const created: TeacherAuditLog = {
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorCedula: params.actor.cedula,
    actorRole: params.actor.role === 'admin' ? 'admin' : 'teacher',
    action: params.action,
    targetType: params.targetType,
    targetName: params.targetName,
    details: params.details,
    ipAddress: params.ipAddress,
    deviceInfo: params.deviceInfo,
    createdAt: new Date(),
  };
  store.auditLogs = [created, ...store.auditLogs];
  saveTestModeStore(store);
  return created;
}

export function listTestCourseStructureNodes(courseId: string): CourseStructureNode[] {
  const store = loadTestModeStore();
  if (!store.structureByCourseId[courseId]) {
    const course = store.courses.find((c) => c.id === courseId);
    if (course) {
      store.structureByCourseId[courseId] = buildDefaultCourseStructure(
        course,
        store.lessonsByCourseId[courseId] ?? []
      );
      saveTestModeStore(store);
    }
  }
  return [...(store.structureByCourseId[courseId] ?? [])].sort((a, b) => a.order - b.order);
}

export function createTestCourseStructureNode(
  courseId: string,
  payload: StructureNodePayload
): CourseStructureNode {
  const store = loadTestModeStore();
  const now = new Date();
  const prefix =
    payload.nodeType === 'phase' ? 'fase' : payload.nodeType === 'activity' ? 'act' : 'pan';
  const cleanedOptions = payload.quizOptions.map((o) => o.trim()).filter(Boolean).slice(0, 4);
  const hasQuiz = Boolean(payload.quizQuestion.trim()) && cleanedOptions.length >= 2;
  const created: CourseStructureNode = {
    id: `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    courseId,
    nodeType: payload.nodeType,
    parentId: payload.parentId,
    order: Math.max(1, Math.round(payload.order || 1)),
    title: payload.title.trim() || 'Sin título',
    description: payload.description.trim(),
    panelType: payload.panelType || '',
    content: payload.content.trim(),
    resourceUrl: payload.resourceUrl.trim(),
    dueDate: payload.dueDate.trim(),
    quizQuestion: hasQuiz ? payload.quizQuestion.trim() : '',
    quizOptions: hasQuiz ? cleanedOptions : [],
    quizCorrectIndex: hasQuiz
      ? Math.max(0, Math.min(cleanedOptions.length - 1, payload.quizCorrectIndex))
      : -1,
    examConfigJson: payload.examConfigJson ?? '',
    createdAt: now,
    updatedAt: now,
  };
  store.structureByCourseId[courseId] = [
    ...(store.structureByCourseId[courseId] ?? []),
    created,
  ];
  saveTestModeStore(store);
  return created;
}

export function updateTestCourseStructureNode(
  courseId: string,
  nodeId: string,
  payload: Omit<StructureNodePayload, 'nodeType' | 'parentId'>
): void {
  const store = loadTestModeStore();
  const cleanedOptions = payload.quizOptions.map((o) => o.trim()).filter(Boolean).slice(0, 4);
  const hasQuiz = Boolean(payload.quizQuestion.trim()) && cleanedOptions.length >= 2;
  store.structureByCourseId[courseId] = (store.structureByCourseId[courseId] ?? []).map((n) =>
    n.id === nodeId
      ? {
          ...n,
          order: Math.max(1, Math.round(payload.order || n.order)),
          title: payload.title.trim() || n.title,
          description: payload.description.trim(),
          panelType: payload.panelType || n.panelType,
          content: payload.content.trim(),
          resourceUrl: payload.resourceUrl.trim(),
          dueDate: payload.dueDate.trim(),
          quizQuestion: hasQuiz ? payload.quizQuestion.trim() : '',
          quizOptions: hasQuiz ? cleanedOptions : [],
          quizCorrectIndex: hasQuiz
            ? Math.max(0, Math.min(cleanedOptions.length - 1, payload.quizCorrectIndex))
            : -1,
          examConfigJson: payload.examConfigJson ?? n.examConfigJson ?? '',
          updatedAt: new Date(),
        }
      : n
  );
  saveTestModeStore(store);
}

export function deleteTestCourseStructureNodes(courseId: string, nodeIds: string[]): void {
  const store = loadTestModeStore();
  const idSet = new Set(nodeIds);
  store.structureByCourseId[courseId] = (store.structureByCourseId[courseId] ?? []).filter(
    (n) => !idSet.has(n.id)
  );
  saveTestModeStore(store);
}

export function listTestCoursePanelEntries(
  courseId: string,
  viewerUid: string,
  isStaff: boolean
): CoursePanelEntry[] {
  const store = loadTestModeStore();
  const all = store.panelEntriesByCourseId[courseId] ?? [];
  return all
    .filter((e) => isStaff || e.entryType === 'forum_post' || e.authorUid === viewerUid)
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
}

export function createTestCoursePanelEntry(params: {
  courseId: string;
  panelId: string;
  entryType: 'forum_post' | 'submission';
  author: CampusUserProfile;
  content: string;
  attachmentUrl: string;
}): CoursePanelEntry {
  const store = loadTestModeStore();
  const created: CoursePanelEntry = {
    id: `ent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    courseId: params.courseId,
    panelId: params.panelId,
    entryType: params.entryType,
    authorUid: params.author.uid,
    authorName: params.author.displayName,
    authorCedula: params.author.cedula,
    authorRole: params.author.role,
    content: params.content.trim().slice(0, 3000),
    attachmentUrl: params.attachmentUrl.trim(),
    createdAt: new Date(),
  };
  store.panelEntriesByCourseId[params.courseId] = [
    created,
    ...(store.panelEntriesByCourseId[params.courseId] ?? []),
  ];
  saveTestModeStore(store);
  return created;
}

export function updateTestCoursePanelEntry(params: {
  courseId: string;
  entryId: string;
  content: string;
  attachmentUrl: string;
}): void {
  const store = loadTestModeStore();
  store.panelEntriesByCourseId[params.courseId] = (
    store.panelEntriesByCourseId[params.courseId] ?? []
  ).map((e) =>
    e.id === params.entryId
      ? {
          ...e,
          content: params.content.trim().slice(0, 3000),
          attachmentUrl: params.attachmentUrl.trim(),
        }
      : e
  );
  saveTestModeStore(store);
}

export function gradeTestCoursePanelSubmission(params: {
  courseId: string;
  entryId: string;
  gradeScore: number;
  gradeFeedback: string;
  gradedByName: string;
}): { gradeScore: number; gradeFeedback: string; gradedByName: string; gradedAtIso: string } {
  const store = loadTestModeStore();
  const safeScore = Math.max(0, Math.min(100, Math.round((Number(params.gradeScore) || 0) * 100) / 100));
  const safeFeedback = params.gradeFeedback.trim().slice(0, 1500);
  const safeGrader = params.gradedByName.trim().slice(0, 160) || 'Docente';
  const gradedAtIso = new Date().toISOString().slice(0, 40);

  store.panelEntriesByCourseId[params.courseId] = (
    store.panelEntriesByCourseId[params.courseId] ?? []
  ).map((e) =>
    e.id === params.entryId
      ? {
          ...e,
          gradeScore: safeScore,
          gradeFeedback: safeFeedback,
          gradedByName: safeGrader,
          gradedAtIso,
        }
      : e
  );
  saveTestModeStore(store);
  return {
    gradeScore: safeScore,
    gradeFeedback: safeFeedback,
    gradedByName: safeGrader,
    gradedAtIso,
  };
}

export function deleteTestCoursePanelEntry(courseId: string, entryId: string): void {
  const store = loadTestModeStore();
  store.panelEntriesByCourseId[courseId] = (store.panelEntriesByCourseId[courseId] ?? []).filter(
    (e) => e.id !== entryId
  );
  saveTestModeStore(store);
}

