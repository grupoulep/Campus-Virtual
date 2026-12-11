import { isJsonResponse, resolveApiUrl } from './apiBase';
import { reportPlatformError } from './errorTracker';
import { auth } from './firebase';
import type {
  CampusCourse,
  CampusEnrollment,
  CampusUserProfile,
  CoursePanelEntry,
  CourseStructureNode,
  TeacherAuditLog,
  TeacherStudentNote,
} from './types';

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const targetUrl = input.startsWith('/api/') ? resolveApiUrl(input) : input;
  return fetch(targetUrl, { ...init, headers });
}

async function postSql(url: string, body: unknown, method: 'POST' | 'PATCH' | 'DELETE' = 'POST') {
  try {
    if (!auth.currentUser) return;
    const response = await authFetch(url, {
      method,
      body: method === 'DELETE' ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      // En despliegue estático (GitHub Pages sin backend remoto), /api/* responde 404/405 HTML
      if ((response.status === 404 || response.status === 405) && !isJsonResponse(response)) {
        return;
      }
      let detail = `HTTP ${response.status}`;
      try {
        if (isJsonResponse(response)) {
          const errBody = (await response.json()) as { error?: string };
          if (errBody?.error) detail = `${detail}: ${errBody.error}`;
        }
      } catch {
        // Ignore JSON parse errors
      }
      reportPlatformError({
        source: `Sincronización Cloud SQL (${method})`,
        message: detail,
        category: 'sql',
        path: url,
      });
    }
  } catch (error) {
    console.error(`Cloud SQL sync error (${method} ${url}):`, error);
    reportPlatformError({
      source: `Sincronización Cloud SQL (${method})`,
      message: error instanceof Error ? error.message : String(error),
      category: 'sql',
      path: url,
    });
  }
}

export function syncUserToSql(profile: CampusUserProfile): void {
  void postSql('/api/sql/users/sync', {
    cedula: profile.cedula,
    firstName: profile.firstName,
    secondName: profile.secondName,
    firstLastName: profile.firstLastName,
    secondLastName: profile.secondLastName,
    displayName: profile.displayName,
    phone: profile.phone,
    birthDate: profile.birthDate,
    issueDate: profile.issueDate,
    contactEmail: profile.contactEmail,
    photoURL: profile.photoURL,
    role: profile.role,
    accountStatus: profile.accountStatus,
    program: profile.program,
    bio: profile.bio,
  });
}

export function syncCourseToSql(course: CampusCourse): void {
  void postSql('/api/sql/courses', course);
}

export function deleteCourseFromSql(courseId: string): void {
  void postSql(`/api/sql/courses/${encodeURIComponent(courseId)}`, undefined, 'DELETE');
}

export function syncStructureNodeToSql(node: CourseStructureNode): void {
  void postSql(`/api/sql/courses/${encodeURIComponent(node.courseId)}/nodes`, node);
}

export function deleteStructureNodesFromSql(courseId: string, nodeIds: string[]): void {
  if (nodeIds.length === 0) return;
  void postSql(`/api/sql/courses/${encodeURIComponent(courseId)}/nodes/delete`, { nodeIds });
}

export function syncPanelEntryToSql(entry: CoursePanelEntry): void {
  void postSql(`/api/sql/courses/${encodeURIComponent(entry.courseId)}/entries`, entry);
}

export function syncPanelEntryGradeToSql(params: {
  courseId: string;
  entryId: string;
  gradeScore: number;
  gradeFeedback: string;
  gradedByName: string;
  gradedAtIso: string;
}): void {
  void postSql(
    `/api/sql/courses/${encodeURIComponent(params.courseId)}/entries/${encodeURIComponent(params.entryId)}/grade`,
    params,
    'PATCH'
  );
}

export function deletePanelEntryFromSql(courseId: string, entryId: string): void {
  void postSql(
    `/api/sql/courses/${encodeURIComponent(courseId)}/entries/${encodeURIComponent(entryId)}`,
    undefined,
    'DELETE'
  );
}

export function syncEnrollmentToSql(enrollment: CampusEnrollment): void {
  void postSql('/api/sql/enrollments', enrollment);
}

export function syncTeacherNoteToSql(note: TeacherStudentNote): void {
  void postSql('/api/sql/teacher-notes', note);
}

export function syncAuditLogToSql(log: TeacherAuditLog): void {
  void postSql('/api/sql/audit-logs', log);
}

export interface SqlTableStat {
  tableName: string;
  rowCount: number;
  totalBytes: number;
}

export interface SqlSystemStatus {
  connected: boolean;
  checkedAtIso: string;
  latencyMs?: number;
  databaseName?: string;
  serverVersion?: string;
  storage?: {
    usedBytes: number;
    limitBytes: number;
    percentUsed: number;
  };
  connections?: {
    serverActive: number;
    serverTotal: number;
    serverMax: number;
    poolTotal: number;
    poolIdle: number;
    poolWaiting: number;
    poolMax: number;
  };
  tables?: SqlTableStat[];
  error?: string;
}

export async function fetchSqlSystemStatus(): Promise<SqlSystemStatus> {
  const response = await authFetch('/api/sql/status', { method: 'GET' });
  if (!isJsonResponse(response)) {
    return {
      connected: false,
      checkedAtIso: new Date().toISOString(),
      error:
        'El sitio se ejecuta en modo estático (GitHub Pages) sin servidor API SQL configurado en VITE_API_BASE_URL.',
    };
  }
  const payload = (await response.json()) as SqlSystemStatus;
  if (!response.ok) {
    const errorMsg =
      payload.error || `Error HTTP ${response.status} al consultar el estado de SQL.`;
    reportPlatformError({
      source: 'Diagnóstico Cloud SQL',
      message: errorMsg,
      category: 'sql',
      path: '/api/sql/status',
    });
    return {
      ...payload,
      connected: false,
      checkedAtIso: payload.checkedAtIso || new Date().toISOString(),
      error: errorMsg,
    };
  }
  return payload;
}
