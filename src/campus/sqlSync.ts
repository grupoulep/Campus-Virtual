import { getApiBaseUrl, isJsonResponse, resolveApiUrl, resolveUploadedAssetUrl } from './apiBase';
import { reportPlatformError } from './errorTracker';
import { auth } from './firebase';
import { getCampusSessionToken } from './sessionStore';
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
  const sessionToken = getCampusSessionToken();
  let token = sessionToken;

  if (!token) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User must be signed in.');
    }
    token = await user.getIdToken();
  }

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
    if (!getCampusSessionToken() && !auth.currentUser) return;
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

export function syncUsersBatchToSql(users: CampusUserProfile[]): void {
  if (users.length === 0) return;
  void postSql('/api/sql/users/sync-batch', {
    users: users.slice(0, 200).map((profile) => ({
      uid: profile.uid,
      email: profile.email,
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
    })),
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

export interface AccountRecoveryRequestResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export interface AccountRecoveryVerifyResult {
  ok: boolean;
  resetToken?: string;
  referenceCode?: string;
  maskedEmail?: string;
  remainingAttempts?: number;
  locked?: boolean;
  message?: string;
  error?: string;
}

export interface AccountRecoveryResetResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export interface SqlRecoveryRequest {
  id: string;
  referenceCode: string;
  uid: string;
  cedula: string;
  displayName: string;
  contactEmail: string;
  attempts: number;
  status: 'code_sent' | 'verified' | 'resolved' | 'expired';
  expiresAt: string;
  verifiedAt: string | null;
  resolvedAt: string | null;
  resolvedByName: string;
  createdAt: string;
}

export async function requestAccountRecovery(params: {
  cedula: string;
}): Promise<AccountRecoveryRequestResult> {
  try {
    const response = await fetch(resolveApiUrl('/api/auth/recovery/request'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cedula: params.cedula,
      }),
    });
    if (!isJsonResponse(response)) {
      return {
        ok: false,
        error:
          'El servidor API de recuperación por correo no está conectado en este entorno. Conecta el servidor API o solicita apoyo en Administración.',
      };
    }
    const payload = (await response.json()) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };
    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        error: payload.error || 'No se pudo enviar el código de verificación por correo.',
      };
    }
    return {
      ok: true,
      message:
        payload.message ||
        'Si los datos coinciden con una cuenta registrada, enviamos un código único de 6 dígitos a tu correo.',
    };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al solicitar el código de recuperación. Intenta nuevamente.',
    };
  }
}

export async function verifyAccountRecoveryCode(params: {
  cedula: string;
  code: string;
}): Promise<AccountRecoveryVerifyResult> {
  try {
    const response = await fetch(resolveApiUrl('/api/auth/recovery/verify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cedula: params.cedula,
        code: params.code,
      }),
    });
    if (!isJsonResponse(response)) {
      return {
        ok: false,
        error: 'El servidor API de recuperación no está disponible en este entorno.',
      };
    }
    const payload = (await response.json()) as {
      ok?: boolean;
      resetToken?: string;
      referenceCode?: string;
      maskedEmail?: string;
      remainingAttempts?: number;
      locked?: boolean;
      message?: string;
      error?: string;
    };
    if (!response.ok || !payload.ok || !payload.resetToken) {
      return {
        ok: false,
        remainingAttempts: payload.remainingAttempts,
        locked: Boolean(payload.locked),
        error: payload.error || 'El código ingresado es inválido o ha vencido.',
      };
    }
    return {
      ok: true,
      resetToken: payload.resetToken,
      referenceCode: payload.referenceCode,
      maskedEmail: payload.maskedEmail,
      message: payload.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al verificar el código único. Intenta nuevamente.',
    };
  }
}

export async function resetAccountPasswordWithToken(params: {
  cedula: string;
  resetToken: string;
  newPassword: string;
}): Promise<AccountRecoveryResetResult> {
  try {
    const response = await fetch(resolveApiUrl('/api/auth/recovery/reset-password'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!isJsonResponse(response)) {
      return {
        ok: false,
        error: 'El servidor API de restablecimiento no está disponible en este entorno.',
      };
    }
    const payload = (await response.json()) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };
    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        error: payload.error || 'No se pudo actualizar la contraseña. Solicita un nuevo código.',
      };
    }
    return {
      ok: true,
      message:
        payload.message ||
        '¡Contraseña actualizada correctamente! Ya puedes iniciar sesión con tu cédula y tu nueva contraseña.',
    };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al guardar tu nueva contraseña. Intenta nuevamente.',
    };
  }
}

export async function fetchSqlRecoveryRequests(): Promise<{
  available: boolean;
  requests: SqlRecoveryRequest[];
  error?: string;
}> {
  try {
    const response = await authFetch('/api/sql/recovery-requests', { method: 'GET' });
    if (!isJsonResponse(response)) {
      return { available: false, requests: [] };
    }
    const payload = (await response.json()) as {
      requests?: SqlRecoveryRequest[];
      error?: string;
    };
    if (!response.ok) {
      return {
        available: true,
        requests: [],
        error: payload.error || `Error HTTP ${response.status} al consultar solicitudes.`,
      };
    }
    return {
      available: true,
      requests: Array.isArray(payload.requests) ? payload.requests : [],
    };
  } catch {
    return { available: false, requests: [] };
  }
}

export async function resolveSqlRecoveryRequestApi(
  id: string
): Promise<{ ok: boolean; request?: SqlRecoveryRequest; error?: string }> {
  try {
    const response = await authFetch(
      `/api/sql/recovery-requests/${encodeURIComponent(id)}/resolve`,
      { method: 'PATCH' }
    );
    if (!isJsonResponse(response)) {
      return { ok: false, error: 'El servidor API no está disponible.' };
    }
    const payload = (await response.json()) as {
      request?: SqlRecoveryRequest;
      error?: string;
    };
    if (!response.ok || !payload.request) {
      return {
        ok: false,
        error: payload.error || 'No se pudo marcar la solicitud como resuelta.',
      };
    }
    return { ok: true, request: payload.request };
  } catch {
    return { ok: false, error: 'Error de conexión al actualizar la solicitud.' };
  }
}

export interface RegistrationEmailCodeSendResult {
  ok: boolean;
  maxAttempts?: number;
  expiresMinutes?: number;
  message?: string;
  error?: string;
}

export interface RegistrationEmailCodeVerifyResult {
  ok: boolean;
  verified?: boolean;
  remainingAttempts?: number;
  locked?: boolean;
  message?: string;
  error?: string;
}

export async function sendRegistrationEmailCode(params: {
  cedula: string;
  contactEmail: string;
  displayName: string;
}): Promise<RegistrationEmailCodeSendResult> {
  try {
    const response = await fetch(resolveApiUrl('/api/auth/register/send-code'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cedula: params.cedula,
        contactEmail: params.contactEmail,
        displayName: params.displayName,
      }),
    });
    if (!isJsonResponse(response)) {
      return {
        ok: false,
        error:
          'El servidor API de verificación por correo no está conectado en este entorno. Verifica la conexión del servidor.',
      };
    }
    const payload = (await response.json()) as {
      ok?: boolean;
      maxAttempts?: number;
      expiresMinutes?: number;
      message?: string;
      error?: string;
    };
    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        error: payload.error || 'No se pudo enviar el código de verificación al correo.',
      };
    }
    return {
      ok: true,
      maxAttempts: payload.maxAttempts ?? 3,
      expiresMinutes: payload.expiresMinutes ?? 15,
      message:
        payload.message ||
        'Enviamos un código de 6 dígitos a tu correo electrónico. Tienes 3 intentos para verificarlo.',
    };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al enviar el código de verificación. Intenta nuevamente.',
    };
  }
}

export async function verifyRegistrationEmailCode(params: {
  cedula: string;
  contactEmail: string;
  code: string;
}): Promise<RegistrationEmailCodeVerifyResult> {
  try {
    const response = await fetch(resolveApiUrl('/api/auth/register/verify-code'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cedula: params.cedula,
        contactEmail: params.contactEmail,
        code: params.code,
      }),
    });
    if (!isJsonResponse(response)) {
      return {
        ok: false,
        error: 'El servidor API de verificación no está disponible en este entorno.',
      };
    }
    const payload = (await response.json()) as {
      ok?: boolean;
      verified?: boolean;
      remainingAttempts?: number;
      locked?: boolean;
      message?: string;
      error?: string;
    };
    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        remainingAttempts: payload.remainingAttempts,
        locked: Boolean(payload.locked),
        error: payload.error || 'El código ingresado es incorrecto o ha vencido.',
      };
    }
    return {
      ok: true,
      verified: Boolean(payload.verified),
      message: payload.message || 'Correo verificado correctamente.',
    };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al verificar el código de 6 dígitos. Intenta nuevamente.',
    };
  }
}

export interface ResendEmailDiagnostics {
  configured: boolean;
  fromEmail: string;
  usingSandboxSender: boolean;
  keyScope: 'full' | 'sending_only' | 'invalid' | 'missing';
  domains: Array<{ name: string; status: string; region: string }>;
  recentEmails: Array<{
    id: string;
    from: string;
    to: string[];
    subject: string;
    lastEvent: string;
    createdAt: string;
  }>;
  warning?: string;
}

export async function fetchResendEmailStatus(): Promise<ResendEmailDiagnostics | null> {
  try {
    const response = await authFetch('/api/sql/email-status', { method: 'GET' });
    if (!response.ok || !isJsonResponse(response)) return null;
    return (await response.json()) as ResendEmailDiagnostics;
  } catch {
    return null;
  }
}

export async function sendResendTestEmailApi(toEmail: string): Promise<{
  ok: boolean;
  id?: string;
  fromEmail?: string;
  message?: string;
  error?: string;
}> {
  try {
    const response = await authFetch('/api/sql/email-test', {
      method: 'POST',
      body: JSON.stringify({ toEmail }),
    });
    if (!isJsonResponse(response)) {
      return {
        ok: false,
        error: 'El servidor API de correos no está disponible en este entorno.',
      };
    }
    const payload = (await response.json()) as {
      ok?: boolean;
      id?: string;
      fromEmail?: string;
      message?: string;
      error?: string;
    };
    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        fromEmail: payload.fromEmail,
        error: payload.error || 'Resend rechazó el envío del correo de prueba.',
      };
    }
    return {
      ok: true,
      id: payload.id,
      fromEmail: payload.fromEmail,
      message: payload.message || 'Correo de prueba enviado correctamente.',
    };
  } catch {
    return { ok: false, error: 'Error de conexión al enviar el correo de prueba.' };
  }
}

export interface SerializedCampusUser {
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
  role: 'student' | 'teacher' | 'admin';
  accountStatus: 'pending' | 'approved' | 'rejected';
  program: string;
  bio: string;
  assignedCourseIds?: string[];
  allowedPanels?: CampusUserProfile['allowedPanels'];
  createdAt: string | null;
  updatedAt: string | null;
}

export function hydrateCampusUser(raw: SerializedCampusUser): CampusUserProfile {
  return {
    ...raw,
    createdAt: raw.createdAt ? new Date(raw.createdAt) : null,
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt) : null,
  };
}

export interface PasswordLoginResult {
  ok: boolean;
  sessionToken?: string;
  user?: CampusUserProfile;
  error?: string;
}

export async function loginWithCedulaPassword(params: {
  cedula: string;
  password: string;
}): Promise<PasswordLoginResult> {
  try {
    const response = await fetch(resolveApiUrl('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!isJsonResponse(response)) {
      return {
        ok: false,
        error: 'El servidor de autenticación no está disponible en este entorno.',
      };
    }
    const payload = (await response.json()) as {
      ok?: boolean;
      sessionToken?: string;
      user?: SerializedCampusUser;
      error?: string;
    };
    if (!response.ok || !payload.ok || !payload.sessionToken || !payload.user) {
      return {
        ok: false,
        error: payload.error || 'Cédula o contraseña incorrectas.',
      };
    }
    return {
      ok: true,
      sessionToken: payload.sessionToken,
      user: hydrateCampusUser(payload.user),
    };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al iniciar sesión. Intenta nuevamente.',
    };
  }
}

export async function completeRegistrationWithCode(params: {
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
  cedula: string;
  phone: string;
  birthDate: string;
  issueDate: string;
  contactEmail: string;
  password: string;
  code: string;
}): Promise<{
  ok: boolean;
  sessionToken?: string;
  user?: CampusUserProfile;
  remainingAttempts?: number;
  locked?: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const response = await fetch(resolveApiUrl('/api/auth/register/complete'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!isJsonResponse(response)) {
      return {
        ok: false,
        error: 'El servidor de registro no está disponible en este entorno.',
      };
    }
    const payload = (await response.json()) as {
      ok?: boolean;
      sessionToken?: string;
      user?: SerializedCampusUser;
      remainingAttempts?: number;
      locked?: boolean;
      message?: string;
      error?: string;
    };
    if (!response.ok || !payload.ok || !payload.sessionToken || !payload.user) {
      return {
        ok: false,
        remainingAttempts: payload.remainingAttempts,
        locked: Boolean(payload.locked),
        error: payload.error || 'No se pudo completar el registro con el código ingresado.',
      };
    }
    return {
      ok: true,
      sessionToken: payload.sessionToken,
      user: hydrateCampusUser(payload.user),
      message: payload.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Error de conexión al completar el registro. Intenta nuevamente.',
    };
  }
}

export async function fetchCurrentCampusSession(): Promise<CampusUserProfile | null> {
  try {
    const response = await authFetch('/api/auth/session', { method: 'GET' });
    if (!response.ok || !isJsonResponse(response)) return null;
    const payload = (await response.json()) as { ok?: boolean; user?: SerializedCampusUser };
    if (!payload.ok || !payload.user) return null;
    return hydrateCampusUser(payload.user);
  } catch {
    return null;
  }
}

export async function logoutCampusSession(): Promise<void> {
  try {
    if (!getCampusSessionToken()) return;
    await authFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // Ignore logout transport errors
  }
}




