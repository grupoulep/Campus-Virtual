import { getApiBaseUrl, isJsonResponse, resolveApiUrl, resolveUploadedAssetUrl } from './apiBase';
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
  maintenanceActive?: boolean;
  maintenanceThresholdPercent?: number;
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

export interface SqlCapacityState {
  maintenanceActive: boolean;
  thresholdPercent: number;
  checkedAtIso: string;
}

export async function fetchSqlCapacityState(): Promise<SqlCapacityState> {
  try {
    const response = await fetch(resolveApiUrl('/api/sql/capacity'), {
      method: 'GET',
      cache: 'no-store',
    });
    if (!response.ok || !isJsonResponse(response)) {
      return {
        maintenanceActive: false,
        thresholdPercent: 85,
        checkedAtIso: new Date().toISOString(),
      };
    }
    const payload = (await response.json()) as Partial<SqlCapacityState>;
    return {
      maintenanceActive: Boolean(payload.maintenanceActive),
      thresholdPercent: typeof payload.thresholdPercent === 'number' ? payload.thresholdPercent : 85,
      checkedAtIso: payload.checkedAtIso || new Date().toISOString(),
    };
  } catch {
    return {
      maintenanceActive: false,
      thresholdPercent: 85,
      checkedAtIso: new Date().toISOString(),
    };
  }
}

export async function fetchSqlSystemStatus(): Promise<SqlSystemStatus> {
  const response = await authFetch('/api/sql/status', { method: 'GET' });
  if (!isJsonResponse(response)) {
    const activeBase = getApiBaseUrl();
    return {
      connected: false,
      checkedAtIso: new Date().toISOString(),
      error: activeBase
        ? `El servidor API configurado (${activeBase}) no respondió con datos SQL (HTTP ${response.status}). Verifica que esté publicado y activo.`
        : 'El sitio se ejecuta en modo estático (GitHub Pages) sin un servidor API SQL activo conectado.',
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

export async function uploadCourseCoverImage(
  dataUrl: string
): Promise<{ url?: string; error?: string }> {
  try {
    const response = await authFetch('/api/uploads/course-cover', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    });
    if (!isJsonResponse(response)) {
      return {
        error:
          'El servidor de carga no está disponible en este entorno. Usa un enlace HTTPS o una portada institucional.',
      };
    }
    const payload = (await response.json()) as { url?: string; error?: string };
    if (!response.ok || !payload.url) {
      return { error: payload.error || 'No se pudo subir la imagen del curso.' };
    }
    return { url: resolveUploadedAssetUrl(payload.url) };
  } catch {
    return { error: 'Error de conexión al subir la imagen del curso.' };
  }
}
