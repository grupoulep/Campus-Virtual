import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { createCampusRouter } from './src/server/campusRoutes.ts';
import {
  createAccountRecoveryRequest,
  createRegistrationEmailVerification,
  deleteSqlCourse,
  deleteSqlPanelEntry,
  deleteSqlStructureNodes,
  findSqlUserByCedula,
  getLatestActiveRecoveryRequest,
  getLatestPendingRegistrationVerification,
  getSqlPanelEntryById,
  getSqlStorageCapacity,
  getSqlSystemStatus,
  getUserByUid,
  gradeSqlPanelEntry,
  incrementRecoveryAttempts,
  incrementRegistrationVerificationAttempts,
  insertSqlAuditLog,
  insertSqlTeacherNote,
  listSqlCampusUsers,
  listSqlCourses,
  listSqlEnrollments,
  listSqlPanelEntries,
  listSqlRecoveryRequests,
  listSqlStructureNodes,
  markRecoveryRequestVerified,
  markRegistrationVerificationVerified,
  resolveSqlRecoveryRequest,
  SQL_MAINTENANCE_THRESHOLD_PERCENT,
  upsertCampusUser,
  upsertSqlCourse,
  upsertSqlEnrollment,
  upsertSqlPanelEntry,
  upsertSqlStructureNode,
} from './src/db/campusQueries.ts';
import {
  getResendDiagnostics,
  isResendConfigured,
  sendRecoveryCodeEmail,
  sendRegistrationVerificationCodeEmail,
  sendResendTestEmail,
} from './src/lib/resendEmail.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_ADMIN_EMAIL = '902050377@campus.fundacionulep.fun';
const COURSE_COVER_UPLOAD_DIR = path.resolve(__dirname, 'public', 'assets', 'uploads');
const MAX_COVER_UPLOAD_BYTES = 2 * 1024 * 1024;
const RECOVERY_CODE_TTL_MINUTES = 15;
const RECOVERY_MAX_ATTEMPTS = 5;
const REGISTRATION_CODE_TTL_MINUTES = 15;
const REGISTRATION_MAX_ATTEMPTS = 3;

const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const current = rateLimitBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) {
    return false;
  }
  current.count += 1;
  return true;
}

type OtpPurpose = 'recovery' | 'registration';

function hashScopedOtpCode(purpose: OtpPurpose, code: string, salt: string): string {
  return crypto.scryptSync(`${purpose}:${code}`, salt, 32).toString('hex');
}

function verifyScopedOtpCode(
  purpose: OtpPurpose,
  code: string,
  salt: string,
  expectedHex: string
): boolean {
  const derived = Buffer.from(hashScopedOtpCode(purpose, code, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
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

function validateImageMagicBytes(buffer: Buffer, mimeSubtype: 'jpeg' | 'png' | 'webp'): boolean {
  if (mimeSubtype === 'jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeSubtype === 'png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeSubtype === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

async function isStaffRequest(req: AuthRequest): Promise<boolean> {
  const email = (req.user?.email ?? '').toLowerCase();
  if (email === PRIMARY_ADMIN_EMAIL) return true;
  if (!req.user?.uid) return false;
  const userRow = await getUserByUid(req.user.uid);
  return (
    userRow !== null &&
    userRow.accountStatus === 'approved' &&
    (userRow.role === 'admin' || userRow.role === 'teacher')
  );
}

async function requireWriteCapacity(
  req: AuthRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  try {
    const capacity = await getSqlStorageCapacity();
    if (!capacity.maintenanceActive) {
      next();
      return;
    }
    if (await isStaffRequest(req)) {
      next();
      return;
    }
    res.status(503).json({
      error: 'La plataforma se encuentra en mantenimiento.',
      code: 'MAINTENANCE_MODE',
    });
  } catch {
    next();
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.json({ limit: '5mb' }));

  const configuredCorsOrigins = (process.env.CORS_ALLOWED_ORIGIN || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const isAllowedOrigin = (origin: string): boolean => {
    const normalized = origin.trim().replace(/\/+$/, '');
    if (
      normalized === 'https://fundacionulep.fun' ||
      normalized === 'https://www.fundacionulep.fun' ||
      /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(normalized)
    ) {
      return true;
    }
    return configuredCorsOrigins.includes(normalized);
  };

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'fundacion-ulep-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', createCampusRouter());

  app.use(
    '/assets/uploads',
    (_req, res, next) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    },
    express.static(COURSE_COVER_UPLOAD_DIR, {
      maxAge: '7d',
      dotfiles: 'deny',
      index: false,
    })
  );

  app.post('/api/uploads/course-cover', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden subir portadas.' });
        return;
      }
      const body = (req.body ?? {}) as { dataUrl?: unknown };
      const raw = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
      const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(raw);
      if (!match) {
        res.status(400).json({ error: 'Formato no admitido. Usa una imagen JPG, PNG o WebP.' });
        return;
      }
      const subtype = match[1] as 'jpeg' | 'png' | 'webp';
      const base64Payload = match[2];
      const buffer = Buffer.from(base64Payload, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_COVER_UPLOAD_BYTES) {
        res.status(413).json({ error: 'La imagen supera el límite permitido de 2 MB.' });
        return;
      }
      if (!validateImageMagicBytes(buffer, subtype)) {
        res.status(400).json({ error: 'El archivo no corresponde a una imagen válida.' });
        return;
      }
      const ext = subtype === 'jpeg' ? 'jpg' : subtype;
      const fileName = `course-${crypto.randomUUID()}.${ext}`;
      await fs.mkdir(COURSE_COVER_UPLOAD_DIR, { recursive: true });
      await fs.writeFile(path.join(COURSE_COVER_UPLOAD_DIR, fileName), buffer);
      res.json({ url: `/assets/uploads/${fileName}` });
    } catch (error: unknown) {
      console.error('Upload course cover error:', error);
      res.status(500).json({ error: 'No se pudo guardar la imagen del curso.' });
    }
  });

  app.get('/api/client-meta', (req, res) => {
    const ipAddress = extractClientIp(req) === 'unknown' ? 'Desconocida' : extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 240);
    res.json({ ipAddress, userAgent });
  });

  // Public account recovery via Resend unique 6-digit code (no Firebase Admin IAM calls)
  app.post('/api/auth/recovery/request', async (req, res) => {
    try {
      const ip = extractClientIp(req);
      if (!checkRateLimit(`recovery-req-ip:${ip}`, 8, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Demasiados intentos recientes. Espera 15 minutos antes de solicitar otro código.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const cedula = String(body.cedula ?? '').replace(/\D+/g, '').slice(0, 15);

      if (!/^[0-9]{5,15}$/.test(cedula)) {
        res.status(400).json({ error: 'Ingresa un número de cédula válido (5 a 15 dígitos).' });
        return;
      }

      if (!checkRateLimit(`recovery-req-cc:${cedula}`, 4, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Ya enviamos códigos recientes para esta cédula. Espera unos minutos antes de reintentar.',
        });
        return;
      }

      if (!isResendConfigured()) {
        res.status(503).json({
          error:
            'El servicio de correo Resend aún no está configurado en el servidor (falta RESEND_API_KEY).',
        });
        return;
      }

      const genericSuccess =
        'Si existe una cuenta registrada con esta cédula, enviamos un código único de 6 dígitos al correo electrónico registrado en tu cuenta (válido por 15 minutos).';

      const matchedUser = await findSqlUserByCedula(cedula);
      const registeredEmail = matchedUser?.contactEmail?.trim().toLowerCase() ?? '';
      if (!matchedUser || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(registeredEmail)) {
        // Non-enumerating response: do not reveal whether account exists or expose email
        res.json({ ok: true, message: genericSuccess });
        return;
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const salt = crypto.randomBytes(16).toString('hex');
      const codeHash = hashScopedOtpCode('recovery', code, salt);
      const referenceCode = `REC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const expiresAt = new Date(Date.now() + RECOVERY_CODE_TTL_MINUTES * 60 * 1000);

      await createAccountRecoveryRequest({
        id: crypto.randomUUID(),
        referenceCode,
        uid: matchedUser.uid,
        cedula: matchedUser.cedula,
        displayName: matchedUser.displayName || 'Estudiante',
        contactEmail: registeredEmail,
        codeSalt: salt,
        codeHash,
        expiresAt,
      });

      const emailResult = await sendRecoveryCodeEmail({
        toEmail: registeredEmail,
        displayName: matchedUser.displayName || 'Estudiante',
        cedula: matchedUser.cedula,
        code,
        expiresMinutes: RECOVERY_CODE_TTL_MINUTES,
      });

      if (!emailResult.ok) {
        console.error('Resend recovery email failed:', emailResult.error);
        res.status(502).json({
          error:
            emailResult.error ||
            'No fue posible enviar el correo con Resend en este momento. Verifica RESEND_API_KEY y RESEND_FROM_EMAIL.',
        });
        return;
      }

      res.json({ ok: true, message: genericSuccess });
    } catch (error: unknown) {
      console.error('Recovery request route error:', error);
      res.status(500).json({ error: 'No se pudo procesar la solicitud de recuperación.' });
    }
  });

  app.post('/api/auth/recovery/verify', async (req, res) => {
    try {
      const ip = extractClientIp(req);
      if (!checkRateLimit(`recovery-ver-ip:${ip}`, 15, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Demasiados intentos de verificación. Espera unos minutos e intenta de nuevo.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const cedula = String(body.cedula ?? '').replace(/\D+/g, '').slice(0, 15);
      const code = String(body.code ?? '').replace(/\D+/g, '').slice(0, 6);

      if (!/^[0-9]{5,15}$/.test(cedula) || !/^[0-9]{6}$/.test(code)) {
        res.status(400).json({ error: 'Ingresa tu cédula y el código único de 6 dígitos.' });
        return;
      }

      const activeRequest = await getLatestActiveRecoveryRequest(cedula);
      if (!activeRequest) {
        res.status(400).json({
          error: 'Código inválido o expirado. Solicita un nuevo código de verificación.',
        });
        return;
      }

      if (activeRequest.expiresAt.getTime() <= Date.now()) {
        await incrementRecoveryAttempts(activeRequest.id, true);
        res.status(400).json({
          error: 'El código único venció (15 minutos). Solicita uno nuevo.',
          remainingAttempts: 0,
          locked: true,
        });
        return;
      }

      if (activeRequest.attempts >= RECOVERY_MAX_ATTEMPTS) {
        await incrementRecoveryAttempts(activeRequest.id, true);
        res.status(400).json({
          error: 'Se superó el máximo de intentos para este código. Solicita uno nuevo.',
          remainingAttempts: 0,
          locked: true,
        });
        return;
      }

      const isValid = verifyScopedOtpCode(
        'recovery',
        code,
        activeRequest.codeSalt,
        activeRequest.codeHash
      );
      if (!isValid) {
        const nextAttempts = activeRequest.attempts + 1;
        const remaining = Math.max(0, RECOVERY_MAX_ATTEMPTS - nextAttempts);
        const locked = remaining === 0;
        await incrementRecoveryAttempts(activeRequest.id, locked);
        res.status(400).json({
          error: locked
            ? 'Código bloqueado por demasiados intentos fallidos. Solicita un código nuevo.'
            : `El código ingresado es incorrecto. Te ${remaining === 1 ? 'queda 1 intento' : `quedan ${remaining} intentos`}.`,
          remainingAttempts: remaining,
          locked,
        });
        return;
      }

      const resetToken = `rst_${crypto.randomBytes(32).toString('base64url')}`;
      const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
      const resetTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

      const verified = await markRecoveryRequestVerified(
        activeRequest.id,
        resetTokenHash,
        resetTokenExpiresAt
      );
      if (!verified) {
        res.status(500).json({ error: 'No fue posible confirmar el código de recuperación.' });
        return;
      }

      res.json({
        ok: true,
        resetToken,
        referenceCode: verified.referenceCode,
        maskedEmail: maskEmailAddress(verified.contactEmail),
        message: 'Código verificado correctamente. Ahora puedes crear tu nueva contraseña.',
      });
    } catch (error: unknown) {
      console.error('Recovery verify route error:', error);
      res.status(500).json({ error: 'No se pudo verificar el código de recuperación.' });
    }
  });

  // Public student registration email verification via Resend 6-digit code (max 3 attempts)
  app.post('/api/auth/register/send-code', async (req, res) => {
    try {
      const ip = extractClientIp(req);
      if (!checkRateLimit(`reg-send-ip:${ip}`, 10, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Demasiados envíos recientes. Espera unos minutos antes de solicitar otro código.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const cedula = String(body.cedula ?? '').replace(/\D+/g, '').slice(0, 15);
      const contactEmail = String(body.contactEmail ?? '').trim().toLowerCase().slice(0, 160);
      const displayName = String(body.displayName ?? '').trim().slice(0, 160);

      if (!/^[0-9]{5,15}$/.test(cedula)) {
        res.status(400).json({ error: 'Ingresa un número de cédula válido (5 a 15 dígitos).' });
        return;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido para recibir el código.' });
        return;
      }

      if (!checkRateLimit(`reg-send-cc:${cedula}`, 4, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Ya enviamos códigos recientes para esta cédula. Revisa tu correo o espera unos minutos.',
        });
        return;
      }

      if (!isResendConfigured()) {
        res.status(503).json({
          error:
            'El servicio de correo Resend no está configurado en el servidor (falta RESEND_API_KEY).',
        });
        return;
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const salt = crypto.randomBytes(16).toString('hex');
      const codeHash = hashScopedOtpCode('registration', code, salt);
      const expiresAt = new Date(Date.now() + REGISTRATION_CODE_TTL_MINUTES * 60 * 1000);

      await createRegistrationEmailVerification({
        id: crypto.randomUUID(),
        cedula,
        contactEmail,
        displayName: displayName || 'Aspirante',
        codeSalt: salt,
        codeHash,
        maxAttempts: REGISTRATION_MAX_ATTEMPTS,
        expiresAt,
      });

      const emailResult = await sendRegistrationVerificationCodeEmail({
        toEmail: contactEmail,
        displayName: displayName || 'Aspirante',
        cedula,
        code,
        expiresMinutes: REGISTRATION_CODE_TTL_MINUTES,
        maxAttempts: REGISTRATION_MAX_ATTEMPTS,
      });

      if (!emailResult.ok) {
        console.error('Resend registration verification email failed:', emailResult.error);
        res.status(502).json({
          error:
            emailResult.error ||
            'No fue posible enviar el código de verificación con Resend. Verifica la configuración de correo en el servidor.',
        });
        return;
      }

      res.json({
        ok: true,
        maxAttempts: REGISTRATION_MAX_ATTEMPTS,
        expiresMinutes: REGISTRATION_CODE_TTL_MINUTES,
        message: `Enviamos un código de 6 dígitos a ${contactEmail}. Tienes ${REGISTRATION_MAX_ATTEMPTS} intentos para verificarlo y completar tu registro.`,
      });
    } catch (error: unknown) {
      console.error('Registration send-code route error:', error);
      res.status(500).json({ error: 'No se pudo enviar el código de verificación.' });
    }
  });

  app.post('/api/auth/register/verify-code', async (req, res) => {
    try {
      const ip = extractClientIp(req);
      if (!checkRateLimit(`reg-ver-ip:${ip}`, 20, 15 * 60 * 1000)) {
        res.status(429).json({
          error: 'Demasiados intentos de verificación. Espera unos minutos e intenta de nuevo.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const cedula = String(body.cedula ?? '').replace(/\D+/g, '').slice(0, 15);
      const contactEmail = String(body.contactEmail ?? '').trim().toLowerCase().slice(0, 160);
      const code = String(body.code ?? '').replace(/\D+/g, '').slice(0, 6);

      if (
        !/^[0-9]{5,15}$/.test(cedula) ||
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail) ||
        !/^[0-9]{6}$/.test(code)
      ) {
        res.status(400).json({ error: 'Ingresa el código completo de 6 dígitos enviado a tu correo.' });
        return;
      }

      const pending = await getLatestPendingRegistrationVerification(cedula, contactEmail);
      if (!pending) {
        res.status(400).json({
          error: 'No hay un código activo o ya superaste los intentos permitidos. Solicita un código nuevo.',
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

      const isValid = verifyScopedOtpCode(
        'registration',
        code,
        pending.codeSalt,
        pending.codeHash
      );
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
      res.json({
        ok: true,
        verified: true,
        message: 'Correo electrónico verificado correctamente.',
      });
    } catch (error: unknown) {
      console.error('Registration verify-code route error:', error);
      res.status(500).json({ error: 'No se pudo verificar el código de registro.' });
    }
  });

  app.get('/api/sql/recovery-requests', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso restringido a personal docente o administrador.' });
        return;
      }
      const requests = await listSqlRecoveryRequests();
      res.json({ requests });
    } catch (error: unknown) {
      console.error('SQL list recovery requests route error:', error);
      res.status(500).json({ error: 'Error al consultar solicitudes de recuperación.' });
    }
  });

  app.patch('/api/sql/recovery-requests/:id/resolve', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Solo personal autorizado puede resolver solicitudes.' });
        return;
      }
      const id = String(req.params.id ?? '').trim();
      if (!id) {
        res.status(400).json({ error: 'ID de solicitud inválido.' });
        return;
      }
      const staffUser = req.user?.uid ? await getUserByUid(req.user.uid) : null;
      const resolvedByName = staffUser?.displayName || 'Administrador';
      const updated = await resolveSqlRecoveryRequest(id, resolvedByName);
      if (!updated) {
        res.status(404).json({ error: 'Solicitud no encontrada.' });
        return;
      }
      res.json({ request: updated });
    } catch (error: unknown) {
      console.error('SQL resolve recovery request route error:', error);
      res.status(500).json({ error: 'No se pudo actualizar la solicitud de recuperación.' });
    }
  });

  app.get('/api/sql/capacity', async (_req, res) => {
    try {
      const capacity = await getSqlStorageCapacity();
      res.json({
        maintenanceActive: capacity.maintenanceActive,
        thresholdPercent: capacity.thresholdPercent,
        checkedAtIso: capacity.checkedAtIso,
      });
    } catch {
      res.json({
        maintenanceActive: false,
        thresholdPercent: SQL_MAINTENANCE_THRESHOLD_PERCENT,
        checkedAtIso: new Date().toISOString(),
      });
    }
  });

  app.get('/api/sql/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso restringido a personal docente o administrador.' });
        return;
      }
      const status = await getSqlSystemStatus();
      res.json(status);
    } catch (error: unknown) {
      console.error('SQL system status route error:', error);
      res.status(503).json({
        connected: false,
        checkedAtIso: new Date().toISOString(),
        error:
          error instanceof Error
            ? error.message
            : 'No fue posible establecer conexión con la base de datos SQL.',
      });
    }
  });

  app.get('/api/sql/email-status', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso restringido a personal docente o administrador.' });
        return;
      }
      const diagnostics = await getResendDiagnostics();
      res.json(diagnostics);
    } catch (error: unknown) {
      console.error('Resend email status route error:', error);
      res.status(500).json({ error: 'No fue posible consultar el estado de Resend.' });
    }
  });

  app.post('/api/sql/email-test', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Solo personal autorizado puede enviar correos de prueba.' });
        return;
      }
      const uid = req.user?.uid ?? 'staff';
      if (!checkRateLimit(`email-test:${uid}`, 5, 10 * 60 * 1000)) {
        res.status(429).json({ error: 'Espera unos minutos antes de enviar otro correo de prueba.' });
        return;
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      const toEmail = String(body.toEmail ?? '').trim().toLowerCase().slice(0, 160);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(toEmail)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
        return;
      }
      const staffUser = req.user?.uid ? await getUserByUid(req.user.uid) : null;
      const result = await sendResendTestEmail({
        toEmail,
        requestedByName: staffUser?.displayName || 'Administrador',
      });
      if (!result.ok) {
        res.status(502).json({
          ok: false,
          fromEmail: result.fromEmail,
          error: result.error || 'Resend rechazó el envío del correo de prueba.',
        });
        return;
      }
      res.json({
        ok: true,
        id: result.id,
        fromEmail: result.fromEmail,
        message: `Correo de prueba enviado a ${toEmail} desde ${result.fromEmail} (ID: ${result.id ?? 'ok'}).`,
      });
    } catch (error: unknown) {
      console.error('Resend email test route error:', error);
      res.status(500).json({ error: 'No se pudo enviar el correo de prueba.' });
    }
  });

  // Sync authenticated Firebase user into Cloud SQL PostgreSQL (atomic upsert)
  app.post('/api/sql/users/sync', requireAuth, requireWriteCapacity, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const body = (req.body ?? {}) as Record<string, unknown>;
      const existingUser = await getUserByUid(uid);
      const isPrimaryAdmin = email.toLowerCase() === PRIMARY_ADMIN_EMAIL;
      const safeRole = isPrimaryAdmin
        ? 'admin'
        : existingUser?.role === 'admin' || existingUser?.role === 'teacher'
        ? existingUser.role
        : 'student';
      const safeStatus = isPrimaryAdmin
        ? 'approved'
        : existingUser?.accountStatus ?? (typeof body.accountStatus === 'string' ? body.accountStatus : 'pending');

      const user = await upsertCampusUser({
        uid,
        email,
        cedula: typeof body.cedula === 'string' ? body.cedula.slice(0, 15) : existingUser?.cedula ?? '',
        firstName: typeof body.firstName === 'string' ? body.firstName.slice(0, 60) : existingUser?.firstName ?? '',
        secondName: typeof body.secondName === 'string' ? body.secondName.slice(0, 60) : existingUser?.secondName ?? '',
        firstLastName:
          typeof body.firstLastName === 'string' ? body.firstLastName.slice(0, 60) : existingUser?.firstLastName ?? '',
        secondLastName:
          typeof body.secondLastName === 'string'
            ? body.secondLastName.slice(0, 60)
            : existingUser?.secondLastName ?? '',
        displayName:
          typeof body.displayName === 'string' ? body.displayName.slice(0, 160) : existingUser?.displayName ?? '',
        phone: typeof body.phone === 'string' ? body.phone.slice(0, 20) : existingUser?.phone ?? '',
        birthDate: typeof body.birthDate === 'string' ? body.birthDate.slice(0, 10) : existingUser?.birthDate ?? '',
        issueDate: typeof body.issueDate === 'string' ? body.issueDate.slice(0, 10) : existingUser?.issueDate ?? '',
        contactEmail:
          typeof body.contactEmail === 'string' ? body.contactEmail.slice(0, 160) : existingUser?.contactEmail ?? '',
        photoUrl: typeof body.photoURL === 'string' ? body.photoURL.slice(0, 500) : existingUser?.photoUrl ?? '',
        role: safeRole,
        accountStatus: safeStatus,
        program: typeof body.program === 'string' ? body.program.slice(0, 120) : existingUser?.program ?? '',
        bio: typeof body.bio === 'string' ? body.bio.slice(0, 400) : existingUser?.bio ?? '',
      });

      const { passwordHash: _ph, passwordSalt: _ps, ...safeUser } = user;
      res.json({ user: safeUser });
    } catch (error: unknown) {
      console.error('SQL user sync route error:', error);
      const message = error instanceof Error ? error.message : 'Error al sincronizar usuario.';
      res.status(500).json({ error: message });
    }
  });

  app.post(
    '/api/sql/users/sync-batch',
    requireAuth,
    requireWriteCapacity,
    async (req: AuthRequest, res) => {
      try {
        if (!(await isStaffRequest(req))) {
          res.status(403).json({ error: 'Acceso restringido a personal docente o administrador.' });
          return;
        }
        const body = (req.body ?? {}) as Record<string, unknown>;
        const rawUsers = Array.isArray(body.users) ? body.users.slice(0, 200) : [];
        let syncedCount = 0;

        const callerUid = req.user?.uid;
        const callerEmail = (req.user?.email ?? '').toLowerCase();
        const callerRecord = callerUid ? await getUserByUid(callerUid) : null;
        const callerIsAdmin = callerEmail === PRIMARY_ADMIN_EMAIL || callerRecord?.role === 'admin';

        for (const item of rawUsers) {
          if (!item || typeof item !== 'object') continue;
          const u = item as Record<string, unknown>;
          const uid = String(u.uid ?? '').trim().slice(0, 128);
          const cedula = String(u.cedula ?? '').replace(/\D+/g, '').slice(0, 15);
          const email = String(u.email ?? '').trim().toLowerCase().slice(0, 160);
          if (!uid || !email) continue;

          const existing = await getUserByUid(uid);
          const isPrimaryAdmin = email === PRIMARY_ADMIN_EMAIL;
          const requestedRole = String(u.role ?? '').trim();
          const safeRole = isPrimaryAdmin
            ? 'admin'
            : callerIsAdmin &&
              (requestedRole === 'admin' || requestedRole === 'teacher' || requestedRole === 'student')
            ? requestedRole
            : existing?.role ?? 'student';
          const requestedStatus = String(u.accountStatus ?? '').trim();
          const safeStatus = isPrimaryAdmin
            ? 'approved'
            : callerIsAdmin &&
              (requestedStatus === 'approved' ||
                requestedStatus === 'rejected' ||
                requestedStatus === 'pending')
            ? requestedStatus
            : existing?.accountStatus ?? 'pending';

          await upsertCampusUser({
            uid,
            email,
            cedula: cedula || existing?.cedula || '',
            firstName: String(u.firstName ?? existing?.firstName ?? '').slice(0, 60),
            secondName: String(u.secondName ?? existing?.secondName ?? '').slice(0, 60),
            firstLastName: String(u.firstLastName ?? existing?.firstLastName ?? '').slice(0, 60),
            secondLastName: String(u.secondLastName ?? existing?.secondLastName ?? '').slice(0, 60),
            displayName: String(u.displayName ?? existing?.displayName ?? '').slice(0, 160),
            phone: String(u.phone ?? existing?.phone ?? '').slice(0, 20),
            birthDate: String(u.birthDate ?? existing?.birthDate ?? '').slice(0, 10),
            issueDate: String(u.issueDate ?? existing?.issueDate ?? '').slice(0, 10),
            contactEmail: String(u.contactEmail ?? existing?.contactEmail ?? '')
              .trim()
              .toLowerCase()
              .slice(0, 160),
            photoUrl: String(u.photoURL ?? existing?.photoUrl ?? '').slice(0, 500),
            role: safeRole,
            accountStatus: safeStatus,
            program: String(u.program ?? existing?.program ?? '').slice(0, 120),
            bio: String(u.bio ?? existing?.bio ?? '').slice(0, 400),
          });
          syncedCount += 1;
        }

        res.json({ ok: true, syncedCount });
      } catch (error: unknown) {
        console.error('SQL batch user sync error:', error);
        res.status(500).json({ error: 'Error al sincronizar usuarios en Cloud SQL.' });
      }
    }
  );

  app.get('/api/sql/users', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso restringido a personal docente o administrador.' });
        return;
      }
      const users = (await listSqlCampusUsers()).map(
        ({ passwordHash: _ph, passwordSalt: _ps, ...safeUser }) => safeUser
      );
      res.json({ users });
    } catch (error: unknown) {
      console.error('SQL list users route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al consultar usuarios.' });
    }
  });

  app.get('/api/sql/courses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const staff = await isStaffRequest(req);
      const courses = await listSqlCourses(staff);
      res.json({ courses });
    } catch (error: unknown) {
      console.error('SQL list courses route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al consultar cursos.' });
    }
  });

  app.post('/api/sql/courses', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden gestionar cursos.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const id = String(b.id ?? '').trim().slice(0, 128);
      const title = String(b.title ?? '').trim().slice(0, 140);
      if (!id || !title) {
        res.status(400).json({ error: 'Datos del curso incompletos.' });
        return;
      }
      const course = await upsertSqlCourse({
        id,
        code: String(b.code ?? '').slice(0, 40),
        title,
        slug: String(b.slug ?? id).slice(0, 100),
        category: String(b.category ?? 'Tecnología').slice(0, 60),
        level: String(b.level ?? 'Básico').slice(0, 40),
        duration: String(b.duration ?? '4 semanas').slice(0, 40),
        instructorName: String(b.instructorName ?? 'Docente ULEP').slice(0, 120),
        priceLabel: String(b.priceLabel ?? 'Incluido').slice(0, 40),
        summary: String(b.summary ?? '').slice(0, 320),
        description: String(b.description ?? '').slice(0, 50000),
        coverImage: String(b.coverImage ?? '/assets/media/campus-virtual.jpg').slice(0, 300),
        lessonCount: Number(b.lessonCount) || 0,
        isPublished: Boolean(b.isPublished),
        startDate: String(b.startDate ?? '').slice(0, 10),
        endDate: String(b.endDate ?? '').slice(0, 10),
        createdBy: String(b.createdBy ?? req.user!.uid).slice(0, 128),
      });
      res.json({ course });
    } catch (error: unknown) {
      console.error('SQL upsert course route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al guardar curso.' });
    }
  });

  app.delete('/api/sql/courses/:courseId', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      if (!courseId) {
        res.status(400).json({ error: 'ID de curso inválido.' });
        return;
      }
      await deleteSqlCourse(courseId);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('SQL delete course route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al eliminar curso.' });
    }
  });

  app.get('/api/sql/courses/:courseId/nodes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const courseId = String(req.params.courseId ?? '').trim();
      if (!courseId) {
        res.status(400).json({ error: 'ID de curso inválido.' });
        return;
      }
      const nodes = await listSqlStructureNodes(courseId);
      res.json({ nodes });
    } catch (error: unknown) {
      console.error('SQL list structure nodes route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al consultar estructura.' });
    }
  });

  app.post('/api/sql/courses/:courseId/nodes', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden editar estructura.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const b = (req.body ?? {}) as Record<string, unknown>;
      const id = String(b.id ?? '').trim().slice(0, 128);
      if (!courseId || !id) {
        res.status(400).json({ error: 'Datos de bloque incompletos.' });
        return;
      }
      const node = await upsertSqlStructureNode({
        id,
        courseId,
        nodeType: String(b.nodeType ?? 'panel').slice(0, 20),
        parentId: String(b.parentId ?? '').slice(0, 128),
        order: Number(b.order) || 1,
        title: String(b.title ?? 'Sin título').slice(0, 160),
        description: String(b.description ?? '').slice(0, 600),
        panelType: String(b.panelType ?? '').slice(0, 40),
        content: String(b.content ?? '').slice(0, 150000),
        resourceUrl: String(b.resourceUrl ?? '').slice(0, 400),
        dueDate: String(b.dueDate ?? '').slice(0, 10),
        quizQuestion: String(b.quizQuestion ?? '').slice(0, 300),
        quizOptions: Array.isArray(b.quizOptions) ? b.quizOptions.map((o) => String(o).slice(0, 200)) : [],
        quizCorrectIndex: typeof b.quizCorrectIndex === 'number' ? b.quizCorrectIndex : -1,
        examConfigJson: String(b.examConfigJson ?? '').slice(0, 50000),
      });
      res.json({ node });
    } catch (error: unknown) {
      console.error('SQL upsert node route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al guardar bloque.' });
    }
  });

  app.post('/api/sql/courses/:courseId/nodes/delete', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso denegado.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const body = (req.body ?? {}) as { nodeIds?: unknown };
      const nodeIds = Array.isArray(body.nodeIds)
        ? body.nodeIds.map((item) => String(item).trim()).filter(Boolean)
        : [];
      await deleteSqlStructureNodes(courseId, nodeIds);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('SQL delete nodes route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al eliminar bloques.' });
    }
  });

  app.get('/api/sql/courses/:courseId/entries', requireAuth, async (req: AuthRequest, res) => {
    try {
      const courseId = String(req.params.courseId ?? '').trim();
      const staff = await isStaffRequest(req);
      const entries = await listSqlPanelEntries(courseId, req.user!.uid, staff);
      res.json({ entries });
    } catch (error: unknown) {
      console.error('SQL list entries route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al consultar entregas.' });
    }
  });

  app.post('/api/sql/courses/:courseId/entries', requireAuth, requireWriteCapacity, async (req: AuthRequest, res) => {
    try {
      const courseId = String(req.params.courseId ?? '').trim();
      const b = (req.body ?? {}) as Record<string, unknown>;
      const id = String(b.id ?? '').trim().slice(0, 128);
      const panelId = String(b.panelId ?? '').trim().slice(0, 128);
      const content = String(b.content ?? '').trim().slice(0, 3000);
      if (!courseId || !id || !panelId || !content) {
        res.status(400).json({ error: 'Datos de entrega incompletos.' });
        return;
      }
      const staff = await isStaffRequest(req);
      const existing = await getSqlPanelEntryById(courseId, id);
      if (existing && !staff) {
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
      const entry = await upsertSqlPanelEntry({
        id,
        courseId,
        panelId,
        entryType: b.entryType === 'forum_post' ? 'forum_post' : 'submission',
        authorUid: req.user!.uid,
        authorName: String(b.authorName ?? 'Usuario').slice(0, 160),
        authorCedula: String(b.authorCedula ?? '').slice(0, 15),
        authorRole: staff ? String(b.authorRole ?? 'teacher') : 'student',
        content,
        attachmentUrl: String(b.attachmentUrl ?? '').slice(0, 400),
      });
      res.json({ entry });
    } catch (error: unknown) {
      console.error('SQL upsert entry route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al guardar entrega.' });
    }
  });

  app.patch('/api/sql/courses/:courseId/entries/:entryId/grade', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Solo docentes o administradores pueden calificar entregas.' });
        return;
      }
      const courseId = String(req.params.courseId ?? '').trim();
      const entryId = String(req.params.entryId ?? '').trim();
      const b = (req.body ?? {}) as Record<string, unknown>;
      const gradeScore = Number(b.gradeScore);
      if (Number.isNaN(gradeScore) || gradeScore < 0 || gradeScore > 100) {
        res.status(400).json({ error: 'Calificación fuera de rango.' });
        return;
      }
      const updated = await gradeSqlPanelEntry({
        courseId,
        entryId,
        gradeScore,
        gradeFeedback: String(b.gradeFeedback ?? '').slice(0, 1500),
        gradedByName: String(b.gradedByName ?? 'Docente').slice(0, 160),
        gradedAtIso: String(b.gradedAtIso ?? new Date().toISOString()).slice(0, 40),
      });
      res.json({ entry: updated });
    } catch (error: unknown) {
      console.error('SQL grade entry route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al registrar calificación.' });
    }
  });

  app.delete('/api/sql/courses/:courseId/entries/:entryId', requireAuth, requireWriteCapacity, async (req: AuthRequest, res) => {
    try {
      const courseId = String(req.params.courseId ?? '').trim();
      const entryId = String(req.params.entryId ?? '').trim();
      const staff = await isStaffRequest(req);
      if (!staff) {
        const existing = await getSqlPanelEntryById(courseId, entryId);
        if (!existing) {
          res.json({ ok: true });
          return;
        }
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
      console.error('SQL delete entry route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al eliminar entrega.' });
    }
  });

  app.get('/api/sql/enrollments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const staff = await isStaffRequest(req);
      const enrollments = await listSqlEnrollments(req.user!.uid, staff);
      res.json({ enrollments });
    } catch (error: unknown) {
      console.error('SQL list enrollments route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al consultar matrículas.' });
    }
  });

  app.post('/api/sql/enrollments', requireAuth, requireWriteCapacity, async (req: AuthRequest, res) => {
    try {
      const b = (req.body ?? {}) as Record<string, unknown>;
      const id = String(b.id ?? '').trim().slice(0, 128);
      const userId = String(b.userId ?? '').trim().slice(0, 128);
      const courseId = String(b.courseId ?? '').trim().slice(0, 128);
      const staff = await isStaffRequest(req);
      if (!staff && userId !== req.user!.uid) {
        res.status(403).json({ error: 'No autorizado para actualizar esta matrícula.' });
        return;
      }
      if (!id || !userId || !courseId) {
        res.status(400).json({ error: 'Datos de matrícula incompletos.' });
        return;
      }
      const enrollment = await upsertSqlEnrollment({
        id,
        userId,
        userCedula: String(b.userCedula ?? '').slice(0, 15),
        userName: String(b.userName ?? '').slice(0, 160),
        userEmail: String(b.userEmail ?? '').slice(0, 160),
        courseId,
        courseTitle: String(b.courseTitle ?? '').slice(0, 140),
        paymentReference: String(b.paymentReference ?? '').slice(0, 80),
        status: b.status === 'completed' ? 'completed' : 'active',
        completedLessonIds: Array.isArray(b.completedLessonIds)
          ? b.completedLessonIds.map((item) => String(item).slice(0, 128))
          : [],
        progressPercent: Math.max(0, Math.min(100, Math.round(Number(b.progressPercent) || 0))),
      });
      res.json({ enrollment });
    } catch (error: unknown) {
      console.error('SQL upsert enrollment route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al guardar matrícula.' });
    }
  });

  app.post('/api/sql/teacher-notes', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso restringido a personal docente.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const note = await insertSqlTeacherNote({
        id: String(b.id ?? `note-${Date.now()}`).slice(0, 128),
        studentId: String(b.studentId ?? '').slice(0, 128),
        studentCedula: String(b.studentCedula ?? '').slice(0, 15),
        studentName: String(b.studentName ?? '').slice(0, 160),
        authorUid: req.user!.uid,
        authorName: String(b.authorName ?? 'Docente').slice(0, 160),
        authorCedula: String(b.authorCedula ?? '').slice(0, 15),
        content: String(b.content ?? '').slice(0, 1500),
      });
      res.json({ note });
    } catch (error: unknown) {
      console.error('SQL insert note route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al guardar nota.' });
    }
  });

  app.post('/api/sql/audit-logs', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso restringido a personal docente.' });
        return;
      }
      const b = (req.body ?? {}) as Record<string, unknown>;
      const log = await insertSqlAuditLog({
        id: String(b.id ?? `log-${Date.now()}`).slice(0, 128),
        actorUid: req.user!.uid,
        actorName: String(b.actorName ?? 'Docente').slice(0, 160),
        actorCedula: String(b.actorCedula ?? '').slice(0, 15),
        actorRole: b.actorRole === 'admin' ? 'admin' : 'teacher',
        action: String(b.action ?? '').slice(0, 80),
        targetType: String(b.targetType ?? 'course').slice(0, 40),
        targetName: String(b.targetName ?? '').slice(0, 160),
        details: String(b.details ?? '').slice(0, 1000),
        ipAddress: String(b.ipAddress ?? '').slice(0, 80),
        deviceInfo: String(b.deviceInfo ?? '').slice(0, 260),
      });
      res.json({ log });
    } catch (error: unknown) {
      console.error('SQL insert audit log route error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error al guardar auditoría.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Endpoint API no encontrado.' });
    });
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

void startServer();
