import { isJsonResponse } from './apiBase';
import { FIREBASE_DATABASE_ID, FIREBASE_PROJECT_ID } from './firebase';
import { authFetch, hydrateCampusUser, type SerializedCampusUser } from './sqlSync';
import type {
  AccountStatus,
  AuditTargetType,
  CampusCourse,
  CampusEnrollment,
  CampusLesson,
  CampusUserProfile,
  CourseCategory,
  CourseLevel,
  CourseNodeType,
  CoursePanelEntry,
  CoursePanelType,
  CourseStructureNode,
  TeacherAuditLog,
  TeacherSectionId,
  TeacherStudentNote,
} from './types';

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await authFetch(url, init);
  if (!isJsonResponse(response)) {
    throw new Error(`El servidor API no respondió correctamente (HTTP ${response.status}).`);
  }
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error || `Error HTTP ${response.status} al comunicarse con el campus.`);
  }
  return payload;
}

function hydrateCourse(raw: Record<string, unknown>): CampusCourse {
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? ''),
    slug: String(raw.slug ?? ''),
    category: (raw.category as CourseCategory) || 'Tecnología',
    level: (raw.level as CourseLevel) || 'Básico',
    duration: String(raw.duration ?? ''),
    instructorName: String(raw.instructorName ?? ''),
    priceLabel: String(raw.priceLabel ?? ''),
    summary: String(raw.summary ?? ''),
    description: String(raw.description ?? ''),
    coverImage: String(raw.coverImage ?? ''),
    lessonCount: Number(raw.lessonCount ?? 0),
    isPublished: Boolean(raw.isPublished),
    startDate: String(raw.startDate ?? ''),
    endDate: String(raw.endDate ?? ''),
    createdBy: String(raw.createdBy ?? ''),
    createdAt: toDate(raw.createdAt),
    updatedAt: toDate(raw.updatedAt),
  };
}

function hydrateLesson(raw: Record<string, unknown>): CampusLesson {
  return {
    id: String(raw.id ?? ''),
    courseId: String(raw.courseId ?? ''),
    order: Number(raw.order ?? 1),
    title: String(raw.title ?? ''),
    moduleTitle: String(raw.moduleTitle ?? 'Módulo 1'),
    durationMinutes: Number(raw.durationMinutes ?? 15),
    content: String(raw.content ?? ''),
    videoUrl: String(raw.videoUrl ?? ''),
    quizQuestion: String(raw.quizQuestion ?? ''),
    quizOptions: Array.isArray(raw.quizOptions) ? raw.quizOptions.map(String) : [],
    quizCorrectIndex: Number(raw.quizCorrectIndex ?? -1),
    createdAt: toDate(raw.createdAt),
    updatedAt: toDate(raw.updatedAt),
  };
}

function hydrateStructureNode(raw: Record<string, unknown>): CourseStructureNode {
  return {
    id: String(raw.id ?? ''),
    courseId: String(raw.courseId ?? ''),
    nodeType: (raw.nodeType as CourseNodeType) || 'panel',
    parentId: String(raw.parentId ?? ''),
    order: Number(raw.order ?? 1),
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    panelType: (raw.panelType as CoursePanelType | '') || '',
    content: String(raw.content ?? ''),
    resourceUrl: String(raw.resourceUrl ?? ''),
    dueDate: String(raw.dueDate ?? ''),
    quizQuestion: String(raw.quizQuestion ?? ''),
    quizOptions: Array.isArray(raw.quizOptions) ? raw.quizOptions.map(String) : [],
    quizCorrectIndex: Number(raw.quizCorrectIndex ?? -1),
    ...(typeof raw.examConfigJson === 'string' && raw.examConfigJson
      ? { examConfigJson: raw.examConfigJson }
      : {}),
    createdAt: toDate(raw.createdAt),
    updatedAt: toDate(raw.updatedAt),
  };
}

function hydratePanelEntry(raw: Record<string, unknown>): CoursePanelEntry {
  return {
    id: String(raw.id ?? ''),
    courseId: String(raw.courseId ?? ''),
    panelId: String(raw.panelId ?? ''),
    entryType: raw.entryType === 'forum_post' ? 'forum_post' : 'submission',
    authorUid: String(raw.authorUid ?? ''),
    authorName: String(raw.authorName ?? ''),
    authorCedula: String(raw.authorCedula ?? ''),
    authorRole:
      raw.authorRole === 'admin' || raw.authorRole === 'teacher' ? raw.authorRole : 'student',
    content: String(raw.content ?? ''),
    attachmentUrl: String(raw.attachmentUrl ?? ''),
    ...(typeof raw.gradeScore === 'number' ? { gradeScore: raw.gradeScore } : {}),
    ...(typeof raw.gradeFeedback === 'string' ? { gradeFeedback: raw.gradeFeedback } : {}),
    ...(typeof raw.gradedByName === 'string' ? { gradedByName: raw.gradedByName } : {}),
    ...(typeof raw.gradedAtIso === 'string' ? { gradedAtIso: raw.gradedAtIso } : {}),
    createdAt: toDate(raw.createdAt),
  };
}

function hydrateEnrollment(raw: Record<string, unknown>): CampusEnrollment {
  return {
    id: String(raw.id ?? ''),
    userId: String(raw.userId ?? ''),
    userCedula: String(raw.userCedula ?? ''),
    userName: String(raw.userName ?? ''),
    userEmail: String(raw.userEmail ?? ''),
    courseId: String(raw.courseId ?? ''),
    courseTitle: String(raw.courseTitle ?? ''),
    paymentReference: String(raw.paymentReference ?? ''),
    status: raw.status === 'completed' ? 'completed' : 'active',
    completedLessonIds: Array.isArray(raw.completedLessonIds)
      ? raw.completedLessonIds.map(String)
      : [],
    progressPercent: Number(raw.progressPercent ?? 0),
    enrolledAt: toDate(raw.enrolledAt),
    updatedAt: toDate(raw.updatedAt),
  };
}

function hydrateTeacherNote(raw: Record<string, unknown>): TeacherStudentNote {
  return {
    id: String(raw.id ?? ''),
    studentId: String(raw.studentId ?? ''),
    studentCedula: String(raw.studentCedula ?? ''),
    studentName: String(raw.studentName ?? ''),
    authorUid: String(raw.authorUid ?? ''),
    authorName: String(raw.authorName ?? ''),
    authorCedula: String(raw.authorCedula ?? ''),
    content: String(raw.content ?? ''),
    createdAt: toDate(raw.createdAt),
  };
}

function hydrateAuditLog(raw: Record<string, unknown>): TeacherAuditLog {
  return {
    id: String(raw.id ?? ''),
    actorUid: String(raw.actorUid ?? ''),
    actorName: String(raw.actorName ?? ''),
    actorCedula: String(raw.actorCedula ?? ''),
    actorRole: raw.actorRole === 'admin' ? 'admin' : 'teacher',
    action: String(raw.action ?? ''),
    targetType: (raw.targetType as AuditTargetType) || 'course',
    targetName: String(raw.targetName ?? ''),
    details: String(raw.details ?? ''),
    ipAddress: String(raw.ipAddress ?? ''),
    deviceInfo: String(raw.deviceInfo ?? ''),
    createdAt: toDate(raw.createdAt),
  };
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

export async function updateOwnUserProfile(
  _uid: string,
  updates: {
    displayName: string;
    phone: string;
    contactEmail: string;
    program: string;
    bio: string;
  }
): Promise<void> {
  await apiJson('/api/campus/me/profile', {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function updateOwnUserPhone(_uid: string, phone: string): Promise<void> {
  await apiJson('/api/campus/me/profile', {
    method: 'PATCH',
    body: JSON.stringify({ phone }),
  });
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
  await apiJson(`/api/campus/users/${encodeURIComponent(studentId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function updateUserAccountStatus(
  userId: string,
  accountStatus: AccountStatus
): Promise<void> {
  await apiJson(`/api/campus/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: accountStatus }),
  });
}

export async function deleteCampusUserAdmin(userId: string): Promise<void> {
  await apiJson(`/api/campus/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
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

export async function createTeacherAccountAdmin(
  payload: CreateTeacherPayload
): Promise<CampusUserProfile> {
  const data = await apiJson<{ user: SerializedCampusUser }>('/api/campus/users/teacher', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return hydrateCampusUser(data.user);
}

export async function updateTeacherAccessAdmin(
  userId: string,
  payload: TeacherAccessPayload
): Promise<void> {
  await apiJson(`/api/campus/users/${encodeURIComponent(userId)}/teacher-access`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function listCampusUsers(): Promise<CampusUserProfile[]> {
  const data = await apiJson<{ users: SerializedCampusUser[] }>('/api/campus/users', {
    method: 'GET',
  });
  return (data.users || []).map(hydrateCampusUser);
}

export async function listCourses(isAdminOrStaff: boolean): Promise<CampusCourse[]> {
  const data = await apiJson<{ courses: Record<string, unknown>[] }>(
    `/api/campus/courses?all=${isAdminOrStaff ? 'true' : 'false'}`,
    { method: 'GET' }
  );
  return (data.courses || []).map(hydrateCourse);
}

export async function listCourseLessons(courseId: string): Promise<CampusLesson[]> {
  const data = await apiJson<{ lessons: Record<string, unknown>[] }>(
    `/api/campus/courses/${encodeURIComponent(courseId)}/lessons`,
    { method: 'GET' }
  );
  return (data.lessons || []).map(hydrateLesson);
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

export async function createCourse(
  _adminUid: string,
  payload: CourseFormPayload,
  initialLesson?: LessonFormPayload
): Promise<string> {
  const data = await apiJson<{ courseId: string }>('/api/campus/courses', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      lessons: initialLesson ? [initialLesson] : [],
    }),
  });
  return data.courseId;
}

export async function updateCourse(
  courseId: string,
  payload: CourseFormPayload,
  lessonCount: number
): Promise<void> {
  await apiJson(`/api/campus/courses/${encodeURIComponent(courseId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ ...payload, lessonCount }),
  });
}

export async function publishTemplateAsActiveCourse(params: {
  ownerUid: string;
  template: CampusCourse;
  startDate: string;
  endDate: string;
}): Promise<string> {
  const data = await apiJson<{ courseId: string }>(
    `/api/campus/courses/${encodeURIComponent(params.template.id)}/publish`,
    {
      method: 'POST',
      body: JSON.stringify({
        title: params.template.title,
        instructorName: params.template.instructorName,
        startDate: params.startDate,
        endDate: params.endDate,
      }),
    }
  );
  return data.courseId;
}

export async function updateLessonInCourse(
  courseId: string,
  lessonId: string,
  payload: LessonFormPayload
): Promise<void> {
  await apiJson(
    `/api/campus/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export async function addLessonToCourse(
  courseId: string,
  payload: LessonFormPayload,
  _currentLessonCount: number
): Promise<void> {
  await apiJson(`/api/campus/courses/${encodeURIComponent(courseId)}/lessons`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteLessonFromCourse(
  courseId: string,
  lessonId: string,
  _currentLessonCount: number
): Promise<void> {
  await apiJson(
    `/api/campus/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteCourse(courseId: string): Promise<void> {
  await apiJson(`/api/campus/courses/${encodeURIComponent(courseId)}`, {
    method: 'DELETE',
  });
}

export async function listUserEnrollments(_uid: string): Promise<CampusEnrollment[]> {
  const data = await apiJson<{ enrollments: Record<string, unknown>[] }>(
    '/api/campus/enrollments/me',
    { method: 'GET' }
  );
  return (data.enrollments || []).map(hydrateEnrollment);
}

export async function listAllEnrollments(): Promise<CampusEnrollment[]> {
  const data = await apiJson<{ enrollments: Record<string, unknown>[] }>('/api/campus/enrollments', {
    method: 'GET',
  });
  return (data.enrollments || []).map(hydrateEnrollment);
}

export async function assignStudentToCourse(params: {
  student: CampusUserProfile;
  course: CampusCourse;
  paymentReference: string;
}): Promise<CampusEnrollment> {
  const data = await apiJson<{ enrollment: Record<string, unknown> }>('/api/campus/enrollments', {
    method: 'POST',
    body: JSON.stringify({
      userId: params.student.uid,
      courseId: params.course.id,
      paymentReference: params.paymentReference,
    }),
  });
  return hydrateEnrollment(data.enrollment);
}

export async function markLessonCompleted(params: {
  enrollment: CampusEnrollment;
  lessonId: string;
  totalLessons: number;
}): Promise<CampusEnrollment> {
  const nextCompleted = Array.from(
    new Set([...params.enrollment.completedLessonIds, params.lessonId])
  );
  const progressPercent =
    params.totalLessons > 0
      ? Math.min(100, Math.round((nextCompleted.length / params.totalLessons) * 100))
      : 100;
  const data = await apiJson<{ enrollment: Record<string, unknown> }>(
    `/api/campus/enrollments/${encodeURIComponent(params.enrollment.id)}/progress`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        completedLessonIds: nextCompleted,
        progressPercent,
      }),
    }
  );
  return hydrateEnrollment(data.enrollment);
}

export async function syncEnrollmentReadBlocks(params: {
  enrollment: CampusEnrollment;
  completedIds: string[];
  progressPercent: number;
}): Promise<CampusEnrollment> {
  const data = await apiJson<{ enrollment: Record<string, unknown> }>(
    `/api/campus/enrollments/${encodeURIComponent(params.enrollment.id)}/progress`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        completedLessonIds: params.completedIds,
        progressPercent: params.progressPercent,
      }),
    }
  );
  return hydrateEnrollment(data.enrollment);
}

export async function deleteEnrollmentAdmin(enrollmentId: string): Promise<void> {
  await apiJson(`/api/campus/enrollments/${encodeURIComponent(enrollmentId)}`, {
    method: 'DELETE',
  });
}

export async function listTeacherNotes(): Promise<TeacherStudentNote[]> {
  const data = await apiJson<{ notes: Record<string, unknown>[] }>('/api/campus/teacher-notes', {
    method: 'GET',
  });
  return (data.notes || []).map(hydrateTeacherNote);
}

export async function createTeacherNote(params: {
  student: CampusUserProfile;
  author: CampusUserProfile;
  content: string;
}): Promise<TeacherStudentNote> {
  const data = await apiJson<{ note: Record<string, unknown> }>('/api/campus/teacher-notes', {
    method: 'POST',
    body: JSON.stringify({
      studentId: params.student.uid,
      studentCedula: params.student.cedula,
      studentName: params.student.displayName,
      content: params.content,
    }),
  });
  return hydrateTeacherNote(data.note);
}

export async function deleteTeacherNote(noteId: string): Promise<void> {
  await apiJson(`/api/campus/teacher-notes/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
  });
}

export async function listTeacherAuditLogs(): Promise<TeacherAuditLog[]> {
  const data = await apiJson<{ logs: Record<string, unknown>[] }>('/api/campus/audit-logs', {
    method: 'GET',
  });
  return (data.logs || []).map(hydrateAuditLog);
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
  const data = await apiJson<{ log: Record<string, unknown> }>('/api/campus/audit-logs', {
    method: 'POST',
    body: JSON.stringify({
      action: params.action,
      targetType: params.targetType,
      targetName: params.targetName,
      details: params.details,
      ipAddress: params.ipAddress,
      deviceInfo: params.deviceInfo,
    }),
  });
  return hydrateAuditLog(data.log);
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
  const data = await apiJson<{ nodes: Record<string, unknown>[] }>(
    `/api/campus/courses/${encodeURIComponent(courseId)}/structure-nodes`,
    { method: 'GET' }
  );
  return (data.nodes || []).map(hydrateStructureNode);
}

export async function seedCourseStructureNodes(
  courseId: string,
  nodes: CourseStructureNode[]
): Promise<void> {
  await apiJson(`/api/campus/courses/${encodeURIComponent(courseId)}/structure-nodes/seed`, {
    method: 'POST',
    body: JSON.stringify({ nodes }),
  });
}

export async function createCourseStructureNode(
  courseId: string,
  payload: StructureNodePayload
): Promise<CourseStructureNode> {
  const data = await apiJson<{ node: Record<string, unknown> }>(
    `/api/campus/courses/${encodeURIComponent(courseId)}/structure-nodes`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return hydrateStructureNode(data.node);
}

export async function updateCourseStructureNode(
  courseId: string,
  nodeId: string,
  payload: Omit<StructureNodePayload, 'nodeType' | 'parentId'>
): Promise<void> {
  await apiJson(
    `/api/campus/courses/${encodeURIComponent(courseId)}/structure-nodes/${encodeURIComponent(nodeId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteCourseStructureNodes(
  courseId: string,
  nodeIds: string[]
): Promise<void> {
  if (nodeIds.length === 0) return;
  await apiJson(`/api/campus/courses/${encodeURIComponent(courseId)}/structure-nodes/delete`, {
    method: 'POST',
    body: JSON.stringify({ nodeIds }),
  });
}

export async function listCoursePanelEntries(
  courseId: string,
  _viewerUid: string,
  _isStaff: boolean
): Promise<CoursePanelEntry[]> {
  const data = await apiJson<{ entries: Record<string, unknown>[] }>(
    `/api/campus/courses/${encodeURIComponent(courseId)}/panel-entries`,
    { method: 'GET' }
  );
  return (data.entries || []).map(hydratePanelEntry);
}

export async function createCoursePanelEntry(params: {
  courseId: string;
  panelId: string;
  entryType: 'forum_post' | 'submission';
  author: CampusUserProfile;
  content: string;
  attachmentUrl: string;
}): Promise<CoursePanelEntry> {
  const data = await apiJson<{ entry: Record<string, unknown> }>(
    `/api/campus/courses/${encodeURIComponent(params.courseId)}/panel-entries`,
    {
      method: 'POST',
      body: JSON.stringify({
        panelId: params.panelId,
        entryType: params.entryType,
        content: params.content,
        attachmentUrl: params.attachmentUrl,
      }),
    }
  );
  return hydratePanelEntry(data.entry);
}

export async function updateCoursePanelEntry(params: {
  courseId: string;
  entryId: string;
  content: string;
  attachmentUrl: string;
}): Promise<void> {
  await apiJson(
    `/api/campus/courses/${encodeURIComponent(params.courseId)}/panel-entries/${encodeURIComponent(params.entryId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        content: params.content,
        attachmentUrl: params.attachmentUrl,
      }),
    }
  );
}

export async function gradeCoursePanelSubmission(params: {
  courseId: string;
  entryId: string;
  gradeScore: number;
  gradeFeedback: string;
  gradedByName: string;
}): Promise<{
  gradeScore: number;
  gradeFeedback: string;
  gradedByName: string;
  gradedAtIso: string;
}> {
  const data = await apiJson<{ entry: Record<string, unknown> }>(
    `/api/campus/courses/${encodeURIComponent(params.courseId)}/panel-entries/${encodeURIComponent(params.entryId)}/grade`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        gradeScore: params.gradeScore,
        gradeFeedback: params.gradeFeedback,
        gradedByName: params.gradedByName,
      }),
    }
  );
  return {
    gradeScore: Number(data.entry.gradeScore ?? params.gradeScore),
    gradeFeedback: String(data.entry.gradeFeedback ?? params.gradeFeedback),
    gradedByName: String(data.entry.gradedByName ?? params.gradedByName),
    gradedAtIso: String(data.entry.gradedAtIso ?? new Date().toISOString()),
  };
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
  const data = await apiJson<{ entry: Record<string, unknown> }>(
    `/api/campus/courses/${encodeURIComponent(params.courseId)}/panel-entries/staff-graded`,
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );
  return hydratePanelEntry(data.entry);
}

export async function deleteCoursePanelEntry(courseId: string, entryId: string): Promise<void> {
  await apiJson(
    `/api/campus/courses/${encodeURIComponent(courseId)}/panel-entries/${encodeURIComponent(entryId)}`,
    { method: 'DELETE' }
  );
}

export interface SharedApiConfig {
  apiBaseUrl: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: Date | null;
}

export async function fetchSharedApiConfig(): Promise<SharedApiConfig | null> {
  return null;
}

export async function saveSharedApiConfig(_params: {
  apiBaseUrl: string;
  updatedByUid: string;
  updatedByName: string;
}): Promise<void> {
  // Stored locally via apiBase helper in code-login mode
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

export async function fetchFirestoreStorageStatus(): Promise<FirestoreStorageStatus> {
  return {
    connected: false,
    databaseId: FIREBASE_DATABASE_ID,
    projectId: FIREBASE_PROJECT_ID,
    latencyMs: 0,
    checkedAtIso: new Date().toISOString(),
    storage: {
      usedBytes: 0,
      limitBytes: 1024 * 1024 * 1024,
      percentUsed: 0,
    },
    totalDocuments: 0,
    tables: [],
    error: 'Modo de acceso por código activo (base de datos principal: Cloud SQL PostgreSQL).',
  };
}
