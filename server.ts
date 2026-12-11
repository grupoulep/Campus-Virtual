import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  deleteSqlCourse,
  deleteSqlPanelEntry,
  deleteSqlStructureNodes,
  getSqlPanelEntryById,
  getSqlStorageCapacity,
  getSqlSystemStatus,
  getUserByUid,
  gradeSqlPanelEntry,
  insertSqlAuditLog,
  insertSqlTeacherNote,
  listSqlCampusUsers,
  listSqlCourses,
  listSqlEnrollments,
  listSqlPanelEntries,
  listSqlStructureNodes,
  SQL_MAINTENANCE_THRESHOLD_PERCENT,
  upsertCampusUser,
  upsertSqlCourse,
  upsertSqlEnrollment,
  upsertSqlPanelEntry,
  upsertSqlStructureNode,
} from './src/db/campusQueries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_ADMIN_EMAIL = '902050377@campus.fundacionulep.fun';
const COURSE_COVER_UPLOAD_DIR = path.resolve(__dirname, 'public', 'assets', 'uploads');
const MAX_COVER_UPLOAD_BYTES = 2 * 1024 * 1024;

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
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : Array.isArray(forwarded)
        ? forwarded[0].trim()
        : req.ip || req.socket.remoteAddress || 'Desconocida';
    const ipAddress = rawIp.replace(/^::ffff:/, '') || 'Desconocida';
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 240);
    res.json({ ipAddress, userAgent });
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

      res.json({ user });
    } catch (error: unknown) {
      console.error('SQL user sync route error:', error);
      const message = error instanceof Error ? error.message : 'Error al sincronizar usuario.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/sql/users', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await isStaffRequest(req))) {
        res.status(403).json({ error: 'Acceso restringido a personal docente o administrador.' });
        return;
      }
      const users = await listSqlCampusUsers();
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
