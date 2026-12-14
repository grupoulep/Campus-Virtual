import crypto from 'crypto';
import express from 'express';
import {
  completeRecoveryPasswordReset,
  createCampusSession,
  deleteSqlCampusUser,
  deleteSqlCourse,
  deleteSqlCourseLesson,
  deleteSqlEnrollment,
  deleteSqlPanelEntry,
  deleteSqlStructureNodes,
  deleteSqlTeacherNote,
  findSqlUserByCedula,
  getLatestPendingRegistrationVerification,
  getSqlCourseById,
  getSqlEnrollmentById,
  getSqlPanelEntryById,
  getUserByUid,
  getVerifiedRecoveryRequestByResetToken,
  gradeSqlPanelEntry,
  incrementRegistrationVerificationAttempts,
  insertSqlAuditLog,
  insertSqlTeacherNote,
  listSqlAuditLogs,
  listSqlCampusUsers,
  listSqlCourseLessons,
  listSqlCourses,
  listSqlEnrollments,
  listSqlPanelEntries,
  listSqlStructureNodes,
  listSqlTeacherNotes,
  markRegistrationVerificationVerified,
  revokeAllCampusSessionsForUid,
  revokeCampusSessionByTokenHash,
  updateSqlCampusUserByUid,
  upsertCampusUser,
  upsertSqlCourse,
  upsertSqlCourseLesson,
  upsertSqlEnrollment,
  upsertSqlPanelEntry,
  upsertSqlStructureNode,
} from '../db/campusQueries.ts';
import { sendRecoveryVerifiedEmail } from '../lib/resendEmail.ts';
import { hashSessionToken, requireAuth, type AuthRequest } from '../middleware/auth.ts';

const PRIMARY_ADMIN_CEDULA = '902050377';
const PRIMARY_ADMIN_EMAIL = '902050377@campus.fundacionulep.fun';
const CAMPUS_EMAIL_DOMAIN = 'campus.fundacionulep.fun';
const REGISTRATION_MAX_ATTEMPTS = 3;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;
const SESSION_TTL_HOURS = 24 * 7; // 7 days, revocable on logout

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const current = rateLimitMap.get(key);
  if (!current || current.resetAt <= now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) return false;
  current.count += 1;
  return true;
}

function hashUserPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyUserPassword(password: string, salt: string, expectedHex: string): boolean {
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hashScopedOtp(purpose: 'registration', code: string, salt: string): string {
  return crypto.scryptSync(`${purpose}:${code}`, salt, 32).toString('hex');
}

function verifyScopedOtp(
  purpose: 'registration',
  code: string,
  salt: string,
  expectedHex: string
): boolean {
  const derived = Buffer.from(hashScopedOtp(purpose, code, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function extractClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : Array.isArray(forwarded)
      ? forwarded[0].trim()
      : req.ip || req.socket.remoteAddress || 'unknown';
  return rawIp.replace(/^::ffff:/, '') || 'unknown';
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
    .slice(0, 100);
  return clean.length >= 2 ? clean : `curso-${Date.now()}`;
}

function sanitizeCoverImage(raw: unknown): string {
  const trimmed = String(raw ?? '').trim().slice(0, 300);
  if (/^(\/assets\/|https:\/\/).+/.test(trimmed)) return trimmed;
  return '/assets/media/curso-herramientas-digitales.jpg';
}

function sanitizeHttpsUrl(raw: unknown): string {
  const trimmed = String(raw ?? '').trim().slice(0, 400);
  if (!trimmed) return '';
  return /^https:\/\/.+/.test(trimmed) ? trimmed : '';
}

function sanitizeDate(raw: unknown): string {
  const trimmed = String(raw ?? '').trim();
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed) ? trimmed : '';
}

function parseJsonStringArray(raw: string | null | undefined, maxItems = 50): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .slice(0, maxItems);
  } catch {
    return [];
  }
}

function composeFullName(parts: {
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
}): string {
  return [parts.firstName, parts.secondName, parts.firstLastName, parts.secondLastName]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 160);
}

type SqlUserRow = NonNullable<Awaited<ReturnType<typeof getUserByUid>>>;

function serializeUser(row: SqlUserRow) {
  const isPrimaryAdmin =
    row.cedula === PRIMARY_ADMIN_CEDULA || row.email.toLowerCase() === PRIMARY_ADMIN_EMAIL;
  const role = isPrimaryAdmin
    ? 'admin'
    : row.role === 'admin' || row.role === 'teacher'
    ? row.role
    : 'student';
  const accountStatus = isPrimaryAdmin
    ? 'approved'
    : row.accountStatus === 'approved' || row.accountStatus === 'rejected'
    ? row.accountStatus
    : 'pending';

  const assignedCourseIds = parseJsonStringArray(row.assignedCourseIdsJson, 50);
  const allowedPanels = parseJsonStringArray(row.allowedPanelsJson, 15);

  return {
    uid: row.uid,
    cedula: row.cedula,
    firstName: row.firstName,
    secondName: row.secondName,
    firstLastName: row.firstLastName,
    secondLastName: row.secondLastName,
    displayName: row.displayName || `Usuario ${row.cedula}`,
    phone: row.phone,
    birthDate: row.birthDate,
    issueDate: row.issueDate,
    contactEmail: row.contactEmail,
    email: row.email,
    photoURL: row.photoUrl,
    role,
    accountStatus,
    program: row.program || 'Formación Continua',
    bio: row.bio || '',
    ...(role === 'teacher' ? { assignedCourseIds, allowedPanels } : {}),
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function serializeCourse(row: Awaited<ReturnType<typeof listSqlCourses>>[number]) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    category: row.category,
    level: row.level,
    duration: row.duration,
    instructorName: row.instructorName,
    priceLabel: row.priceLabel,
    summary: row.summary,
    description: row.description,
    coverImage: row.coverImage,
    lessonCount: row.lessonCount,
    isPublished: row.isPublished,
    startDate: row.startDate || '',
    endDate: row.endDate || '',
    createdBy: row.createdBy,
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function serializeLesson(row: Awaited<ReturnType<typeof listSqlCourseLessons>>[number]) {
  return {
    id: row.id,
    courseId: row.courseId,
    order: row.order,
    title: row.title,
    moduleTitle: row.moduleTitle,
    durationMinutes: row.durationMinutes,
    content: row.content,
    videoUrl: row.videoUrl,
    quizQuestion: row.quizQuestion,
    quizOptions: parseJsonStringArray(row.quizOptionsJson, 4),
    quizCorrectIndex: row.quizCorrectIndex,
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function serializeStructureNode(row: Awaited<ReturnType<typeof listSqlStructureNodes>>[number]) {
  return {
    id: row.id,
    courseId: row.courseId,
    nodeType: row.nodeType,
    parentId: row.parentId,
    order: row.order,
    title: row.title,
    description: row.description,
    panelType: row.panelType,
    content: row.content,
    resourceUrl: row.resourceUrl,
    dueDate: row.dueDate,
    quizQuestion: row.quizQuestion,
    quizOptions: parseJsonStringArray(row.quizOptionsJson, 4),
    quizCorrectIndex: row.quizCorrectIndex,
    ...(row.examConfigJson ? { examConfigJson: row.examConfigJson } : {}),
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function serializePanelEntry(row: Awaited<ReturnType<typeof listSqlPanelEntries>>[number]) {
  return {
    id: row.id,
    courseId: row.courseId,
    panelId: row.panelId,
    entryType: row.entryType,
    authorUid: row.authorUid,
    authorName: row.authorName,
    authorCedula: row.authorCedula,
    authorRole: row.authorRole,
    content: row.content,
    attachmentUrl: row.attachmentUrl,
    ...(row.gradeScore !== null && row.gradeScore !== undefined ? { gradeScore: row.gradeScore } : {}),
    ...(row.gradeFeedback ? { gradeFeedback: row.gradeFeedback } : {}),
    ...(row.gradedByName ? { gradedByName: row.gradedByName } : {}),
    ...(row.gradedAtIso ? { gradedAtIso: row.gradedAtIso } : {}),
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
  };
}

function serializeEnrollment(row: Awaited<ReturnType<typeof listSqlEnrollments>>[number]) {
  return {
    id: row.id,
    userId: row.userId,
    userCedula: row.userCedula,
    userName: row.userName,
    userEmail: row.userEmail,
    courseId: row.courseId,
    courseTitle: row.courseTitle,
    paymentReference: row.paymentReference,
    status: row.status === 'completed' ? 'completed' : 'active',
    completedLessonIds: parseJsonStringArray(row.completedLessonIdsJson, 100),
    progressPercent: row.progressPercent,
    enrolledAt: row.enrolledAt ? row.enrolledAt.toISOString() : null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

function serializeTeacherNote(row: Awaited<ReturnType<typeof listSqlTeacherNotes>>[number]) {
  return {
    id: row.id,
    studentId: row.studentId,
    studentCedula: row.studentCedula,
    studentName: row.studentName,
    authorUid: row.authorUid,
    authorName: row.authorName,
    authorCedula: row.authorCedula,
    content: row.content,
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
  };
}

function serializeAuditLog(row: Awaited<ReturnType<typeof listSqlAuditLogs>>[number]) {
  return {
    id: row.id,
    actorUid: row.actorUid,
    actorName: row.actorName,
    actorCedula: row.actorCedula,
    actorRole: row.actorRole,
    action: row.action,
    targetType: row.targetType,
    targetName: row.targetName,
    details: row.details,
    ipAddress: row.ipAddress,
    deviceInfo: row.deviceInfo,
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
  };
}

async function resolveCallerRole(req: AuthRequest) {
  const uid = req.user?.uid ?? '';
  const email = (req.user?.email ?? '').toLowerCase();
  const userRow = uid ? await getUserByUid(uid) : null;
  const isPrimaryAdmin =
    email === PRIMARY_ADMIN_EMAIL || userRow?.cedula === PRIMARY_ADMIN_CEDULA;
  const isAdmin = isPrimaryAdmin || (userRow?.role === 'admin' && userRow?.accountStatus === 'approved');
  const isTeacher = userRow?.role === 'teacher' && userRow?.accountStatus === 'approved';
  const isStaff = isAdmin || isTeacher;
  const isApproved = isAdmin || userRow?.accountStatus === 'approved';
  return { userRow, isAdmin, isTeacher, isStaff, isApproved };
}

async function issueSessionForUser(user: SqlUserRow, req: express.Request): Promise<string> {
  const rawToken = `ulep_${crypto.randomBytes(32).toString('base64url')}`;
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);
  await createCampusSession({
    id: crypto.randomUUID(),
    tokenHash,
    uid: user.uid,
    cedula: user.cedula,
    email: user.email,
    userAgent: String(req.headers['user-agent'] ?? '').slice(0, 260),
    ipAddress: extractClientIp(req),
    expiresAt,
  });
  return rawToken;
}

export function createCampusRouter(): express.Router {
  const router = express.Router();

  // =========================================================
  // CEDULA + PASSWORD LOGIN, RECOVERY RESET & REGISTRATION
  // =========================================================

  router.post('/auth/login', async (req, res) => {
    try {
      const ip = extractClientIp(req);
      if (!checkRateLimit(`login-ip:${ip}`, 25, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Demasiados intentos de inicio de sesión recientes. Espera unos minutos antes de reintentar.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const cedula = String(body.cedula ?? '').replace(/\D+/g, '').slice(0, 15);
      const password = typeof body.password === 'string' ? body.password : '';

      if (!/^[0-9]{5,15}$/.test(cedula)) {
        res.status(400).json({ error: 'Ingresa un número de cédula válido (entre 5 y 15 dígitos).' });
        return;
      }
      if (password.length < 1 || password.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({ error: 'Ingresa tu contraseña para continuar.' });
        return;
      }

      if (!checkRateLimit(`login-cc:${cedula}`, 12, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Demasiados intentos para esta cédula. Espera unos minutos o recupera tu contraseña.',
        });
        return;
      }

      const invalidCredentialsError =
        'Cédula o contraseña incorrectas. Si aún no has definido o no recuerdas tu contraseña, usa «¿Olvidaste tu contraseña?» para recibir un código en tu correo y crear una nueva.';

      const userRow = await findSqlUserByCedula(cedula);
      if (!userRow || !userRow.passwordHash || !userRow.passwordSalt) {
        res.status(401).json({ error: invalidCredentialsError });
        return;
      }

      const isValid = verifyUserPassword(password, userRow.passwordSalt, userRow.passwordHash);
      if (!isValid) {
        res.status(401).json({ error: invalidCredentialsError });
        return;
      }

      const sessionToken = await issueSessionForUser(userRow, req);
      res.json({
        ok: true,
        sessionToken,
        user: serializeUser(userRow),
      });
    } catch (error: unknown) {
      console.error('Login route error:', error);
      res.status(500).json({ error: 'No fue posible iniciar sesión. Intenta nuevamente.' });
    }
  });

  // Complete password reset using single-use token issued after verifying 6-digit recovery code
  router.post('/auth/recovery/reset-password', async (req, res) => {
    try {
      const ip = extractClientIp(req);
      if (!checkRateLimit(`recovery-reset-ip:${ip}`, 15, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Demasiados intentos recientes. Espera unos minutos antes de intentar nuevamente.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const cedula = String(body.cedula ?? '').replace(/\D+/g, '').slice(0, 15);
      const resetToken = typeof body.resetToken === 'string' ? body.resetToken.trim() : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

      if (!/^[0-9]{5,15}$/.test(cedula) || !resetToken.startsWith('rst_')) {
        res.status(400).json({
          error: 'La autorización de restablecimiento es inválida o venció. Solicita un nuevo código.',
        });
        return;
      }

      if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({
          error: `La nueva contraseña debe tener entre ${MIN_PASSWORD_LENGTH} y ${MAX_PASSWORD_LENGTH} caracteres.`,
        });
        return;
      }

      const tokenHash = hashSessionToken(resetToken);
      const recovery = await getVerifiedRecoveryRequestByResetToken(cedula, tokenHash);
      if (!recovery) {
        res.status(400).json({
          error: 'El enlace o token de restablecimiento venció o ya fue utilizado. Solicita un nuevo código de 6 dígitos.',
        });
        return;
      }

      const userRow = await getUserByUid(recovery.uid);
      if (!userRow) {
        res.status(404).json({ error: 'No se encontró la cuenta asociada a esta recuperación.' });
        return;
      }

      const { salt, hash } = hashUserPassword(newPassword);
      await updateSqlCampusUserByUid(userRow.uid, {
        passwordSalt: salt,
        passwordHash: hash,
      });

      // Security best practice: revoke all previous active sessions after password reset
      await revokeAllCampusSessionsForUid(userRow.uid);
      await completeRecoveryPasswordReset(recovery.id);

      if (recovery.contactEmail) {
        void sendRecoveryVerifiedEmail({
          toEmail: recovery.contactEmail,
          displayName: recovery.displayName || userRow.displayName,
          cedula: recovery.cedula,
          referenceCode: recovery.referenceCode,
        });
      }

      res.json({
        ok: true,
        message:
          '¡Contraseña actualizada correctamente! Ya puedes iniciar sesión con tu cédula y tu nueva contraseña.',
      });
    } catch (error: unknown) {
      console.error('Recovery reset-password route error:', error);
      res.status(500).json({ error: 'No fue posible guardar tu nueva contraseña.' });
    }
  });

  // Passwordless student registration completion (verifies 6-digit registration code + creates pending account)
  router.post('/auth/register/complete', async (req, res) => {
    try {
      const ip = extractClientIp(req);
      if (!checkRateLimit(`reg-comp-ip:${ip}`, 20, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Demasiados intentos recientes. Espera unos minutos e intenta nuevamente.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const firstName = String(body.firstName ?? '').trim().slice(0, 60);
      const secondName = String(body.secondName ?? '').trim().slice(0, 60);
      const firstLastName = String(body.firstLastName ?? '').trim().slice(0, 60);
      const secondLastName = String(body.secondLastName ?? '').trim().slice(0, 60);
      const cedula = String(body.cedula ?? '').replace(/\D+/g, '').slice(0, 15);
      const phone = String(body.phone ?? '').replace(/[^0-9+\-\s]+/g, '').trim().slice(0, 20);
      const birthDate = sanitizeDate(body.birthDate);
      const issueDate = sanitizeDate(body.issueDate);
      const contactEmail = String(body.contactEmail ?? '').trim().toLowerCase().slice(0, 160);
      const password = typeof body.password === 'string' ? body.password : '';
      const code = String(body.code ?? '').replace(/\D+/g, '').slice(0, 6);

      if (firstName.length < 2 || firstLastName.length < 2) {
        res.status(400).json({ error: 'Ingresa tu primer nombre y primer apellido.' });
        return;
      }
      if (!/^[0-9]{5,15}$/.test(cedula)) {
        res.status(400).json({ error: 'Ingresa un número de cédula válido (5 a 15 dígitos).' });
        return;
      }
      if (cedula === PRIMARY_ADMIN_CEDULA) {
        res.status(400).json({
          error: 'Esta cédula está reservada para la administración. Usa "Iniciar sesión".',
        });
        return;
      }
      if (!/^[0-9+\-\s]{7,20}$/.test(phone)) {
        res.status(400).json({ error: 'Ingresa un número de teléfono válido (7 a 20 dígitos).' });
        return;
      }
      if (!birthDate || !issueDate || issueDate <= birthDate) {
        res.status(400).json({
          error: 'Verifica tu fecha de nacimiento y fecha de expedición de la cédula.',
        });
        return;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
        return;
      }
      if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({
          error: `Tu contraseña debe tener entre ${MIN_PASSWORD_LENGTH} y ${MAX_PASSWORD_LENGTH} caracteres.`,
        });
        return;
      }
      if (!/^[0-9]{6}$/.test(code)) {
        res.status(400).json({ error: 'Digita el código completo de 6 dígitos enviado a tu correo.' });
        return;
      }

      const existing = await findSqlUserByCedula(cedula);
      if (existing) {
        res.status(409).json({
          error: 'Esta cédula ya tiene una cuenta registrada. Inicia sesión o recupera tu contraseña.',
        });
        return;
      }

      const pending = await getLatestPendingRegistrationVerification(cedula, contactEmail);
      if (!pending) {
        res.status(400).json({
          error: 'No hay un código activo o ya agotaste los intentos permitidos. Solicita un código nuevo.',
          remainingAttempts: 0,
          locked: true,
        });
        return;
      }

      const maxAttempts = pending.maxAttempts || REGISTRATION_MAX_ATTEMPTS;

      if (pending.expiresAt.getTime() <= Date.now()) {
        await incrementRegistrationVerificationAttempts(pending.id, 'expired');
        res.status(400).json({
          error: 'El código de verificación venció (15 minutos). Solicita uno nuevo.',
          remainingAttempts: 0,
          locked: true,
        });
        return;
      }

      if (pending.attempts >= maxAttempts) {
        await incrementRegistrationVerificationAttempts(pending.id, 'locked');
        res.status(400).json({
          error: `Agotaste los ${maxAttempts} intentos permitidos. Solicita un código nuevo para continuar.`,
          remainingAttempts: 0,
          locked: true,
        });
        return;
      }

      const isValid = verifyScopedOtp('registration', code, pending.codeSalt, pending.codeHash);
      if (!isValid) {
        const nextAttempts = pending.attempts + 1;
        const remaining = Math.max(0, maxAttempts - nextAttempts);
        const locked = remaining === 0;
        await incrementRegistrationVerificationAttempts(pending.id, locked ? 'locked' : undefined);
        res.status(400).json({
          error: locked
            ? `Agotaste los ${maxAttempts} intentos permitidos para este código. Solicita uno nuevo.`
            : `Código incorrecto. Te ${remaining === 1 ? 'queda 1 intento' : `quedan ${remaining} intentos`}.`,
          remainingAttempts: remaining,
          locked,
        });
        return;
      }

      await markRegistrationVerificationVerified(pending.id);

      const displayName = composeFullName({
        firstName,
        secondName,
        firstLastName,
        secondLastName,
      });

      const { salt: passwordSalt, hash: passwordHash } = hashUserPassword(password);

      const created = await upsertCampusUser({
        uid: `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
        email: `${cedula}@${CAMPUS_EMAIL_DOMAIN}`,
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
        photoUrl: '',
        role: 'student',
        accountStatus: 'pending',
        program: 'Formación Continua',
        bio: '',
        passwordSalt,
        passwordHash,
      });

      const sessionToken = await issueSessionForUser(created, req);

      res.json({
        ok: true,
        sessionToken,
        user: serializeUser(created),
        message:
          'Tu solicitud de registro fue verificada y enviada correctamente. Quedó pendiente de aprobación por Administración.',
      });
    } catch (error: unknown) {
      console.error('Register complete route error:', error);
      res.status(500).json({ error: 'No fue posible completar tu solicitud de registro.' });
    }
  });

  router.get('/auth/session', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userRow = await getUserByUid(req.user!.uid);
      if (!userRow) {
        res.status(404).json({ error: 'Perfil de usuario no encontrado.' });
        return;
      }
      res.json({ ok: true, user: serializeUser(userRow) });
    } catch (error: unknown) {
      console.error('Auth session route error:', error);
      res.status(500).json({ error: 'No se pudo cargar tu sesión.' });
    }
  });

  router.post('/auth/logout', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.user?.sessionTokenHash) {
        await revokeCampusSessionByTokenHash(req.user.sessionTokenHash);
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Auth logout route error:', error);
      res.status(500).json({ error: 'No se pudo cerrar la sesión.' });
    }
  });

  // =========================================================
  // CAMPUS USERS API
  // =========================================================

  router.patch('/campus/me/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { userRow, isApproved } = await resolveCallerRole(req);
      if (!userRow || !isApproved) {
        res.status(403).json({ error: 'Tu cuenta debe estar aprobada para actualizar el perfil.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const updates: Parameters<typeof updateSqlCampusUserByUid>[1] = {};
      if (typeof b.displayName === 'string' && b.displayName.trim().length >= 2) {
        updates.displayName = b.displayName.trim().slice(0, 160);
      }
      if (typeof b.phone === 'string') {
        const cleanPhone = b.phone.replace(/[^0-9+\-\s]+/g, '').trim().slice(0, 20);
        if (!/^[0-9+\-\s]{7,20}$/.test(cleanPhone)) {
          res.status(400).json({ error: 'Ingresa un número de teléfono válido (7 a 20 dígitos).' });
          return;
        }
        updates.phone = cleanPhone;
      }
      if (typeof b.contactEmail === 'string') {
        const cleanEmail = b.contactEmail.trim().toLowerCase().slice(0, 160);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
          res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
          return;
        }
        updates.contactEmail = cleanEmail;
      }
      if (typeof b.program === 'string') {
        updates.program = b.program.trim().slice(0, 120);
      }
      if (typeof b.bio === 'string') {
        updates.bio = b.bio.trim().slice(0, 400);
      }
      const updated = await updateSqlCampusUserByUid(userRow.uid, updates);
      res.json({ user: updated ? serializeUser(updated) : serializeUser(userRow) });
    } catch (error: unknown) {
      console.error('Update own profile route error:', error);
      res.status(500).json({ error: 'No se pudo actualizar tu perfil.' });
    }
  });

  router.get('/campus/users', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Acceso restringido a personal docente o administrador.' });
        return;
      }
      const rows = await listSqlCampusUsers();
      res.json({ users: rows.map(serializeUser) });
    } catch (error: unknown) {
      console.error('Campus list users route error:', error);
      res.status(500).json({ error: 'No se pudo cargar la lista de usuarios.' });
    }
  });

  router.post('/campus/users/teacher', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isAdmin } = await resolveCallerRole(req);
      if (!isAdmin) {
        res.status(403).json({ error: 'Solo los administradores pueden crear cuentas de profesor.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const firstName = String(b.firstName ?? '').trim().slice(0, 60);
      const secondName = String(b.secondName ?? '').trim().slice(0, 60);
      const firstLastName = String(b.firstLastName ?? '').trim().slice(0, 60);
      const secondLastName = String(b.secondLastName ?? '').trim().slice(0, 60);
      const cedula = String(b.cedula ?? '').replace(/\D+/g, '').slice(0, 15);
      const phone = String(b.phone ?? '').replace(/[^0-9+\-\s]+/g, '').trim().slice(0, 20);
      const contactEmail = String(b.contactEmail ?? '').trim().toLowerCase().slice(0, 160);
      const password = typeof b.password === 'string' ? b.password : '';
      const assignedCourseIds = Array.isArray(b.assignedCourseIds)
        ? b.assignedCourseIds.map((id) => String(id).trim()).filter(Boolean).slice(0, 50)
        : [];
      const allowedPanels = Array.isArray(b.allowedPanels)
        ? b.allowedPanels.map((id) => String(id).trim()).filter(Boolean).slice(0, 15)
        : [];

      if (firstName.length < 2 || firstLastName.length < 2) {
        res.status(400).json({ error: 'Ingresa el primer nombre y primer apellido del profesor.' });
        return;
      }
      if (!/^[0-9]{5,15}$/.test(cedula) || cedula === PRIMARY_ADMIN_CEDULA) {
        res.status(400).json({ error: 'Ingresa un número de cédula válido (5 a 15 dígitos).' });
        return;
      }
      if (!/^[0-9+\-\s]{7,20}$/.test(phone)) {
        res.status(400).json({ error: 'Ingresa un número de teléfono válido.' });
        return;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido para el profesor.' });
        return;
      }
      if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({
          error: `Ingresa una contraseña inicial válida (entre ${MIN_PASSWORD_LENGTH} y ${MAX_PASSWORD_LENGTH} caracteres).`,
        });
        return;
      }

      const existing = await findSqlUserByCedula(cedula);
      if (existing) {
        res.status(409).json({
          error: 'Ya existe una cuenta registrada con esta cédula. Puedes promoverla desde la pestaña de usuario existente.',
        });
        return;
      }

      const { salt: passwordSalt, hash: passwordHash } = hashUserPassword(password);
      const displayName = composeFullName({ firstName, secondName, firstLastName, secondLastName });
      const created = await upsertCampusUser({
        uid: `tch_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
        email: `${cedula}@${CAMPUS_EMAIL_DOMAIN}`,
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
        photoUrl: '',
        role: 'teacher',
        accountStatus: 'approved',
        program: 'Cuerpo Docente',
        bio: '',
        assignedCourseIds,
        allowedPanels,
        passwordSalt,
        passwordHash,
      });

      res.json({ user: serializeUser(created) });
    } catch (error: unknown) {
      console.error('Create teacher route error:', error);
      res.status(500).json({ error: 'No se pudo crear la cuenta del profesor.' });
    }
  });

  router.patch('/campus/users/:uid', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isAdmin, isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo personal autorizado puede editar usuarios.' });
        return;
      }
      const targetUid = String(req.params.uid ?? '').trim();
      const target = await getUserByUid(targetUid);
      if (!target) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }
      if (!isAdmin && target.role !== 'student') {
        res.status(403).json({ error: 'Solo administradores pueden editar cuentas de docentes o administradores.' });
        return;
      }

      const b = (req.body ?? {}) as Record<string, unknown>;
      const firstName = String(b.firstName ?? target.firstName).trim().slice(0, 60);
      const secondName = String(b.secondName ?? target.secondName).trim().slice(0, 60);
      const firstLastName = String(b.firstLastName ?? target.firstLastName).trim().slice(0, 60);
      const secondLastName = String(b.secondLastName ?? target.secondLastName).trim().slice(0, 60);
      const phone = String(b.phone ?? target.phone).replace(/[^0-9+\-\s]+/g, '').trim().slice(0, 20);
      const contactEmail = String(b.contactEmail ?? target.contactEmail).trim().toLowerCase().slice(0, 160);
      const birthDate = sanitizeDate(b.birthDate) || target.birthDate;
      const issueDate = sanitizeDate(b.issueDate) || target.issueDate;
      const program = String(b.program ?? target.program).trim().slice(0, 120);
      const bio = String(b.bio ?? target.bio).trim().slice(0, 400);
      const accountStatus =
        b.accountStatus === 'approved' || b.accountStatus === 'pending' || b.accountStatus === 'rejected'
          ? b.accountStatus
          : target.accountStatus;

      const displayName =
        composeFullName({ firstName, secondName, firstLastName, secondLastName }) || target.displayName;

      const updated = await updateSqlCampusUserByUid(targetUid, {
        firstName,
        secondName,
        firstLastName,
        secondLastName,
        displayName,
        phone,
        birthDate,
        issueDate,
        contactEmail,
        program,
        bio,
        accountStatus,
      });

      res.json({ user: updated ? serializeUser(updated) : serializeUser(target) });
    } catch (error: unknown) {
      console.error('Update user staff route error:', error);
      res.status(500).json({ error: 'No se pudo actualizar la información del usuario.' });
    }
  });

  router.patch('/campus/users/:uid/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isAdmin, isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo personal autorizado puede aprobar o rechazar cuentas.' });
        return;
      }
      const targetUid = String(req.params.uid ?? '').trim();
      const target = await getUserByUid(targetUid);
      if (!target) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }
      if (!isAdmin && target.role !== 'student') {
        res.status(403).json({ error: 'No autorizado para cambiar el estado de esta cuenta.' });
        return;
      }
      const status = String((req.body as Record<string, unknown>)?.status ?? '');
      if (status !== 'approved' && status !== 'pending' && status !== 'rejected') {
        res.status(400).json({ error: 'Estado de cuenta inválido.' });
        return;
      }
      const updated = await updateSqlCampusUserByUid(targetUid, { accountStatus: status });
      res.json({ user: updated ? serializeUser(updated) : serializeUser(target) });
    } catch (error: unknown) {
      console.error('Update user status route error:', error);
      res.status(500).json({ error: 'No se pudo actualizar el estado de la cuenta.' });
    }
  });

  router.patch('/campus/users/:uid/teacher-access', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isAdmin } = await resolveCallerRole(req);
      if (!isAdmin) {
        res.status(403).json({ error: 'Solo los administradores pueden configurar permisos de profesores.' });
        return;
      }
      const targetUid = String(req.params.uid ?? '').trim();
      const target = await getUserByUid(targetUid);
      if (!target || target.cedula === PRIMARY_ADMIN_CEDULA) {
        res.status(404).json({ error: 'Usuario no encontrado o protegido.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const role = b.role === 'teacher' ? 'teacher' : 'student';
      const assignedCourseIds = Array.isArray(b.assignedCourseIds)
        ? b.assignedCourseIds.map((id) => String(id).trim()).filter(Boolean).slice(0, 50)
        : [];
      const allowedPanels = Array.isArray(b.allowedPanels)
        ? b.allowedPanels.map((id) => String(id).trim()).filter(Boolean).slice(0, 15)
        : [];

      const updated = await updateSqlCampusUserByUid(targetUid, {
        role,
        accountStatus: role === 'teacher' ? 'approved' : target.accountStatus,
        program: role === 'teacher' ? 'Cuerpo Docente' : target.program || 'Formación Continua',
        assignedCourseIdsJson: JSON.stringify(role === 'teacher' ? assignedCourseIds : []),
        allowedPanelsJson: JSON.stringify(role === 'teacher' ? allowedPanels : []),
      });

      res.json({ user: updated ? serializeUser(updated) : serializeUser(target) });
    } catch (error: unknown) {
      console.error('Update teacher access route error:', error);
      res.status(500).json({ error: 'No se pudieron actualizar los permisos del profesor.' });
    }
  });

  router.delete('/campus/users/:uid', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isAdmin } = await resolveCallerRole(req);
      if (!isAdmin) {
        res.status(403).json({ error: 'Solo los administradores pueden eliminar usuarios.' });
        return;
      }
      const targetUid = String(req.params.uid ?? '').trim();
      const target = await getUserByUid(targetUid);
      if (!target) {
        res.json({ ok: true });
        return;
      }
      if (target.cedula === PRIMARY_ADMIN_CEDULA || target.uid === req.user!.uid) {
        res.status(400).json({ error: 'No se puede eliminar la cuenta principal de administración.' });
        return;
      }
      await deleteSqlCampusUser(targetUid);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Delete user route error:', error);
      res.status(500).json({ error: 'No se pudo eliminar el usuario.' });
    }
  });

  // =========================================================
  // CAMPUS COURSES & LESSONS API
  // =========================================================

  router.get('/campus/courses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff, isApproved } = await resolveCallerRole(req);
      if (!isApproved) {
        res.status(403).json({ error: 'Tu cuenta aún está pendiente de aprobación.' });
        return;
      }
      const includeAll = isStaff && req.query.all !== 'false';
      const rows = await listSqlCourses(includeAll);
      res.json({ courses: rows.map(serializeCourse) });
    } catch (error: unknown) {
      console.error('Campus list courses route error:', error);
      res.status(500).json({ error: 'No se pudieron cargar los cursos.' });
    }
  });

  router.post('/campus/courses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden crear cursos.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const title = String(b.title ?? '').trim().slice(0, 140);
      if (!title) {
        res.status(400).json({ error: 'El título del curso es obligatorio.' });
        return;
      }
      const slug = sanitizeSlug(title);
      const id = `${slug.slice(0, 48)}-${Date.now().toString(36)}`;
      const lessonsRaw = Array.isArray(b.lessons) ? b.lessons : [];

      const created = await upsertSqlCourse({
        id,
        code: String(b.code ?? '').slice(0, 40),
        title,
        slug,
        category: String(b.category ?? 'Tecnología').slice(0, 60),
        level: String(b.level ?? 'Básico').slice(0, 40),
        duration: String(b.duration ?? '4 semanas').slice(0, 40),
        instructorName: String(b.instructorName ?? 'Docente ULEP').slice(0, 120),
        priceLabel: String(b.priceLabel ?? 'Incluido').slice(0, 40),
        summary: String(b.summary ?? '').slice(0, 320),
        description: String(b.description ?? '').slice(0, 150000),
        coverImage: sanitizeCoverImage(b.coverImage),
        lessonCount: lessonsRaw.length,
        isPublished: Boolean(b.isPublished),
        startDate: sanitizeDate(b.startDate),
        endDate: sanitizeDate(b.endDate),
        createdBy: req.user!.uid,
      });

      for (let i = 0; i < lessonsRaw.length; i++) {
        const l = (lessonsRaw[i] ?? {}) as Record<string, unknown>;
        const lTitle = String(l.title ?? `Lección ${i + 1}`).trim().slice(0, 160);
        await upsertSqlCourseLesson({
          id: `${sanitizeId(lTitle)}-${i + 1}-${Date.now().toString(36)}`,
          courseId: id,
          order: Number(l.order) || i + 1,
          title: lTitle,
          moduleTitle: String(l.moduleTitle ?? 'Módulo 1').trim().slice(0, 120) || 'Módulo 1',
          durationMinutes: Math.max(1, Math.min(600, Math.round(Number(l.durationMinutes) || 15))),
          content: String(l.content ?? '').slice(0, 150000),
          videoUrl: sanitizeHttpsUrl(l.videoUrl),
          quizQuestion: String(l.quizQuestion ?? '').slice(0, 300),
          quizOptions: Array.isArray(l.quizOptions)
            ? l.quizOptions.map((o) => String(o).slice(0, 200)).slice(0, 4)
            : [],
          quizCorrectIndex: typeof l.quizCorrectIndex === 'number' ? l.quizCorrectIndex : -1,
        });
      }

      res.json({ course: serializeCourse(created), courseId: created.id });
    } catch (error: unknown) {
      console.error('Campus create course route error:', error);
      res.status(500).json({ error: 'No se pudo crear el curso.' });
    }
  });

  router.patch('/campus/courses/:courseId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden editar cursos.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const existing = await getSqlCourseById(courseId);
      if (!existing) {
        res.status(404).json({ error: 'Curso no encontrado.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const title = typeof b.title === 'string' && b.title.trim() ? b.title.trim().slice(0, 140) : existing.title;
      const updated = await upsertSqlCourse({
        id: existing.id,
        code: typeof b.code === 'string' ? b.code.slice(0, 40) : existing.code,
        title,
        slug: typeof b.title === 'string' && b.title.trim() ? sanitizeSlug(title) : existing.slug,
        category: typeof b.category === 'string' ? b.category.slice(0, 60) : existing.category,
        level: typeof b.level === 'string' ? b.level.slice(0, 40) : existing.level,
        duration: typeof b.duration === 'string' ? b.duration.slice(0, 40) : existing.duration,
        instructorName:
          typeof b.instructorName === 'string' ? b.instructorName.slice(0, 120) : existing.instructorName,
        priceLabel: typeof b.priceLabel === 'string' ? b.priceLabel.slice(0, 40) : existing.priceLabel,
        summary: typeof b.summary === 'string' ? b.summary.slice(0, 320) : existing.summary,
        description: typeof b.description === 'string' ? b.description.slice(0, 150000) : existing.description,
        coverImage: b.coverImage !== undefined ? sanitizeCoverImage(b.coverImage) : existing.coverImage,
        lessonCount: typeof b.lessonCount === 'number' ? b.lessonCount : existing.lessonCount,
        isPublished: typeof b.isPublished === 'boolean' ? b.isPublished : existing.isPublished,
        startDate: b.startDate !== undefined ? sanitizeDate(b.startDate) : existing.startDate,
        endDate: b.endDate !== undefined ? sanitizeDate(b.endDate) : existing.endDate,
        createdBy: existing.createdBy,
      });

      res.json({ course: serializeCourse(updated) });
    } catch (error: unknown) {
      console.error('Campus update course route error:', error);
      res.status(500).json({ error: 'No se pudo actualizar el curso.' });
    }
  });

  router.post('/campus/courses/:templateId/publish', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden publicar cursos.' });
        return;
      }
      const templateId = String(req.params.templateId ?? '').trim();
      const template = await getSqlCourseById(templateId);
      if (!template) {
        res.status(404).json({ error: 'Plantilla no encontrada.' });
        return;
      }

      const b = (req.body ?? {}) as Record<string, unknown>;
      const title = String(b.title ?? template.title).trim().slice(0, 140) || template.title;
      const slug = sanitizeSlug(title);
      const newCourseId = `${slug.slice(0, 48)}-${Date.now().toString(36)}`;

      const sourceLessons = await listSqlCourseLessons(templateId);
      const sourceNodes = await listSqlStructureNodes(templateId);

      const created = await upsertSqlCourse({
        id: newCourseId,
        code: '',
        title,
        slug,
        category: template.category,
        level: template.level,
        duration: template.duration,
        instructorName: String(b.instructorName ?? template.instructorName).trim().slice(0, 120),
        priceLabel: template.priceLabel,
        summary: template.summary,
        description: template.description,
        coverImage: template.coverImage,
        lessonCount: sourceLessons.length,
        isPublished: true,
        startDate: sanitizeDate(b.startDate),
        endDate: sanitizeDate(b.endDate),
        createdBy: req.user!.uid,
      });

      for (const lesson of sourceLessons) {
        await upsertSqlCourseLesson({
          id: `${lesson.id.slice(0, 40)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          courseId: newCourseId,
          order: lesson.order,
          title: lesson.title,
          moduleTitle: lesson.moduleTitle,
          durationMinutes: lesson.durationMinutes,
          content: lesson.content,
          videoUrl: lesson.videoUrl,
          quizQuestion: lesson.quizQuestion,
          quizOptions: parseJsonStringArray(lesson.quizOptionsJson, 4),
          quizCorrectIndex: lesson.quizCorrectIndex,
        });
      }

      const idMap = new Map<string, string>();
      for (const node of sourceNodes) {
        idMap.set(node.id, `${node.nodeType}-${crypto.randomUUID().slice(0, 12)}`);
      }
      for (const node of sourceNodes) {
        await upsertSqlStructureNode({
          id: idMap.get(node.id)!,
          courseId: newCourseId,
          nodeType: node.nodeType,
          parentId: node.parentId ? idMap.get(node.parentId) ?? '' : '',
          order: node.order,
          title: node.title,
          description: node.description,
          panelType: node.panelType,
          content: node.content,
          resourceUrl: node.resourceUrl,
          dueDate: node.dueDate,
          quizQuestion: node.quizQuestion,
          quizOptions: parseJsonStringArray(node.quizOptionsJson, 4),
          quizCorrectIndex: node.quizCorrectIndex,
          examConfigJson: node.examConfigJson,
        });
      }

      res.json({ course: serializeCourse(created), courseId: created.id });
    } catch (error: unknown) {
      console.error('Campus publish template route error:', error);
      res.status(500).json({ error: 'No se pudo publicar la plantilla como curso activo.' });
    }
  });

  router.delete('/campus/courses/:courseId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden eliminar cursos.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      await deleteSqlCourse(courseId);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Campus delete course route error:', error);
      res.status(500).json({ error: 'No se pudo eliminar el curso.' });
    }
  });

  // Lessons
  router.get('/campus/courses/:courseId/lessons', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff, isApproved } = await resolveCallerRole(req);
      if (!isApproved) {
        res.status(403).json({ error: 'Tu cuenta aún está pendiente de aprobación.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      if (!isStaff) {
        const enrollment = await getSqlEnrollmentById(`${req.user!.uid}_${courseId}`);
        if (!enrollment) {
          res.status(403).json({ error: 'No estás matriculado en este curso.' });
          return;
        }
      }
      const rows = await listSqlCourseLessons(courseId);
      res.json({ lessons: rows.map(serializeLesson) });
    } catch (error: unknown) {
      console.error('Campus list lessons route error:', error);
      res.status(500).json({ error: 'No se pudieron cargar las lecciones.' });
    }
  });

  router.post('/campus/courses/:courseId/lessons', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden crear lecciones.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const course = await getSqlCourseById(courseId);
      if (!course) {
        res.status(404).json({ error: 'Curso no encontrado.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const title = String(b.title ?? 'Nueva lección').trim().slice(0, 160);
      const existingLessons = await listSqlCourseLessons(courseId);
      const id = `${sanitizeId(title)}-${Date.now().toString(36)}`;
      const created = await upsertSqlCourseLesson({
        id,
        courseId,
        order: Number(b.order) || existingLessons.length + 1,
        title,
        moduleTitle: String(b.moduleTitle ?? 'Módulo 1').trim().slice(0, 120) || 'Módulo 1',
        durationMinutes: Math.max(1, Math.min(600, Math.round(Number(b.durationMinutes) || 15))),
        content: String(b.content ?? '').slice(0, 150000),
        videoUrl: sanitizeHttpsUrl(b.videoUrl),
        quizQuestion: String(b.quizQuestion ?? '').slice(0, 300),
        quizOptions: Array.isArray(b.quizOptions)
          ? b.quizOptions.map((o) => String(o).slice(0, 200)).slice(0, 4)
          : [],
        quizCorrectIndex: typeof b.quizCorrectIndex === 'number' ? b.quizCorrectIndex : -1,
      });

      await upsertSqlCourse({
        ...course,
        lessonCount: existingLessons.length + 1,
      });

      res.json({ lesson: serializeLesson(created), lessonId: created.id });
    } catch (error: unknown) {
      console.error('Campus add lesson route error:', error);
      res.status(500).json({ error: 'No se pudo agregar la lección.' });
    }
  });

  router.patch('/campus/courses/:courseId/lessons/:lessonId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden editar lecciones.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const lessonId = String(req.params.lessonId ?? '').trim();
      const b = (req.body ?? {}) as Record<string, unknown>;
      const updated = await upsertSqlCourseLesson({
        id: lessonId,
        courseId,
        order: Number(b.order) || 1,
        title: String(b.title ?? 'Lección').trim().slice(0, 160),
        moduleTitle: String(b.moduleTitle ?? 'Módulo 1').trim().slice(0, 120) || 'Módulo 1',
        durationMinutes: Math.max(1, Math.min(600, Math.round(Number(b.durationMinutes) || 15))),
        content: String(b.content ?? '').slice(0, 150000),
        videoUrl: sanitizeHttpsUrl(b.videoUrl),
        quizQuestion: String(b.quizQuestion ?? '').slice(0, 300),
        quizOptions: Array.isArray(b.quizOptions)
          ? b.quizOptions.map((o) => String(o).slice(0, 200)).slice(0, 4)
          : [],
        quizCorrectIndex: typeof b.quizCorrectIndex === 'number' ? b.quizCorrectIndex : -1,
      });
      res.json({ lesson: serializeLesson(updated) });
    } catch (error: unknown) {
      console.error('Campus update lesson route error:', error);
      res.status(500).json({ error: 'No se pudo actualizar la lección.' });
    }
  });

  router.delete('/campus/courses/:courseId/lessons/:lessonId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden eliminar lecciones.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const lessonId = String(req.params.lessonId ?? '').trim();
      await deleteSqlCourseLesson(courseId, lessonId);
      const course = await getSqlCourseById(courseId);
      if (course) {
        const remaining = await listSqlCourseLessons(courseId);
        await upsertSqlCourse({ ...course, lessonCount: remaining.length });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Campus delete lesson route error:', error);
      res.status(500).json({ error: 'No se pudo eliminar la lección.' });
    }
  });

  // =========================================================
  // STRUCTURE NODES (FASES -> ACTIVIDADES -> PANELES)
  // =========================================================

  router.get('/campus/courses/:courseId/structure-nodes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff, isApproved } = await resolveCallerRole(req);
      if (!isApproved) {
        res.status(403).json({ error: 'Cuenta pendiente de aprobación.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      if (!isStaff) {
        const enrollment = await getSqlEnrollmentById(`${req.user!.uid}_${courseId}`);
        if (!enrollment) {
          res.status(403).json({ error: 'No estás matriculado en este curso.' });
          return;
        }
      }
      const rows = await listSqlStructureNodes(courseId);
      res.json({ nodes: rows.map(serializeStructureNode) });
    } catch (error: unknown) {
      console.error('Campus list structure nodes error:', error);
      res.status(500).json({ error: 'No se pudo cargar la estructura del curso.' });
    }
  });

  router.post('/campus/courses/:courseId/structure-nodes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden editar la estructura.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const b = (req.body ?? {}) as Record<string, unknown>;
      const id =
        typeof b.id === 'string' && b.id.trim()
          ? b.id.trim().slice(0, 128)
          : `${String(b.nodeType ?? 'panel')}-${crypto.randomUUID().slice(0, 12)}`;

      const created = await upsertSqlStructureNode({
        id,
        courseId,
        nodeType: String(b.nodeType ?? 'panel').slice(0, 20),
        parentId: String(b.parentId ?? '').slice(0, 128),
        order: Number(b.order) || 1,
        title: String(b.title ?? 'Sin título').trim().slice(0, 160),
        description: String(b.description ?? '').slice(0, 600),
        panelType: String(b.panelType ?? '').slice(0, 40),
        content: String(b.content ?? '').slice(0, 150000),
        resourceUrl: sanitizeHttpsUrl(b.resourceUrl),
        dueDate: sanitizeDate(b.dueDate),
        quizQuestion: String(b.quizQuestion ?? '').slice(0, 300),
        quizOptions: Array.isArray(b.quizOptions)
          ? b.quizOptions.map((o) => String(o).slice(0, 200)).slice(0, 4)
          : [],
        quizCorrectIndex: typeof b.quizCorrectIndex === 'number' ? b.quizCorrectIndex : -1,
        examConfigJson: String(b.examConfigJson ?? '').slice(0, 50000),
      });

      res.json({ node: serializeStructureNode(created) });
    } catch (error: unknown) {
      console.error('Campus create structure node error:', error);
      res.status(500).json({ error: 'No se pudo guardar el elemento del curso.' });
    }
  });

  router.post('/campus/courses/:courseId/structure-nodes/seed', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden crear la estructura inicial.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const items = Array.isArray((req.body as Record<string, unknown>)?.nodes)
        ? ((req.body as Record<string, unknown>).nodes as Record<string, unknown>[])
        : [];
      const saved = [];
      for (const b of items) {
        const node = await upsertSqlStructureNode({
          id: String(b.id ?? `node-${crypto.randomUUID().slice(0, 10)}`).slice(0, 128),
          courseId,
          nodeType: String(b.nodeType ?? 'panel').slice(0, 20),
          parentId: String(b.parentId ?? '').slice(0, 128),
          order: Number(b.order) || 1,
          title: String(b.title ?? 'Sin título').slice(0, 160),
          description: String(b.description ?? '').slice(0, 600),
          panelType: String(b.panelType ?? '').slice(0, 40),
          content: String(b.content ?? '').slice(0, 150000),
          resourceUrl: sanitizeHttpsUrl(b.resourceUrl),
          dueDate: sanitizeDate(b.dueDate),
          quizQuestion: String(b.quizQuestion ?? '').slice(0, 300),
          quizOptions: Array.isArray(b.quizOptions)
            ? b.quizOptions.map((o) => String(o).slice(0, 200)).slice(0, 4)
            : [],
          quizCorrectIndex: typeof b.quizCorrectIndex === 'number' ? b.quizCorrectIndex : -1,
          examConfigJson: String(b.examConfigJson ?? '').slice(0, 50000),
        });
        saved.push(serializeStructureNode(node));
      }
      res.json({ nodes: saved });
    } catch (error: unknown) {
      console.error('Campus seed structure nodes error:', error);
      res.status(500).json({ error: 'No se pudo inicializar la estructura del curso.' });
    }
  });

  router.patch('/campus/courses/:courseId/structure-nodes/:nodeId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden editar bloques.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const nodeId = String(req.params.nodeId ?? '').trim();
      const existingNodes = await listSqlStructureNodes(courseId);
      const current = existingNodes.find((n) => n.id === nodeId);
      if (!current) {
        res.status(404).json({ error: 'Bloque no encontrado.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const updated = await upsertSqlStructureNode({
        id: current.id,
        courseId,
        nodeType: current.nodeType,
        parentId: current.parentId,
        order: typeof b.order === 'number' ? b.order : current.order,
        title: typeof b.title === 'string' ? b.title.trim().slice(0, 160) : current.title,
        description:
          typeof b.description === 'string' ? b.description.slice(0, 600) : current.description,
        panelType: typeof b.panelType === 'string' ? b.panelType.slice(0, 40) : current.panelType,
        content: typeof b.content === 'string' ? b.content.slice(0, 150000) : current.content,
        resourceUrl:
          b.resourceUrl !== undefined ? sanitizeHttpsUrl(b.resourceUrl) : current.resourceUrl,
        dueDate: b.dueDate !== undefined ? sanitizeDate(b.dueDate) : current.dueDate,
        quizQuestion:
          typeof b.quizQuestion === 'string' ? b.quizQuestion.slice(0, 300) : current.quizQuestion,
        quizOptions: Array.isArray(b.quizOptions)
          ? b.quizOptions.map((o) => String(o).slice(0, 200)).slice(0, 4)
          : parseJsonStringArray(current.quizOptionsJson, 4),
        quizCorrectIndex:
          typeof b.quizCorrectIndex === 'number' ? b.quizCorrectIndex : current.quizCorrectIndex,
        examConfigJson:
          typeof b.examConfigJson === 'string'
            ? b.examConfigJson.slice(0, 50000)
            : current.examConfigJson,
      });

      res.json({ node: serializeStructureNode(updated) });
    } catch (error: unknown) {
      console.error('Campus update structure node error:', error);
      res.status(500).json({ error: 'No se pudo actualizar el bloque.' });
    }
  });

  router.post('/campus/courses/:courseId/structure-nodes/delete', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const nodeIds = Array.isArray((req.body as Record<string, unknown>)?.nodeIds)
        ? ((req.body as Record<string, unknown>).nodeIds as unknown[])
            .map((id) => String(id).trim())
            .filter(Boolean)
        : [];
      await deleteSqlStructureNodes(courseId, nodeIds);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Campus delete structure nodes error:', error);
      res.status(500).json({ error: 'No se pudieron eliminar los bloques.' });
    }
  });

  // =========================================================
  // PANEL ENTRIES (FORUM & SUBMISSIONS)
  // =========================================================

  router.get('/campus/courses/:courseId/panel-entries', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff, isApproved } = await resolveCallerRole(req);
      if (!isApproved) {
        res.status(403).json({ error: 'Cuenta pendiente de aprobación.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      if (!isStaff) {
        const enrollment = await getSqlEnrollmentById(`${req.user!.uid}_${courseId}`);
        if (!enrollment) {
          res.status(403).json({ error: 'No estás matriculado en este curso.' });
          return;
        }
      }
      const rows = await listSqlPanelEntries(courseId, req.user!.uid, isStaff);
      res.json({ entries: rows.map(serializePanelEntry) });
    } catch (error: unknown) {
      console.error('Campus list panel entries error:', error);
      res.status(500).json({ error: 'No se pudieron cargar las participaciones y entregas.' });
    }
  });

  router.post('/campus/courses/:courseId/panel-entries', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { userRow, isStaff, isApproved } = await resolveCallerRole(req);
      if (!userRow || !isApproved) {
        res.status(403).json({ error: 'Cuenta pendiente de aprobación.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      if (!isStaff) {
        const enrollment = await getSqlEnrollmentById(`${req.user!.uid}_${courseId}`);
        if (!enrollment) {
          res.status(403).json({ error: 'No estás matriculado en este curso.' });
          return;
        }
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const panelId = String(b.panelId ?? '').trim().slice(0, 128);
      const content = String(b.content ?? '').trim().slice(0, 3000);
      if (!panelId || !content) {
        res.status(400).json({ error: 'Escribe el contenido de tu participación o entrega.' });
        return;
      }

      const created = await upsertSqlPanelEntry({
        id: `entry-${crypto.randomUUID().slice(0, 16)}`,
        courseId,
        panelId,
        entryType: b.entryType === 'forum_post' ? 'forum_post' : 'submission',
        authorUid: userRow.uid,
        authorName: userRow.displayName || 'Estudiante',
        authorCedula: userRow.cedula,
        authorRole: userRow.role,
        content,
        attachmentUrl: sanitizeHttpsUrl(b.attachmentUrl),
      });

      res.json({ entry: serializePanelEntry(created) });
    } catch (error: unknown) {
      console.error('Campus create panel entry error:', error);
      res.status(500).json({ error: 'No se pudo guardar tu participación.' });
    }
  });

  router.post('/campus/courses/:courseId/panel-entries/staff-graded', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { userRow, isStaff } = await resolveCallerRole(req);
      if (!userRow || !isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden registrar notas manuales.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const b = (req.body ?? {}) as Record<string, unknown>;
      const panelId = String(b.panelId ?? '').trim().slice(0, 128);
      const studentUid = String(b.studentUid ?? '').trim().slice(0, 128);
      const gradeScore = Number(b.gradeScore);
      if (!panelId || !studentUid || Number.isNaN(gradeScore) || gradeScore < 0 || gradeScore > 100) {
        res.status(400).json({ error: 'Datos de calificación inválidos.' });
        return;
      }

      const created = await upsertSqlPanelEntry({
        id: `grade-${crypto.randomUUID().slice(0, 16)}`,
        courseId,
        panelId,
        entryType: 'submission',
        authorUid: studentUid,
        authorName: String(b.studentName ?? 'Estudiante').slice(0, 160),
        authorCedula: String(b.studentCedula ?? '').slice(0, 15),
        authorRole: 'student',
        content: String(b.content ?? 'Calificación registrada directamente por el docente.').slice(0, 3000),
        attachmentUrl: '',
        gradeScore,
        gradeFeedback: String(b.gradeFeedback ?? '').slice(0, 1500),
        gradedByName: String(b.gradedByName ?? userRow.displayName ?? 'Docente').slice(0, 160),
        gradedAtIso: new Date().toISOString(),
      });

      res.json({ entry: serializePanelEntry(created) });
    } catch (error: unknown) {
      console.error('Campus staff graded entry error:', error);
      res.status(500).json({ error: 'No se pudo registrar la calificación.' });
    }
  });

  router.patch('/campus/courses/:courseId/panel-entries/:entryId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      const courseId = String(req.params.courseId ?? '').trim();
      const entryId = String(req.params.entryId ?? '').trim();
      const existing = await getSqlPanelEntryById(courseId, entryId);
      if (!existing) {
        res.status(404).json({ error: 'Entrega no encontrada.' });
        return;
      }
      if (!isStaff) {
        if (existing.authorUid !== req.user!.uid) {
          res.status(403).json({ error: 'No autorizado para editar esta entrega.' });
          return;
        }
        if (existing.gradeScore !== null) {
          res.status(403).json({ error: 'Esta entrega ya fue calificada y no puede editarse.' });
          return;
        }
        if (
          existing.entryType === 'submission' &&
          Date.now() - existing.createdAt.getTime() > 5 * 60 * 1000
        ) {
          res.status(403).json({ error: 'El límite de 5 minutos para editar ya finalizó.' });
          return;
        }
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const content = String(b.content ?? existing.content).trim().slice(0, 3000);
      const updated = await upsertSqlPanelEntry({
        id: existing.id,
        courseId,
        panelId: existing.panelId,
        entryType: existing.entryType,
        authorUid: existing.authorUid,
        authorName: existing.authorName,
        authorCedula: existing.authorCedula,
        authorRole: existing.authorRole,
        content,
        attachmentUrl:
          b.attachmentUrl !== undefined ? sanitizeHttpsUrl(b.attachmentUrl) : existing.attachmentUrl,
      });

      res.json({ entry: serializePanelEntry(updated) });
    } catch (error: unknown) {
      console.error('Campus update panel entry error:', error);
      res.status(500).json({ error: 'No se pudo actualizar la entrega.' });
    }
  });

  router.patch('/campus/courses/:courseId/panel-entries/:entryId/grade', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { userRow, isStaff } = await resolveCallerRole(req);
      if (!userRow || !isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden calificar entregas.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const entryId = String(req.params.entryId ?? '').trim();
      const b = (req.body ?? {}) as Record<string, unknown>;
      const gradeScore = Number(b.gradeScore);
      if (Number.isNaN(gradeScore) || gradeScore < 0 || gradeScore > 100) {
        res.status(400).json({ error: 'Calificación fuera de rango (0 a 100).' });
        return;
      }
      const updated = await gradeSqlPanelEntry({
        courseId,
        entryId,
        gradeScore,
        gradeFeedback: String(b.gradeFeedback ?? '').slice(0, 1500),
        gradedByName: String(b.gradedByName ?? userRow.displayName ?? 'Docente').slice(0, 160),
        gradedAtIso: new Date().toISOString(),
      });
      if (!updated) {
        res.status(404).json({ error: 'Entrega no encontrada.' });
        return;
      }
      res.json({ entry: serializePanelEntry(updated) });
    } catch (error: unknown) {
      console.error('Campus grade panel entry error:', error);
      res.status(500).json({ error: 'No se pudo calificar la entrega.' });
    }
  });

  router.delete('/campus/courses/:courseId/panel-entries/:entryId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      const courseId = String(req.params.courseId ?? '').trim();
      const entryId = String(req.params.entryId ?? '').trim();
      const existing = await getSqlPanelEntryById(courseId, entryId);
      if (!existing) {
        res.json({ ok: true });
        return;
      }
      if (!isStaff) {
        if (existing.authorUid !== req.user!.uid) {
          res.status(403).json({ error: 'No autorizado para eliminar este registro.' });
          return;
        }
        if (existing.gradeScore !== null) {
          res.status(403).json({ error: 'Esta entrega ya fue calificada y no puede eliminarse.' });
          return;
        }
        if (
          existing.entryType === 'submission' &&
          Date.now() - existing.createdAt.getTime() > 5 * 60 * 1000
        ) {
          res.status(403).json({ error: 'El límite de 5 minutos para eliminar ya finalizó.' });
          return;
        }
      }
      await deleteSqlPanelEntry(courseId, entryId);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Campus delete panel entry error:', error);
      res.status(500).json({ error: 'No se pudo eliminar el registro.' });
    }
  });

  // =========================================================
  // ENROLLMENTS
  // =========================================================

  router.get('/campus/enrollments/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await listSqlEnrollments(req.user!.uid, false);
      res.json({ enrollments: rows.map(serializeEnrollment) });
    } catch (error: unknown) {
      console.error('Campus list my enrollments error:', error);
      res.status(500).json({ error: 'No se pudieron cargar tus matrículas.' });
    }
  });

  router.get('/campus/enrollments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Acceso restringido a personal docente o administrador.' });
        return;
      }
      const rows = await listSqlEnrollments(req.user!.uid, true);
      res.json({ enrollments: rows.map(serializeEnrollment) });
    } catch (error: unknown) {
      console.error('Campus list all enrollments error:', error);
      res.status(500).json({ error: 'No se pudieron cargar las matrículas.' });
    }
  });

  router.post('/campus/enrollments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden matricular estudiantes.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const userId = String(b.userId ?? '').trim();
      const courseId = String(b.courseId ?? '').trim();
      if (!userId || !courseId) {
        res.status(400).json({ error: 'Selecciona un estudiante y un curso.' });
        return;
      }
      const student = await getUserByUid(userId);
      const course = await getSqlCourseById(courseId);
      if (!student || !course) {
        res.status(404).json({ error: 'Estudiante o curso no encontrado.' });
        return;
      }
      const id = `${student.uid}_${course.id}`;
      const existing = await getSqlEnrollmentById(id);
      if (existing) {
        res.json({ enrollment: serializeEnrollment(existing) });
        return;
      }
      const created = await upsertSqlEnrollment({
        id,
        userId: student.uid,
        userCedula: student.cedula,
        userName: student.displayName,
        userEmail: student.email,
        courseId: course.id,
        courseTitle: course.title,
        paymentReference: String(b.paymentReference ?? 'MATRICULA-ULEP').slice(0, 80),
        status: 'active',
        completedLessonIds: [],
        progressPercent: 0,
      });
      res.json({ enrollment: serializeEnrollment(created) });
    } catch (error: unknown) {
      console.error('Campus create enrollment error:', error);
      res.status(500).json({ error: 'No se pudo asignar el curso al estudiante.' });
    }
  });

  router.patch('/campus/enrollments/:enrollmentId/progress', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      const enrollmentId = String(req.params.enrollmentId ?? '').trim();
      const existing = await getSqlEnrollmentById(enrollmentId);
      if (!existing) {
        res.status(404).json({ error: 'Matrícula no encontrada.' });
        return;
      }
      if (!isStaff && existing.userId !== req.user!.uid) {
        res.status(403).json({ error: 'No autorizado para actualizar esta matrícula.' });
        return;
      }
      if (!isStaff && existing.status === 'completed') {
        res.json({ enrollment: serializeEnrollment(existing) });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const completedLessonIds = Array.isArray(b.completedLessonIds)
        ? Array.from(new Set(b.completedLessonIds.map((v) => String(v).slice(0, 128)))).slice(0, 100)
        : parseJsonStringArray(existing.completedLessonIdsJson, 100);
      const progressPercent = Math.max(0, Math.min(100, Math.round(Number(b.progressPercent) || 0)));
      const status = progressPercent >= 100 ? 'completed' : 'active';

      const updated = await upsertSqlEnrollment({
        id: existing.id,
        userId: existing.userId,
        userCedula: existing.userCedula,
        userName: existing.userName,
        userEmail: existing.userEmail,
        courseId: existing.courseId,
        courseTitle: existing.courseTitle,
        paymentReference: existing.paymentReference,
        status,
        completedLessonIds,
        progressPercent,
      });

      res.json({ enrollment: serializeEnrollment(updated) });
    } catch (error: unknown) {
      console.error('Campus update enrollment progress error:', error);
      res.status(500).json({ error: 'No se pudo actualizar el progreso del curso.' });
    }
  });

  router.delete('/campus/enrollments/:enrollmentId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden retirar matrículas.' });
        return;
      }
      const enrollmentId = String(req.params.enrollmentId ?? '').trim();
      await deleteSqlEnrollment(enrollmentId);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Campus delete enrollment error:', error);
      res.status(500).json({ error: 'No se pudo eliminar la matrícula.' });
    }
  });

  // =========================================================
  // TEACHER NOTES & AUDIT LOGS
  // =========================================================

  router.get('/campus/teacher-notes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Acceso restringido a personal docente.' });
        return;
      }
      const rows = await listSqlTeacherNotes();
      res.json({ notes: rows.map(serializeTeacherNote) });
    } catch (error: unknown) {
      console.error('Campus list teacher notes error:', error);
      res.status(500).json({ error: 'No se pudieron cargar las notas.' });
    }
  });

  router.post('/campus/teacher-notes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { userRow, isStaff } = await resolveCallerRole(req);
      if (!userRow || !isStaff) {
        res.status(403).json({ error: 'Solo personal docente puede crear notas.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const content = String(b.content ?? '').trim().slice(0, 1500);
      if (content.length < 2) {
        res.status(400).json({ error: 'Escribe el contenido de la nota.' });
        return;
      }
      const created = await insertSqlTeacherNote({
        id: `note-${crypto.randomUUID().slice(0, 16)}`,
        studentId: String(b.studentId ?? '').slice(0, 128),
        studentCedula: String(b.studentCedula ?? '').slice(0, 15),
        studentName: String(b.studentName ?? '').slice(0, 160),
        authorUid: userRow.uid,
        authorName: userRow.displayName || 'Docente',
        authorCedula: userRow.cedula,
        content,
      });
      res.json({ note: created ? serializeTeacherNote(created) : null });
    } catch (error: unknown) {
      console.error('Campus create teacher note error:', error);
      res.status(500).json({ error: 'No se pudo guardar la nota.' });
    }
  });

  router.delete('/campus/teacher-notes/:noteId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Solo personal docente puede eliminar notas.' });
        return;
      }
      const noteId = String(req.params.noteId ?? '').trim();
      await deleteSqlTeacherNote(noteId);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Campus delete teacher note error:', error);
      res.status(500).json({ error: 'No se pudo eliminar la nota.' });
    }
  });

  router.get('/campus/audit-logs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { isStaff } = await resolveCallerRole(req);
      if (!isStaff) {
        res.status(403).json({ error: 'Acceso restringido a personal docente.' });
        return;
      }
      const rows = await listSqlAuditLogs();
      res.json({ logs: rows.map(serializeAuditLog) });
    } catch (error: unknown) {
      console.error('Campus list audit logs error:', error);
      res.status(500).json({ error: 'No se pudo cargar la bitácora.' });
    }
  });

  router.post('/campus/audit-logs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { userRow, isStaff } = await resolveCallerRole(req);
      if (!userRow || !isStaff) {
        res.status(403).json({ error: 'Acceso restringido a personal docente.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const created = await insertSqlAuditLog({
        id: `log-${crypto.randomUUID().slice(0, 16)}`,
        actorUid: userRow.uid,
        actorName: userRow.displayName || 'Docente',
        actorCedula: userRow.cedula,
        actorRole: userRow.role === 'admin' ? 'admin' : 'teacher',
        action: String(b.action ?? 'Acción').slice(0, 80),
        targetType: String(b.targetType ?? 'course').slice(0, 40),
        targetName: String(b.targetName ?? 'Campus').slice(0, 160),
        details: String(b.details ?? '').slice(0, 1000),
        ipAddress: extractClientIp(req),
        deviceInfo: String(b.deviceInfo ?? req.headers['user-agent'] ?? 'Navegador').slice(0, 260),
      });
      res.json({ log: created ? serializeAuditLog(created) : null });
    } catch (error: unknown) {
      console.error('Campus create audit log error:', error);
      res.status(500).json({ error: 'No se pudo registrar la auditoría.' });
    }
  });

  return router;
}
