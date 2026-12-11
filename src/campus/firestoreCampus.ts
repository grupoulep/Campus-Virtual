import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  cedulaToCampusEmail,
  composeFullName,
  createSecondaryTeacherAuthAccount,
  db,
  extractCedulaFromEmail,
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  handleFirestoreError,
  isStrongPassword,
  isValidCedula,
  isValidContactEmail,
  isValidPhone,
  normalizeCedula,
  normalizePhone,
  OperationType,
  PRIMARY_ADMIN_CEDULA,
} from './firebase';
import { buildDefaultCourseStructure } from './defaultStructure';
import {
  deletePanelEntryFromSql,
  syncEnrollmentToSql,
  syncPanelEntryGradeToSql,
  syncPanelEntryToSql,
  syncUserToSql,
} from './sqlSync';
import {
  ASSIGNABLE_TEACHER_PANELS,
  BLUEPRINT_LIMITS,
  COURSE_CATEGORIES,
  COURSE_LEVELS,
  type AccountStatus,
  type AuditTargetType,
  type CampusCourse,
  type CampusEnrollment,
  type CampusLesson,
  type CampusUserProfile,
  type CourseCategory,
  type CourseLevel,
  type CourseNodeType,
  type CoursePanelEntry,
  type CoursePanelType,
  type CourseStructureNode,
  type TeacherAuditLog,
  type TeacherSectionId,
  type TeacherStudentNote,
} from './types';

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function sanitizeId(raw: string): string {
  const clean = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return clean || `item-${Date.now()}`;
}

function sanitizeSlug(raw: string): string {
  const clean = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, BLUEPRINT_LIMITS.courseSlugMax);
  return clean.length >= 2 ? clean : `curso-${Date.now()}`;
}

function sanitizeCoverImage(raw: string): string {
  const trimmed = raw.trim().slice(0, BLUEPRINT_LIMITS.coverImageMax);
  if (/^(\/assets\/|https:\/\/).+/.test(trimmed)) return trimmed;
  return '/assets/media/curso-herramientas-digitales.jpg';
}

function sanitizeVideoUrl(raw: string): string {
  const trimmed = raw.trim().slice(0, BLUEPRINT_LIMITS.videoUrlMax);
  if (!trimmed) return '';
  return /^https:\/\/.+/.test(trimmed) ? trimmed : '';
}

function sanitizeOptionalDate(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed) ? trimmed : '';
}

function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String((error as { code?: unknown }).code);
    if (code === 'permission-denied') return true;
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('permission-denied') || msg.includes('insufficient permissions');
}

function parseAccountStatus(raw: unknown, fallback: AccountStatus): AccountStatus {
  if (raw === 'pending' || raw === 'approved' || raw === 'rejected') {
    return raw;
  }
  return fallback;
}

function mapUserProfileDoc(
  uid: string,
  data: Record<string, unknown>,
  fallbackIsAdmin = false
): CampusUserProfile {
  const email = String(data.email ?? '');
  const cedula = String(data.cedula ?? extractCedulaFromEmail(email));
  const role =
    fallbackIsAdmin || data.role === 'admin'
      ? 'admin'
      : data.role === 'teacher'
      ? 'teacher'
      : 'student';
  const accountStatus = parseAccountStatus(data.accountStatus, role === 'admin' ? 'approved' : 'pending');
  const firstName = String(data.firstName ?? '');
  const secondName = String(data.secondName ?? '');
  const firstLastName = String(data.firstLastName ?? '');
  const secondLastName = String(data.secondLastName ?? '');
  const composed = composeFullName({ firstName, secondName, firstLastName, secondLastName });

  const validPanelIds = new Set<string>(ASSIGNABLE_TEACHER_PANELS.map((p) => p.id));
  const assignedCourseIds = Array.isArray(data.assignedCourseIds)
    ? data.assignedCourseIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .slice(0, 50)
    : undefined;
  const allowedPanels = Array.isArray(data.allowedPanels)
    ? data.allowedPanels
        .filter((id): id is TeacherSectionId => typeof id === 'string' && validPanelIds.has(id))
        .slice(0, 15)
    : undefined;

  return {
    uid: String(data.uid ?? uid),
    cedula,
    firstName,
    secondName,
    firstLastName,
    secondLastName,
    displayName: String(data.displayName ?? (composed || `Usuario ${cedula}`)),
    phone: String(data.phone ?? ''),
    birthDate: String(data.birthDate ?? ''),
    issueDate: String(data.issueDate ?? ''),
    contactEmail: String(data.contactEmail ?? ''),
    email,
    photoURL: String(data.photoURL ?? ''),
    role,
    accountStatus,
    program: String(data.program ?? 'Formación Continua'),
    bio: String(data.bio ?? ''),
    ...(assignedCourseIds !== undefined ? { assignedCourseIds } : {}),
    ...(allowedPanels !== undefined ? { allowedPanels } : {}),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function checkIsAdminUser(user: User): Promise<boolean> {
  const cedula = extractCedulaFromEmail(user.email);
  if (!cedula) return false;
  if (cedula === PRIMARY_ADMIN_CEDULA) {
    return true;
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return false;
    }
    handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
  }
}

export interface RegistrationProfileData {
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
  phone: string;
  birthDate: string;
  issueDate: string;
  contactEmail: string;
  program?: string;
}

export async function getOrCreateUserProfile(
  user: User,
  isAdmin: boolean,
  initialData?: RegistrationProfileData
): Promise<CampusUserProfile> {
  const path = `campus_users/${user.uid}`;
  const ref = doc(db, 'campus_users', user.uid);
  const cedula = extractCedulaFromEmail(user.email);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return mapUserProfileDoc(user.uid, snap.data() as Record<string, unknown>, isAdmin);
    }

    const email = (user.email ?? cedulaToCampusEmail(cedula)).slice(0, BLUEPRINT_LIMITS.emailMax);
    const firstName = (
      initialData?.firstName?.trim() || (isAdmin ? 'Administrador' : 'Estudiante')
    ).slice(0, BLUEPRINT_LIMITS.namePartMax);
    const secondName = (initialData?.secondName?.trim() || '').slice(0, BLUEPRINT_LIMITS.namePartMax);
    const firstLastName = (
      initialData?.firstLastName?.trim() || (isAdmin ? 'ULEP' : cedula)
    ).slice(0, BLUEPRINT_LIMITS.namePartMax);
    const secondLastName = (initialData?.secondLastName?.trim() || '').slice(
      0,
      BLUEPRINT_LIMITS.namePartMax
    );
    const displayName =
      composeFullName({ firstName, secondName, firstLastName, secondLastName }) ||
      (isAdmin ? 'Administrador ULEP' : `Estudiante ${cedula}`);
    const phone = normalizePhone(initialData?.phone || '3000000000').trim();
    const birthDate = initialData?.birthDate || '1990-01-01';
    const issueDate = initialData?.issueDate || '2010-01-01';
    const contactEmail = (
      initialData?.contactEmail?.trim().toLowerCase() ||
      (isAdmin ? 'admin@fundacionulep.fun' : `est.${cedula}@fundacionulep.fun`)
    ).slice(0, BLUEPRINT_LIMITS.contactEmailMax);
    const program = (
      initialData?.program?.trim() ||
      (isAdmin ? 'Dirección Académica' : 'Formación Continua')
    ).slice(0, BLUEPRINT_LIMITS.programMax);
    const photoURL = (user.photoURL ?? '').slice(0, BLUEPRINT_LIMITS.photoUrlMax);
    const role = isAdmin ? 'admin' : 'student';
    const accountStatus: AccountStatus = isAdmin ? 'approved' : 'pending';

    await setDoc(ref, {
      uid: user.uid,
      cedula,
      firstName,
      secondName,
      firstLastName,
      secondLastName,
      displayName,
      phone,
      birthDate,
      issueDate,
      contactEmail,
      email,
      photoURL,
      role,
      accountStatus,
      program,
      bio: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: user.uid,
      cedula,
      firstName,
      secondName,
      firstLastName,
      secondLastName,
      displayName,
      phone,
      birthDate,
      issueDate,
      contactEmail,
      email,
      photoURL,
      role,
      accountStatus,
      program,
      bio: '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOwnUserProfile(
  uid: string,
  updates: {
    displayName: string;
    phone: string;
    contactEmail: string;
    program: string;
    bio: string;
  }
): Promise<void> {
  const path = `campus_users/${uid}`;
  try {
    await updateDoc(doc(db, 'campus_users', uid), {
      displayName: updates.displayName.trim().slice(0, BLUEPRINT_LIMITS.displayNameMax) || 'Estudiante ULEP',
      phone: normalizePhone(updates.phone).trim(),
      contactEmail: updates.contactEmail.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.contactEmailMax),
      program: updates.program.trim().slice(0, BLUEPRINT_LIMITS.programMax),
      bio: updates.bio.trim().slice(0, BLUEPRINT_LIMITS.bioMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOwnUserPhone(uid: string, phone: string): Promise<void> {
  const path = `campus_users/${uid}`;
  try {
    await updateDoc(doc(db, 'campus_users', uid), {
      phone: normalizePhone(phone).trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface StaffStudentEditPayload {
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
  phone: string;
  birthDate: string;
  issueDate: string;
  contactEmail: string;
  program: string;
  bio: string;
  accountStatus: AccountStatus;
}

export async function updateStudentProfileStaff(
  studentId: string,
  payload: StaffStudentEditPayload
): Promise<void> {
  const path = `campus_users/${studentId}`;
  const firstName = payload.firstName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const secondName = payload.secondName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const firstLastName = payload.firstLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const secondLastName = payload.secondLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const displayName =
    composeFullName({ firstName, secondName, firstLastName, secondLastName }) || firstName;

  try {
    await updateDoc(doc(db, 'campus_users', studentId), {
      firstName,
      secondName,
      firstLastName,
      secondLastName,
      displayName: displayName.slice(0, BLUEPRINT_LIMITS.displayNameMax),
      phone: normalizePhone(payload.phone).trim().slice(0, BLUEPRINT_LIMITS.phoneMax),
      birthDate: payload.birthDate,
      issueDate: payload.issueDate,
      contactEmail: payload.contactEmail.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.contactEmailMax),
      program: payload.program.trim().slice(0, BLUEPRINT_LIMITS.programMax),
      bio: payload.bio.trim().slice(0, BLUEPRINT_LIMITS.bioMax),
      accountStatus: payload.accountStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserAccountStatus(
  userId: string,
  accountStatus: AccountStatus
): Promise<void> {
  const path = `campus_users/${userId}`;
  try {
    await updateDoc(doc(db, 'campus_users', userId), {
      accountStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCampusUserAdmin(userId: string): Promise<void> {
  const path = `campus_users/${userId}`;
  try {
    await deleteDoc(doc(db, 'campus_users', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateTeacherPayload {
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
  cedula: string;
  phone: string;
  contactEmail: string;
  password: string;
  assignedCourseIds: string[];
  allowedPanels: TeacherSectionId[];
}

export interface TeacherAccessPayload {
  role: 'teacher' | 'student';
  assignedCourseIds: string[];
  allowedPanels: TeacherSectionId[];
}

function sanitizeTeacherPanels(panels: TeacherSectionId[]): TeacherSectionId[] {
  const allowedSet = new Set<string>(ASSIGNABLE_TEACHER_PANELS.map((p) => p.id));
  return Array.from(
    new Set(panels.filter((p): p is TeacherSectionId => allowedSet.has(p)))
  ).slice(0, 15);
}

function sanitizeAssignedCourseIds(courseIds: string[]): string[] {
  return Array.from(
    new Set(
      courseIds
        .map((id) => id.trim())
        .filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id))
    )
  ).slice(0, 50);
}

export async function createTeacherAccountAdmin(
  payload: CreateTeacherPayload
): Promise<CampusUserProfile> {
  const cedula = normalizeCedula(payload.cedula);
  const firstName = payload.firstName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const secondName = payload.secondName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const firstLastName = payload.firstLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const secondLastName = payload.secondLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
  const phone = normalizePhone(payload.phone).trim();
  const contactEmail = payload.contactEmail.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.contactEmailMax);
  const assignedCourseIds = sanitizeAssignedCourseIds(payload.assignedCourseIds);
  const allowedPanels = sanitizeTeacherPanels(payload.allowedPanels);

  if (!firstName || !firstLastName) {
    throw new Error('Ingresa el primer nombre y primer apellido del profesor.');
  }
  if (!isValidCedula(cedula)) {
    throw new Error('La cédula del profesor debe tener entre 5 y 15 dígitos numéricos.');
  }
  if (!isValidPhone(phone)) {
    throw new Error('Ingresa un teléfono válido (entre 7 y 20 caracteres).');
  }
  if (!isValidContactEmail(contactEmail)) {
    throw new Error('Ingresa un correo electrónico válido para el profesor.');
  }
  if (!isStrongPassword(payload.password)) {
    throw new Error(
      'La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula, un número y un símbolo.'
    );
  }
  if (allowedPanels.length === 0) {
    throw new Error('Selecciona al menos un panel al que tendrá acceso el profesor.');
  }

  const displayName = composeFullName({ firstName, secondName, firstLastName, secondLastName });

  let newUid: string;
  try {
    newUid = await createSecondaryTeacherAuthAccount({
      cedula,
      password: payload.password,
      displayName,
    });
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      throw new Error(
        'Ya existe una cuenta registrada con esta cédula. Usa la opción "Convertir usuario existente" para asignarle rol de profesor.'
      );
    }
    throw new Error(
      err instanceof Error
        ? err.message
        : 'No fue posible crear las credenciales de acceso del profesor.'
    );
  }

  const path = `campus_users/${newUid}`;
  const internalEmail = cedulaToCampusEmail(cedula);
  const now = new Date();
  const docData = {
    uid: newUid,
    cedula,
    firstName,
    secondName,
    firstLastName,
    secondLastName,
    displayName,
    phone,
    birthDate: '1990-01-01',
    issueDate: '2010-01-01',
    contactEmail,
    email: internalEmail,
    photoURL: '',
    role: 'teacher' as const,
    accountStatus: 'approved' as const,
    program: 'Docencia',
    bio: '',
    assignedCourseIds,
    allowedPanels,
  };

  try {
    await setDoc(doc(db, 'campus_users', newUid), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const createdProfile: CampusUserProfile = {
      ...docData,
      createdAt: now,
      updatedAt: now,
    };
    syncUserToSql(createdProfile);
    return createdProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTeacherAccessAdmin(
  userId: string,
  payload: TeacherAccessPayload
): Promise<void> {
  const path = `campus_users/${userId}`;
  const assignedCourseIds = sanitizeAssignedCourseIds(payload.assignedCourseIds);
  const allowedPanels = sanitizeTeacherPanels(payload.allowedPanels);
  if (payload.role === 'teacher' && allowedPanels.length === 0) {
    throw new Error('Selecciona al menos un panel al que tendrá acceso el profesor.');
  }

  try {
    await updateDoc(doc(db, 'campus_users', userId), {
      role: payload.role,
      accountStatus: 'approved',
      assignedCourseIds: payload.role === 'teacher' ? assignedCourseIds : [],
      allowedPanels: payload.role === 'teacher' ? allowedPanels : [],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listCampusUsers(): Promise<CampusUserProfile[]> {
  const path = 'campus_users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapUserProfileDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listCourses(isAdmin: boolean): Promise<CampusCourse[]> {
  const path = 'campus_courses';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('isPublished', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          slug: String(data.slug ?? d.id),
          category: (data.category as CourseCategory) || 'Tecnología',
          level: (data.level as CourseLevel) || 'Básico',
          duration: String(data.duration ?? '20 horas'),
          instructorName: String(data.instructorName ?? 'Docente ULEP'),
          priceLabel: String(data.priceLabel ?? 'Gratuito'),
          summary: String(data.summary ?? ''),
          description: String(data.description ?? ''),
          coverImage: sanitizeCoverImage(String(data.coverImage ?? '')),
          lessonCount: Number(data.lessonCount ?? 0),
          isPublished: Boolean(data.isPublished),
          startDate: sanitizeOptionalDate(String(data.startDate ?? '')),
          endDate: sanitizeOptionalDate(String(data.endDate ?? '')),
          createdBy: String(data.createdBy ?? ''),
          createdAt: toDate(data.createdAt),
          updatedAt: toDate(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listCourseLessons(courseId: string): Promise<CampusLesson[]> {
  const path = `campus_courses/${courseId}/lessons`;
  try {
    const q = query(collection(db, 'campus_courses', courseId, 'lessons'), orderBy('order', 'asc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        courseId: String(data.courseId ?? courseId),
        order: Number(data.order ?? 1),
        title: String(data.title ?? ''),
        moduleTitle: String(data.moduleTitle ?? 'Módulo 1'),
        durationMinutes: Number(data.durationMinutes ?? 20),
        content: String(data.content ?? ''),
        videoUrl: String(data.videoUrl ?? ''),
        quizQuestion: String(data.quizQuestion ?? ''),
        quizOptions: Array.isArray(data.quizOptions) ? data.quizOptions.map(String).slice(0, 4) : [],
        quizCorrectIndex: typeof data.quizCorrectIndex === 'number' ? data.quizCorrectIndex : -1,
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CourseFormPayload {
  title: string;
  category: CourseCategory;
  level: CourseLevel;
  duration: string;
  instructorName: string;
  priceLabel: string;
  summary: string;
  description: string;
  coverImage: string;
  isPublished: boolean;
  startDate?: string;
  endDate?: string;
}

export interface LessonFormPayload {
  order: number;
  moduleTitle: string;
  title: string;
  durationMinutes: number;
  content: string;
  videoUrl: string;
  quizQuestion: string;
  quizOptions: string[];
  quizCorrectIndex: number;
}

function sanitizeCourseWriteFields(
  payload: CourseFormPayload,
  lessonCount: number
) {
  const title =
    payload.title.trim().slice(0, BLUEPRINT_LIMITS.courseTitleMax) || 'Curso sin título';
  const slug = sanitizeSlug(title);
  const category: CourseCategory = COURSE_CATEGORIES.includes(payload.category)
    ? payload.category
    : 'Tecnología';
  const level: CourseLevel = COURSE_LEVELS.includes(payload.level)
    ? payload.level
    : 'Básico';
  const duration =
    payload.duration.trim().slice(0, BLUEPRINT_LIMITS.durationMax) || '20 horas';
  const instructorName =
    payload.instructorName.trim().slice(0, BLUEPRINT_LIMITS.instructorMax) || 'Docente ULEP';
  const priceLabel =
    payload.priceLabel.trim().slice(0, BLUEPRINT_LIMITS.priceLabelMax) || 'Beca ULEP';
  const summary = payload.summary.trim().slice(0, BLUEPRINT_LIMITS.summaryMax);
  const description = payload.description.trim().slice(0, BLUEPRINT_LIMITS.descriptionMax);
  const coverImage = sanitizeCoverImage(payload.coverImage);
  const safeLessonCount = Math.max(0, Math.min(50, Math.round(lessonCount || 0)));

  return {
    title,
    slug,
    category,
    level,
    duration,
    instructorName,
    priceLabel,
    summary,
    description,
    coverImage,
    lessonCount: safeLessonCount,
    isPublished: Boolean(payload.isPublished),
    startDate: sanitizeOptionalDate(payload.startDate),
    endDate: sanitizeOptionalDate(payload.endDate),
  };
}

export async function createCourse(
  adminUid: string,
  payload: CourseFormPayload,
  initialLesson?: LessonFormPayload
): Promise<string> {
  const safeCourse = sanitizeCourseWriteFields(payload, initialLesson ? 1 : 0);
  const courseId = sanitizeId(`${safeCourse.slug}-${Date.now().toString(36)}`);
  const path = `campus_courses/${courseId}`;
  const creatorUid = auth.currentUser?.uid || adminUid;

  try {
    const batch = writeBatch(db);
    const courseRef = doc(db, 'campus_courses', courseId);

    batch.set(courseRef, {
      ...safeCourse,
      createdBy: creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (initialLesson) {
      const lessonRef = doc(db, 'campus_courses', courseId, 'lessons', 'lec-01');
      const cleanedOptions = initialLesson.quizOptions
        .map((o) => o.trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
        .filter(Boolean)
        .slice(0, BLUEPRINT_LIMITS.maxQuizOptions);
      const hasQuiz = Boolean(initialLesson.quizQuestion.trim()) && cleanedOptions.length >= 2;
      batch.set(lessonRef, {
        courseId,
        order: Math.max(1, Math.min(100, Math.round(initialLesson.order || 1))),
        title:
          initialLesson.title.trim().slice(0, BLUEPRINT_LIMITS.lessonTitleMax) || 'Lección 1',
        moduleTitle:
          initialLesson.moduleTitle.trim().slice(0, BLUEPRINT_LIMITS.moduleTitleMax) ||
          'Módulo 1',
        durationMinutes: Math.max(1, Math.min(600, Math.round(initialLesson.durationMinutes || 25))),
        content: initialLesson.content.trim().slice(0, BLUEPRINT_LIMITS.lessonContentMax),
        videoUrl: sanitizeVideoUrl(initialLesson.videoUrl),
        quizQuestion: hasQuiz ? initialLesson.quizQuestion.trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax) : '',
        quizOptions: hasQuiz ? cleanedOptions : [],
        quizCorrectIndex: hasQuiz
          ? Math.max(0, Math.min(cleanedOptions.length - 1, initialLesson.quizCorrectIndex))
          : -1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return courseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCourse(
  courseId: string,
  payload: CourseFormPayload,
  lessonCount: number
): Promise<void> {
  const path = `campus_courses/${courseId}`;
  const safeCourse = sanitizeCourseWriteFields(payload, lessonCount);
  try {
    await updateDoc(doc(db, 'campus_courses', courseId), {
      ...safeCourse,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function publishTemplateAsActiveCourse(params: {
  ownerUid: string;
  template: CampusCourse;
  startDate: string;
  endDate: string;
}): Promise<string> {
  const { ownerUid, template, startDate, endDate } = params;
  const [templateLessons, loadedNodes] = await Promise.all([
    listCourseLessons(template.id),
    listCourseStructureNodes(template.id),
  ]);
  const templateNodes =
    loadedNodes.length > 0
      ? loadedNodes
      : buildDefaultCourseStructure(template, templateLessons);
  const safeCourse = sanitizeCourseWriteFields(
    {
      title: template.title,
      category: template.category,
      level: template.level,
      duration: template.duration,
      instructorName: template.instructorName,
      priceLabel: template.priceLabel,
      summary: template.summary,
      description: template.description,
      coverImage: template.coverImage,
      isPublished: true,
      startDate,
      endDate,
    },
    templateLessons.length
  );
  const courseId = sanitizeId(`${safeCourse.slug}-${Date.now().toString(36)}`);
  const path = `campus_courses/${courseId}`;
  const creatorUid = auth.currentUser?.uid || ownerUid;

  try {
    if (loadedNodes.length === 0 && templateNodes.length > 0) {
      await seedCourseStructureNodes(template.id, templateNodes);
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'campus_courses', courseId), {
      ...safeCourse,
      createdBy: creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const lesson of templateLessons.slice(0, 50)) {
      const cleanedLessonOptions = lesson.quizOptions
        .map((o) => o.trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
        .filter(Boolean)
        .slice(0, BLUEPRINT_LIMITS.maxQuizOptions);
      const hasLessonQuiz =
        Boolean(lesson.quizQuestion.trim()) && cleanedLessonOptions.length >= 2;
      batch.set(doc(db, 'campus_courses', courseId, 'lessons', lesson.id), {
        courseId,
        order: Math.max(1, Math.min(100, Math.round(lesson.order || 1))),
        title: lesson.title.trim().slice(0, BLUEPRINT_LIMITS.lessonTitleMax) || 'Lección',
        moduleTitle:
          lesson.moduleTitle.trim().slice(0, BLUEPRINT_LIMITS.moduleTitleMax) || 'Módulo 1',
        durationMinutes: Math.max(1, Math.min(600, Math.round(lesson.durationMinutes || 30))),
        content: lesson.content.trim().slice(0, BLUEPRINT_LIMITS.lessonContentMax),
        videoUrl: sanitizeVideoUrl(lesson.videoUrl),
        quizQuestion: hasLessonQuiz
          ? lesson.quizQuestion.trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax)
          : '',
        quizOptions: hasLessonQuiz ? cleanedLessonOptions : [],
        quizCorrectIndex: hasLessonQuiz
          ? Math.max(0, Math.min(cleanedLessonOptions.length - 1, lesson.quizCorrectIndex))
          : -1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const node of templateNodes) {
      const cleanedOptions = node.quizOptions
        .map((o) => o.trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
        .filter(Boolean)
        .slice(0, BLUEPRINT_LIMITS.maxQuizOptions);
      const hasQuiz = Boolean(node.quizQuestion.trim()) && cleanedOptions.length >= 2;
      batch.set(doc(db, 'campus_courses', courseId, 'structure_nodes', node.id), {
        courseId,
        nodeType: node.nodeType,
        parentId: node.parentId,
        order: Math.max(1, Math.min(200, Math.round(node.order || 1))),
        title: node.title.trim().slice(0, BLUEPRINT_LIMITS.lessonTitleMax) || 'Elemento',
        description: node.description.trim().slice(0, 600),
        panelType: node.panelType || '',
        content: node.content.trim().slice(0, BLUEPRINT_LIMITS.lessonContentMax),
        resourceUrl: sanitizeVideoUrl(node.resourceUrl),
        dueDate: sanitizeOptionalDate(node.dueDate),
        quizQuestion: hasQuiz ? node.quizQuestion.trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax) : '',
        quizOptions: hasQuiz ? cleanedOptions : [],
        quizCorrectIndex: hasQuiz
          ? Math.max(0, Math.min(cleanedOptions.length - 1, node.quizCorrectIndex))
          : -1,
        examConfigJson: (node.examConfigJson ?? '').slice(0, 50000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return courseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLessonInCourse(
  courseId: string,
  lessonId: string,
  payload: LessonFormPayload
): Promise<void> {
  const path = `campus_courses/${courseId}/lessons/${lessonId}`;
  try {
    const cleanedOptions = payload.quizOptions
      .map((o) => o.trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.maxQuizOptions);
    const hasQuiz = Boolean(payload.quizQuestion.trim()) && cleanedOptions.length >= 2;

    await updateDoc(doc(db, 'campus_courses', courseId, 'lessons', lessonId), {
      order: Math.max(1, Math.min(100, Math.round(payload.order))),
      title: payload.title.trim().slice(0, BLUEPRINT_LIMITS.lessonTitleMax),
      moduleTitle: payload.moduleTitle.trim().slice(0, BLUEPRINT_LIMITS.moduleTitleMax),
      durationMinutes: Math.max(1, Math.min(600, Math.round(payload.durationMinutes || 30))),
      content: payload.content.trim().slice(0, BLUEPRINT_LIMITS.lessonContentMax),
      videoUrl: sanitizeVideoUrl(payload.videoUrl),
      quizQuestion: hasQuiz ? payload.quizQuestion.trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax) : '',
      quizOptions: hasQuiz ? cleanedOptions : [],
      quizCorrectIndex: hasQuiz
        ? Math.max(0, Math.min(cleanedOptions.length - 1, payload.quizCorrectIndex))
        : -1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addLessonToCourse(
  courseId: string,
  payload: LessonFormPayload,
  currentLessonCount: number
): Promise<void> {
  const lessonId = `lec-${Date.now().toString(36)}`;
  const path = `campus_courses/${courseId}/lessons/${lessonId}`;

  try {
    const cleanedOptions = payload.quizOptions
      .map((o) => o.trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.maxQuizOptions);
    const hasQuiz = Boolean(payload.quizQuestion.trim()) && cleanedOptions.length >= 2;

    const batch = writeBatch(db);
    batch.set(doc(db, 'campus_courses', courseId, 'lessons', lessonId), {
      courseId,
      order: Math.max(1, Math.min(100, Math.round(payload.order))),
      title: payload.title.trim().slice(0, BLUEPRINT_LIMITS.lessonTitleMax),
      moduleTitle: payload.moduleTitle.trim().slice(0, BLUEPRINT_LIMITS.moduleTitleMax),
      durationMinutes: Math.max(1, Math.min(600, Math.round(payload.durationMinutes || 30))),
      content: payload.content.trim().slice(0, BLUEPRINT_LIMITS.lessonContentMax),
      videoUrl: sanitizeVideoUrl(payload.videoUrl),
      quizQuestion: hasQuiz ? payload.quizQuestion.trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax) : '',
      quizOptions: hasQuiz ? cleanedOptions : [],
      quizCorrectIndex: hasQuiz
        ? Math.max(0, Math.min(cleanedOptions.length - 1, payload.quizCorrectIndex))
        : -1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'campus_courses', courseId), {
      lessonCount: Math.min(50, currentLessonCount + 1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteLessonFromCourse(
  courseId: string,
  lessonId: string,
  currentLessonCount: number
): Promise<void> {
  const path = `campus_courses/${courseId}/lessons/${lessonId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'campus_courses', courseId, 'lessons', lessonId));
    batch.update(doc(db, 'campus_courses', courseId), {
      lessonCount: Math.max(0, currentLessonCount - 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCourse(courseId: string): Promise<void> {
  const path = `campus_courses/${courseId}`;
  try {
    const lessonsSnap = await getDocs(
      query(collection(db, 'campus_courses', courseId, 'lessons'), limit(50))
    );
    const batch = writeBatch(db);
    lessonsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'campus_courses', courseId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUserEnrollments(uid: string): Promise<CampusEnrollment[]> {
  const path = 'campus_enrollments';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapEnrollmentDoc)
      .sort((a, b) => (b.enrolledAt?.getTime() ?? 0) - (a.enrolledAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllEnrollments(): Promise<CampusEnrollment[]> {
  const path = 'campus_enrollments';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapEnrollmentDoc)
      .sort((a, b) => (b.enrolledAt?.getTime() ?? 0) - (a.enrolledAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapEnrollmentDoc(d: { id: string; data: () => Record<string, unknown> }): CampusEnrollment {
  const data = d.data();
  const userEmail = String(data.userEmail ?? '');
  return {
    id: d.id,
    userId: String(data.userId ?? ''),
    userCedula: String(data.userCedula ?? extractCedulaFromEmail(userEmail)),
    userName: String(data.userName ?? ''),
    userEmail,
    courseId: String(data.courseId ?? ''),
    courseTitle: String(data.courseTitle ?? ''),
    paymentReference: String(data.paymentReference ?? ''),
    status: data.status === 'completed' ? 'completed' : 'active',
    completedLessonIds: Array.isArray(data.completedLessonIds)
      ? data.completedLessonIds.map(String).slice(0, BLUEPRINT_LIMITS.maxCompletedLessons)
      : [],
    progressPercent: Number(data.progressPercent ?? 0),
    enrolledAt: toDate(data.enrolledAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function assignStudentToCourse(params: {
  student: CampusUserProfile;
  course: CampusCourse;
  paymentReference: string;
}): Promise<CampusEnrollment> {
  const { student, course, paymentReference } = params;
  const enrollmentId = `${student.uid}_${course.id}`;
  const path = `campus_enrollments/${enrollmentId}`;
  const userCedula = student.cedula || extractCedulaFromEmail(student.email);
  const userEmail = (student.email || cedulaToCampusEmail(userCedula)).slice(
    0,
    BLUEPRINT_LIMITS.emailMax
  );
  const cleanRef =
    paymentReference.trim().slice(0, BLUEPRINT_LIMITS.paymentRefMax) ||
    `DOCENTE-${Date.now().toString(36).toUpperCase()}`;

  try {
    await setDoc(doc(db, 'campus_enrollments', enrollmentId), {
      userId: student.uid,
      userCedula,
      userName: student.displayName.slice(0, BLUEPRINT_LIMITS.displayNameMax),
      userEmail,
      courseId: course.id,
      courseTitle: course.title.slice(0, BLUEPRINT_LIMITS.courseTitleMax),
      paymentReference: cleanRef,
      status: 'active',
      completedLessonIds: [],
      progressPercent: 0,
      enrolledAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: enrollmentId,
      userId: student.uid,
      userCedula,
      userName: student.displayName,
      userEmail,
      courseId: course.id,
      courseTitle: course.title,
      paymentReference: cleanRef,
      status: 'active',
      completedLessonIds: [],
      progressPercent: 0,
      enrolledAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markLessonCompleted(params: {
  enrollment: CampusEnrollment;
  lessonId: string;
  totalLessons: number;
}): Promise<CampusEnrollment> {
  const { enrollment, lessonId, totalLessons } = params;
  if (enrollment.status === 'completed') return enrollment;

  const nextSet = new Set(enrollment.completedLessonIds);
  nextSet.add(lessonId);
  const completedLessonIds = Array.from(nextSet).slice(0, BLUEPRINT_LIMITS.maxCompletedLessons);
  const safeTotal = Math.max(1, totalLessons);
  const progressPercent = Math.min(100, Math.round((completedLessonIds.length / safeTotal) * 100));
  const status: 'active' | 'completed' = progressPercent >= 100 ? 'completed' : 'active';

  const path = `campus_enrollments/${enrollment.id}`;
  try {
    await updateDoc(doc(db, 'campus_enrollments', enrollment.id), {
      completedLessonIds,
      progressPercent,
      status,
      updatedAt: serverTimestamp(),
    });

    return {
      ...enrollment,
      completedLessonIds,
      progressPercent,
      status,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncEnrollmentReadBlocks(params: {
  enrollment: CampusEnrollment;
  completedIds: string[];
  progressPercent: number;
}): Promise<CampusEnrollment> {
  const { enrollment, completedIds, progressPercent } = params;
  const cleanedIds = Array.from(new Set(completedIds))
    .map((id) => String(id).trim().slice(0, 128))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.maxCompletedLessons);
  const safePercent = Math.max(0, Math.min(100, Math.round(progressPercent)));

  if (enrollment.status === 'completed') {
    return {
      ...enrollment,
      completedLessonIds: cleanedIds,
      progressPercent: safePercent,
    };
  }

  const path = `campus_enrollments/${enrollment.id}`;
  try {
    await updateDoc(doc(db, 'campus_enrollments', enrollment.id), {
      completedLessonIds: cleanedIds,
      progressPercent: safePercent,
      status: 'active',
      updatedAt: serverTimestamp(),
    });

    const updated: CampusEnrollment = {
      ...enrollment,
      completedLessonIds: cleanedIds,
      progressPercent: safePercent,
      status: 'active',
      updatedAt: new Date(),
    };
    syncEnrollmentToSql(updated);
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEnrollmentAdmin(enrollmentId: string): Promise<void> {
  const path = `campus_enrollments/${enrollmentId}`;
  try {
    await deleteDoc(doc(db, 'campus_enrollments', enrollmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listTeacherNotes(): Promise<TeacherStudentNote[]> {
  const path = 'campus_teacher_notes';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          studentId: String(data.studentId ?? ''),
          studentCedula: String(data.studentCedula ?? ''),
          studentName: String(data.studentName ?? ''),
          authorUid: String(data.authorUid ?? ''),
          authorName: String(data.authorName ?? ''),
          authorCedula: String(data.authorCedula ?? ''),
          content: String(data.content ?? ''),
          createdAt: toDate(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTeacherNote(params: {
  student: CampusUserProfile;
  author: CampusUserProfile;
  content: string;
}): Promise<TeacherStudentNote> {
  const noteId = sanitizeId(`note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `campus_teacher_notes/${noteId}`;
  const cleanContent = params.content.trim().slice(0, BLUEPRINT_LIMITS.noteContentMax);
  try {
    await setDoc(doc(db, 'campus_teacher_notes', noteId), {
      studentId: params.student.uid,
      studentCedula: params.student.cedula,
      studentName: params.student.displayName.slice(0, BLUEPRINT_LIMITS.displayNameMax),
      authorUid: params.author.uid,
      authorName: params.author.displayName.slice(0, BLUEPRINT_LIMITS.displayNameMax),
      authorCedula: params.author.cedula,
      content: cleanContent,
      createdAt: serverTimestamp(),
    });
    return {
      id: noteId,
      studentId: params.student.uid,
      studentCedula: params.student.cedula,
      studentName: params.student.displayName,
      authorUid: params.author.uid,
      authorName: params.author.displayName,
      authorCedula: params.author.cedula,
      content: cleanContent,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTeacherNote(noteId: string): Promise<void> {
  const path = `campus_teacher_notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'campus_teacher_notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listTeacherAuditLogs(): Promise<TeacherAuditLog[]> {
  const path = 'campus_teacher_audit_logs';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actorUid: String(data.actorUid ?? ''),
          actorName: String(data.actorName ?? ''),
          actorCedula: String(data.actorCedula ?? ''),
          actorRole: (data.actorRole === 'admin' ? 'admin' : 'teacher') as 'teacher' | 'admin',
          action: String(data.action ?? ''),
          targetType: (data.targetType as AuditTargetType) || 'course',
          targetName: String(data.targetName ?? ''),
          details: String(data.details ?? ''),
          ipAddress: String(data.ipAddress ?? ''),
          deviceInfo: String(data.deviceInfo ?? ''),
          createdAt: toDate(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTeacherAuditLog(params: {
  actor: CampusUserProfile;
  action: string;
  targetType: AuditTargetType;
  targetName: string;
  details: string;
  ipAddress: string;
  deviceInfo: string;
}): Promise<TeacherAuditLog> {
  const logId = sanitizeId(`aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `campus_teacher_audit_logs/${logId}`;
  const actorRole: 'teacher' | 'admin' = params.actor.role === 'admin' ? 'admin' : 'teacher';
  const payload = {
    actorUid: params.actor.uid,
    actorName: params.actor.displayName.slice(0, BLUEPRINT_LIMITS.displayNameMax),
    actorCedula: params.actor.cedula,
    actorRole,
    action: params.action.trim().slice(0, BLUEPRINT_LIMITS.auditActionMax),
    targetType: params.targetType,
    targetName: params.targetName.trim().slice(0, BLUEPRINT_LIMITS.displayNameMax) || 'Campus',
    details: params.details.trim().slice(0, BLUEPRINT_LIMITS.auditDetailsMax),
    ipAddress: (params.ipAddress.trim() || '127.0.0.1').slice(0, BLUEPRINT_LIMITS.ipAddressMax),
    deviceInfo: (params.deviceInfo.trim() || 'Ordenador').slice(0, BLUEPRINT_LIMITS.deviceInfoMax),
  };

  try {
    await setDoc(doc(db, 'campus_teacher_audit_logs', logId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return {
      id: logId,
      ...payload,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface StructureNodePayload {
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
}

export async function listCourseStructureNodes(courseId: string): Promise<CourseStructureNode[]> {
  const path = `campus_courses/${courseId}/structure_nodes`;
  try {
    const q = query(collection(db, 'campus_courses', courseId, 'structure_nodes'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          courseId: String(data.courseId ?? courseId),
          nodeType: (data.nodeType as CourseNodeType) || 'panel',
          parentId: String(data.parentId ?? ''),
          order: Number(data.order ?? 1),
          title: String(data.title ?? ''),
          description: String(data.description ?? ''),
          panelType: (data.panelType as CoursePanelType | '') ?? '',
          content: String(data.content ?? ''),
          resourceUrl: String(data.resourceUrl ?? ''),
          dueDate: String(data.dueDate ?? ''),
          quizQuestion: String(data.quizQuestion ?? ''),
          quizOptions: Array.isArray(data.quizOptions) ? data.quizOptions.map(String).slice(0, 4) : [],
          quizCorrectIndex: typeof data.quizCorrectIndex === 'number' ? data.quizCorrectIndex : -1,
          examConfigJson: typeof data.examConfigJson === 'string' ? data.examConfigJson : '',
          createdAt: toDate(data.createdAt),
          updatedAt: toDate(data.updatedAt),
        };
      })
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedCourseStructureNodes(
  courseId: string,
  nodes: CourseStructureNode[]
): Promise<void> {
  const path = `campus_courses/${courseId}/structure_nodes`;
  try {
    const batch = writeBatch(db);
    for (const node of nodes) {
      const cleanedOptions = node.quizOptions
        .map((o) => o.trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
        .filter(Boolean)
        .slice(0, BLUEPRINT_LIMITS.maxQuizOptions);
      const hasQuiz = Boolean(node.quizQuestion.trim()) && cleanedOptions.length >= 2;
      batch.set(doc(db, 'campus_courses', courseId, 'structure_nodes', node.id), {
        courseId,
        nodeType: node.nodeType,
        parentId: node.parentId,
        order: Math.max(1, Math.min(200, Math.round(node.order || 1))),
        title: node.title.trim().slice(0, BLUEPRINT_LIMITS.lessonTitleMax) || 'Elemento',
        description: node.description.trim().slice(0, 600),
        panelType: node.panelType || '',
        content: node.content.trim().slice(0, BLUEPRINT_LIMITS.lessonContentMax),
        resourceUrl: sanitizeVideoUrl(node.resourceUrl),
        dueDate: sanitizeOptionalDate(node.dueDate),
        quizQuestion: hasQuiz ? node.quizQuestion.trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax) : '',
        quizOptions: hasQuiz ? cleanedOptions : [],
        quizCorrectIndex: hasQuiz
          ? Math.max(0, Math.min(cleanedOptions.length - 1, node.quizCorrectIndex))
          : -1,
        examConfigJson: (node.examConfigJson ?? '').slice(0, 50000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createCourseStructureNode(
  courseId: string,
  payload: StructureNodePayload
): Promise<CourseStructureNode> {
  const prefix =
    payload.nodeType === 'phase' ? 'fase' : payload.nodeType === 'activity' ? 'act' : 'pan';
  const nodeId = sanitizeId(`${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`);
  const path = `campus_courses/${courseId}/structure_nodes/${nodeId}`;
  const cleanedOptions = payload.quizOptions
    .map((o) => o.trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.maxQuizOptions);
  const hasQuiz = Boolean(payload.quizQuestion.trim()) && cleanedOptions.length >= 2;

  const docData = {
    courseId,
    nodeType: payload.nodeType,
    parentId: payload.parentId,
    order: Math.max(1, Math.min(200, Math.round(payload.order || 1))),
    title: payload.title.trim().slice(0, BLUEPRINT_LIMITS.lessonTitleMax) || 'Sin título',
    description: payload.description.trim().slice(0, 600),
    panelType: payload.panelType || '',
    content: payload.content.trim().slice(0, BLUEPRINT_LIMITS.lessonContentMax),
    resourceUrl: sanitizeVideoUrl(payload.resourceUrl),
    dueDate: sanitizeOptionalDate(payload.dueDate),
    quizQuestion: hasQuiz ? payload.quizQuestion.trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax) : '',
    quizOptions: hasQuiz ? cleanedOptions : [],
    quizCorrectIndex: hasQuiz
      ? Math.max(0, Math.min(cleanedOptions.length - 1, payload.quizCorrectIndex))
      : -1,
    examConfigJson: (payload.examConfigJson ?? '').slice(0, 50000),
  };

  try {
    await setDoc(doc(db, 'campus_courses', courseId, 'structure_nodes', nodeId), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date();
    return {
      id: nodeId,
      ...docData,
      panelType: docData.panelType as CoursePanelType | '',
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCourseStructureNode(
  courseId: string,
  nodeId: string,
  payload: Omit<StructureNodePayload, 'nodeType' | 'parentId'>
): Promise<void> {
  const path = `campus_courses/${courseId}/structure_nodes/${nodeId}`;
  const cleanedOptions = payload.quizOptions
    .map((o) => o.trim().slice(0, BLUEPRINT_LIMITS.quizOptionMax))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.maxQuizOptions);
  const hasQuiz = Boolean(payload.quizQuestion.trim()) && cleanedOptions.length >= 2;

  try {
    await updateDoc(doc(db, 'campus_courses', courseId, 'structure_nodes', nodeId), {
      order: Math.max(1, Math.min(200, Math.round(payload.order || 1))),
      title: payload.title.trim().slice(0, BLUEPRINT_LIMITS.lessonTitleMax) || 'Sin título',
      description: payload.description.trim().slice(0, 600),
      panelType: payload.panelType || '',
      content: payload.content.trim().slice(0, BLUEPRINT_LIMITS.lessonContentMax),
      resourceUrl: sanitizeVideoUrl(payload.resourceUrl),
      dueDate: sanitizeOptionalDate(payload.dueDate),
      quizQuestion: hasQuiz ? payload.quizQuestion.trim().slice(0, BLUEPRINT_LIMITS.quizQuestionMax) : '',
      quizOptions: hasQuiz ? cleanedOptions : [],
      quizCorrectIndex: hasQuiz
        ? Math.max(0, Math.min(cleanedOptions.length - 1, payload.quizCorrectIndex))
        : -1,
      examConfigJson: (payload.examConfigJson ?? '').slice(0, 50000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCourseStructureNodes(
  courseId: string,
  nodeIds: string[]
): Promise<void> {
  if (nodeIds.length === 0) return;
  const path = `campus_courses/${courseId}/structure_nodes`;
  try {
    const batch = writeBatch(db);
    for (const id of nodeIds) {
      batch.delete(doc(db, 'campus_courses', courseId, 'structure_nodes', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCoursePanelEntries(
  courseId: string,
  viewerUid: string,
  isStaff: boolean
): Promise<CoursePanelEntry[]> {
  const path = `campus_courses/${courseId}/panel_entries`;
  try {
    const colRef = collection(db, 'campus_courses', courseId, 'panel_entries');
    const docs = isStaff
      ? (await getDocs(query(colRef, limit(200)))).docs
      : [
          ...(await getDocs(query(colRef, where('entryType', '==', 'forum_post'), limit(120)))).docs,
          ...(await getDocs(query(colRef, where('authorUid', '==', viewerUid), limit(80)))).docs,
        ];

    const dedup = new Map<string, CoursePanelEntry>();
    for (const d of docs) {
      const data = d.data();
      dedup.set(d.id, {
        id: d.id,
        courseId: String(data.courseId ?? courseId),
        panelId: String(data.panelId ?? ''),
        entryType: data.entryType === 'submission' ? 'submission' : 'forum_post',
        authorUid: String(data.authorUid ?? ''),
        authorName: String(data.authorName ?? ''),
        authorCedula: String(data.authorCedula ?? ''),
        authorRole:
          data.authorRole === 'admin'
            ? 'admin'
            : data.authorRole === 'teacher'
            ? 'teacher'
            : 'student',
        content: String(data.content ?? ''),
        attachmentUrl: String(data.attachmentUrl ?? ''),
        ...(typeof data.gradeScore === 'number' ? { gradeScore: data.gradeScore } : {}),
        ...(typeof data.gradeFeedback === 'string' && data.gradeFeedback.trim()
          ? { gradeFeedback: data.gradeFeedback }
          : {}),
        ...(typeof data.gradedByName === 'string' && data.gradedByName.trim()
          ? { gradedByName: data.gradedByName }
          : {}),
        ...(typeof data.gradedAtIso === 'string' && data.gradedAtIso.trim()
          ? { gradedAtIso: data.gradedAtIso }
          : {}),
        createdAt: toDate(data.createdAt),
      });
    }
    return Array.from(dedup.values()).sort(
      (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCoursePanelEntry(params: {
  courseId: string;
  panelId: string;
  entryType: 'forum_post' | 'submission';
  author: CampusUserProfile;
  content: string;
  attachmentUrl: string;
}): Promise<CoursePanelEntry> {
  const entryId = sanitizeId(`ent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`);
  const path = `campus_courses/${params.courseId}/panel_entries/${entryId}`;
  const docData = {
    courseId: params.courseId,
    panelId: params.panelId,
    entryType: params.entryType,
    authorUid: params.author.uid,
    authorName: params.author.displayName.slice(0, BLUEPRINT_LIMITS.displayNameMax),
    authorCedula: params.author.cedula,
    authorRole: params.author.role,
    content: params.content.trim().slice(0, 3000),
    attachmentUrl: sanitizeVideoUrl(params.attachmentUrl),
  };

  try {
    await setDoc(doc(db, 'campus_courses', params.courseId, 'panel_entries', entryId), {
      ...docData,
      createdAt: serverTimestamp(),
    });
    const createdEntry: CoursePanelEntry = {
      id: entryId,
      ...docData,
      createdAt: new Date(),
    };
    syncPanelEntryToSql(createdEntry);
    return createdEntry;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCoursePanelEntry(params: {
  courseId: string;
  entryId: string;
  content: string;
  attachmentUrl: string;
}): Promise<void> {
  const path = `campus_courses/${params.courseId}/panel_entries/${params.entryId}`;
  try {
    await updateDoc(doc(db, 'campus_courses', params.courseId, 'panel_entries', params.entryId), {
      content: params.content.trim().slice(0, 3000),
      attachmentUrl: sanitizeVideoUrl(params.attachmentUrl),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function gradeCoursePanelSubmission(params: {
  courseId: string;
  entryId: string;
  gradeScore: number;
  gradeFeedback: string;
  gradedByName: string;
}): Promise<{ gradeScore: number; gradeFeedback: string; gradedByName: string; gradedAtIso: string }> {
  const path = `campus_courses/${params.courseId}/panel_entries/${params.entryId}`;
  const safeScore = Math.max(0, Math.min(100, Math.round((Number(params.gradeScore) || 0) * 100) / 100));
  const safeFeedback = params.gradeFeedback.trim().slice(0, 1500);
  const safeGrader = params.gradedByName.trim().slice(0, 160) || 'Docente';
  const gradedAtIso = new Date().toISOString().slice(0, 40);
  try {
    await updateDoc(doc(db, 'campus_courses', params.courseId, 'panel_entries', params.entryId), {
      gradeScore: safeScore,
      gradeFeedback: safeFeedback,
      gradedByName: safeGrader,
      gradedAtIso,
    });
    const graded = {
      gradeScore: safeScore,
      gradeFeedback: safeFeedback,
      gradedByName: safeGrader,
      gradedAtIso,
    };
    syncPanelEntryGradeToSql({
      courseId: params.courseId,
      entryId: params.entryId,
      ...graded,
    });
    return graded;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createStaffGradedPanelEntry(params: {
  courseId: string;
  panelId: string;
  studentUid: string;
  studentName: string;
  studentCedula: string;
  gradeScore: number;
  gradeFeedback: string;
  gradedByName: string;
}): Promise<CoursePanelEntry> {
  const entryId = sanitizeId(`grd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`);
  const path = `campus_courses/${params.courseId}/panel_entries/${entryId}`;
  const digitsCedula = params.studentCedula.replace(/\D/g, '').slice(0, 15);
  const safeCedula = digitsCedula.length >= 5 ? digitsCedula : '00000';
  const safeScore = Math.max(0, Math.min(100, Math.round((Number(params.gradeScore) || 0) * 100) / 100));
  const safeFeedback = params.gradeFeedback.trim().slice(0, 1500);
  const safeGrader = params.gradedByName.trim().slice(0, 160) || 'Docente';
  const gradedAtIso = new Date().toISOString().slice(0, 40);

  const docData = {
    courseId: params.courseId,
    panelId: params.panelId,
    entryType: 'submission' as const,
    authorUid: params.studentUid,
    authorName: (params.studentName.trim() || 'Estudiante').slice(0, BLUEPRINT_LIMITS.displayNameMax),
    authorCedula: safeCedula,
    authorRole: 'student' as const,
    content: 'Calificación registrada por el docente.',
    attachmentUrl: '',
    gradeScore: safeScore,
    gradeFeedback: safeFeedback,
    gradedByName: safeGrader,
    gradedAtIso,
  };

  try {
    await setDoc(doc(db, 'campus_courses', params.courseId, 'panel_entries', entryId), {
      ...docData,
      createdAt: serverTimestamp(),
    });
    const createdEntry: CoursePanelEntry = {
      id: entryId,
      ...docData,
      createdAt: new Date(),
    };
    syncPanelEntryToSql(createdEntry);
    return createdEntry;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCoursePanelEntry(courseId: string, entryId: string): Promise<void> {
  const path = `campus_courses/${courseId}/panel_entries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'campus_courses', courseId, 'panel_entries', entryId));
    deletePanelEntryFromSql(courseId, entryId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface SharedApiConfig {
  apiBaseUrl: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: Date | null;
}

export async function fetchSharedApiConfig(): Promise<SharedApiConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'campus_settings', 'api_config'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      apiBaseUrl: typeof data.apiBaseUrl === 'string' ? data.apiBaseUrl.trim().slice(0, 240) : '',
      updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : '',
      updatedByName: typeof data.updatedByName === 'string' ? data.updatedByName : '',
      updatedAt: toDate(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function saveSharedApiConfig(params: {
  apiBaseUrl: string;
  updatedByUid: string;
  updatedByName: string;
}): Promise<void> {
  const path = 'campus_settings/api_config';
  const cleanUrl = params.apiBaseUrl.trim().slice(0, 240);
  if (cleanUrl && !/^https:\/\/.+/.test(cleanUrl)) {
    throw new Error('La URL del servidor API debe comenzar con https://');
  }
  try {
    await setDoc(doc(db, 'campus_settings', 'api_config'), {
      apiBaseUrl: cleanUrl,
      updatedByUid: params.updatedByUid.slice(0, 128),
      updatedByName: (params.updatedByName.trim() || 'Administrador').slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface FirestoreCollectionStat {
  tableName: string;
  label: string;
  rowCount: number;
  totalBytes: number;
}

export interface FirestoreStorageStatus {
  connected: boolean;
  databaseId: string;
  projectId: string;
  latencyMs: number;
  checkedAtIso: string;
  storage: {
    usedBytes: number;
    limitBytes: number;
    percentUsed: number;
  };
  totalDocuments: number;
  tables: FirestoreCollectionStat[];
  error?: string;
}

const FIRESTORE_SPARK_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GiB free tier
const DOC_METADATA_OVERHEAD_BYTES = 128;

function measureFirestoreValueBytes(value: unknown, encoder: TextEncoder): number {
  if (value === null || value === undefined) return 1;
  if (typeof value === 'boolean') return 1;
  if (typeof value === 'number') return 8;
  if (typeof value === 'string') return encoder.encode(value).length + 1;
  if (value instanceof Timestamp || value instanceof Date) return 8;
  if (Array.isArray(value)) {
    let total = 4;
    for (const item of value) {
      total += measureFirestoreValueBytes(item, encoder);
    }
    return total;
  }
  if (typeof value === 'object') {
    let total = 4;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      total += encoder.encode(k).length + 1 + measureFirestoreValueBytes(v, encoder);
    }
    return total;
  }
  return 8;
}

function measureFirestoreDocBytes(
  docId: string,
  data: Record<string, unknown>,
  encoder: TextEncoder
): number {
  return (
    DOC_METADATA_OVERHEAD_BYTES +
    encoder.encode(docId).length +
    measureFirestoreValueBytes(data, encoder)
  );
}

async function measureTopCollection(
  collectionName: string,
  label: string,
  encoder: TextEncoder,
  sampleLimit = 200
): Promise<{ stat: FirestoreCollectionStat; docIds: string[] }> {
  const colRef = collection(db, collectionName);
  const [countSnap, docsSnap] = await Promise.all([
    getCountFromServer(colRef),
    getDocs(query(colRef, limit(sampleLimit))),
  ]);
  const totalCount = countSnap.data().count;
  let sampleBytes = 0;
  const docIds: string[] = [];
  for (const d of docsSnap.docs) {
    docIds.push(d.id);
    sampleBytes += measureFirestoreDocBytes(d.id, d.data() as Record<string, unknown>, encoder);
  }
  const estimatedTotalBytes =
    docsSnap.size > 0 && totalCount > docsSnap.size
      ? Math.round((sampleBytes / docsSnap.size) * totalCount)
      : sampleBytes;

  return {
    stat: {
      tableName: collectionName,
      label,
      rowCount: totalCount,
      totalBytes: estimatedTotalBytes,
    },
    docIds,
  };
}

export async function fetchFirestoreStorageStatus(): Promise<FirestoreStorageStatus> {
  const start = Date.now();
  const encoder = new TextEncoder();

  try {
    const [usersRes, coursesRes, enrollmentsRes, notesRes, auditRes] = await Promise.all([
      measureTopCollection('campus_users', 'Usuarios del campus (estudiantes, docentes y admins)', encoder),
      measureTopCollection('campus_courses', 'Cursos y plantillas', encoder, 100),
      measureTopCollection('campus_enrollments', 'Matrículas y progreso académico', encoder),
      measureTopCollection('campus_teacher_notes', 'Notas privadas docentes', encoder),
      measureTopCollection('campus_teacher_audit_logs', 'Bitácora de auditoría', encoder),
    ]);

    // Measure course subcollections (phases/activities/panels and submissions/grades/forum)
    let structureCount = 0;
    let structureBytes = 0;
    let entriesCount = 0;
    let entriesBytes = 0;

    const courseIdsToScan = coursesRes.docIds.slice(0, 50);
    await Promise.all(
      courseIdsToScan.map(async (courseId) => {
        try {
          const nodesRef = collection(db, 'campus_courses', courseId, 'structure_nodes');
          const entriesRef = collection(db, 'campus_courses', courseId, 'panel_entries');
          const [nodesCountSnap, nodesDocsSnap, entriesCountSnap, entriesDocsSnap] =
            await Promise.all([
              getCountFromServer(nodesRef),
              getDocs(query(nodesRef, limit(150))),
              getCountFromServer(entriesRef),
              getDocs(query(entriesRef, limit(150))),
            ]);

          const nCount = nodesCountSnap.data().count;
          let nSampleBytes = 0;
          for (const d of nodesDocsSnap.docs) {
            nSampleBytes += measureFirestoreDocBytes(
              d.id,
              d.data() as Record<string, unknown>,
              encoder
            );
          }
          structureCount += nCount;
          structureBytes +=
            nodesDocsSnap.size > 0 && nCount > nodesDocsSnap.size
              ? Math.round((nSampleBytes / nodesDocsSnap.size) * nCount)
              : nSampleBytes;

          const eCount = entriesCountSnap.data().count;
          let eSampleBytes = 0;
          for (const d of entriesDocsSnap.docs) {
            eSampleBytes += measureFirestoreDocBytes(
              d.id,
              d.data() as Record<string, unknown>,
              encoder
            );
          }
          entriesCount += eCount;
          entriesBytes +=
            entriesDocsSnap.size > 0 && eCount > entriesDocsSnap.size
              ? Math.round((eSampleBytes / entriesDocsSnap.size) * eCount)
              : eSampleBytes;
        } catch {
          // Ignore single course subcollection read failure
        }
      })
    );

    const tables: FirestoreCollectionStat[] = [
      usersRes.stat,
      coursesRes.stat,
      {
        tableName: 'course_structure_nodes',
        label: 'Fases, actividades, guías y exámenes',
        rowCount: structureCount,
        totalBytes: structureBytes,
      },
      {
        tableName: 'course_panel_entries',
        label: 'Entregas, calificaciones y aportes de foro',
        rowCount: entriesCount,
        totalBytes: entriesBytes,
      },
      enrollmentsRes.stat,
      notesRes.stat,
      auditRes.stat,
    ];

    const usedBytes = tables.reduce((sum, t) => sum + t.totalBytes, 0);
    const totalDocuments = tables.reduce((sum, t) => sum + t.rowCount, 0);
    const percentUsed =
      Math.round((usedBytes / FIRESTORE_SPARK_LIMIT_BYTES) * 10000) / 100;

    return {
      connected: true,
      databaseId: FIREBASE_DATABASE_ID,
      projectId: FIREBASE_PROJECT_ID,
      latencyMs: Math.max(1, Date.now() - start),
      checkedAtIso: new Date().toISOString(),
      storage: {
        usedBytes,
        limitBytes: FIRESTORE_SPARK_LIMIT_BYTES,
        percentUsed,
      },
      totalDocuments,
      tables,
    };
  } catch (err) {
    return {
      connected: false,
      databaseId: FIREBASE_DATABASE_ID,
      projectId: FIREBASE_PROJECT_ID,
      latencyMs: Math.max(1, Date.now() - start),
      checkedAtIso: new Date().toISOString(),
      storage: {
        usedBytes: 0,
        limitBytes: FIRESTORE_SPARK_LIMIT_BYTES,
        percentUsed: 0,
      },
      totalDocuments: 0,
      tables: [],
      error:
        err instanceof Error
          ? err.message
          : 'No fue posible consultar el almacenamiento en Firebase Firestore.',
    };
  }
}



