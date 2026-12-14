import { and, asc, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  accountRecoveryRequests,
  campusCourses,
  campusEnrollments,
  campusSessions,
  campusUsers,
  courseLessons,
  coursePanelEntries,
  courseStructureNodes,
  loginEmailCodes,
  registrationEmailVerifications,
  teacherAuditLogs,
  teacherStudentNotes,
} from './schema.ts';

function dbError(label: string, error: unknown): never {
  console.error(`Cloud SQL ${label} failed:`, error);
  throw new Error('La operación en la base de datos no pudo completarse. Intenta nuevamente.', {
    cause: error,
  });
}

export interface SqlUserUpsertInput {
  uid: string;
  email: string;
  cedula?: string;
  firstName?: string;
  secondName?: string;
  firstLastName?: string;
  secondLastName?: string;
  displayName?: string;
  phone?: string;
  birthDate?: string;
  issueDate?: string;
  contactEmail?: string;
  photoUrl?: string;
  role?: string;
  accountStatus?: string;
  program?: string;
  bio?: string;
  assignedCourseIds?: string[];
  allowedPanels?: string[];
  passwordSalt?: string;
  passwordHash?: string;
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(campusUsers).where(eq(campusUsers.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getUserByUid', error);
  }
}

export async function upsertCampusUser(input: SqlUserUpsertInput) {
  try {
    const now = new Date();
    const result = await db
      .insert(campusUsers)
      .values({
        uid: input.uid,
        email: input.email,
        cedula: input.cedula ?? '',
        firstName: input.firstName ?? '',
        secondName: input.secondName ?? '',
        firstLastName: input.firstLastName ?? '',
        secondLastName: input.secondLastName ?? '',
        displayName: input.displayName ?? '',
        phone: input.phone ?? '',
        birthDate: input.birthDate ?? '',
        issueDate: input.issueDate ?? '',
        contactEmail: input.contactEmail ?? '',
        photoUrl: input.photoUrl ?? '',
        role: input.role ?? 'student',
        accountStatus: input.accountStatus ?? 'pending',
        program: input.program ?? '',
        bio: input.bio ?? '',
        assignedCourseIdsJson: JSON.stringify(input.assignedCourseIds ?? []),
        allowedPanelsJson: JSON.stringify(input.allowedPanels ?? []),
        passwordSalt: input.passwordSalt ?? '',
        passwordHash: input.passwordHash ?? '',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: campusUsers.uid,
        set: {
          email: input.email,
          ...(input.cedula !== undefined ? { cedula: input.cedula } : {}),
          ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
          ...(input.secondName !== undefined ? { secondName: input.secondName } : {}),
          ...(input.firstLastName !== undefined ? { firstLastName: input.firstLastName } : {}),
          ...(input.secondLastName !== undefined ? { secondLastName: input.secondLastName } : {}),
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.birthDate !== undefined ? { birthDate: input.birthDate } : {}),
          ...(input.issueDate !== undefined ? { issueDate: input.issueDate } : {}),
          ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
          ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.accountStatus !== undefined ? { accountStatus: input.accountStatus } : {}),
          ...(input.program !== undefined ? { program: input.program } : {}),
          ...(input.bio !== undefined ? { bio: input.bio } : {}),
          ...(input.assignedCourseIds !== undefined
            ? { assignedCourseIdsJson: JSON.stringify(input.assignedCourseIds) }
            : {}),
          ...(input.allowedPanels !== undefined
            ? { allowedPanelsJson: JSON.stringify(input.allowedPanels) }
            : {}),
          ...(input.passwordSalt !== undefined ? { passwordSalt: input.passwordSalt } : {}),
          ...(input.passwordHash !== undefined ? { passwordHash: input.passwordHash } : {}),
          updatedAt: now,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    dbError('upsertCampusUser', error);
  }
}

export async function updateSqlCampusUserByUid(
  uid: string,
  fields: Partial<{
    firstName: string;
    secondName: string;
    firstLastName: string;
    secondLastName: string;
    displayName: string;
    phone: string;
    birthDate: string;
    issueDate: string;
    contactEmail: string;
    role: string;
    accountStatus: string;
    program: string;
    bio: string;
    assignedCourseIdsJson: string;
    allowedPanelsJson: string;
    passwordSalt: string;
    passwordHash: string;
  }>
) {
  try {
    const rows = await db
      .update(campusUsers)
      .set({
        ...fields,
        updatedAt: new Date(),
      })
      .where(eq(campusUsers.uid, uid))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    dbError('updateSqlCampusUserByUid', error);
  }
}

export async function deleteSqlCampusUser(uid: string) {
  try {
    await db.delete(campusSessions).where(eq(campusSessions.uid, uid));
    await db.delete(campusUsers).where(eq(campusUsers.uid, uid));
  } catch (error) {
    dbError('deleteSqlCampusUser', error);
  }
}

export async function listSqlCampusUsers() {
  try {
    return await db.select().from(campusUsers).orderBy(desc(campusUsers.createdAt)).limit(300);
  } catch (error) {
    dbError('listSqlCampusUsers', error);
  }
}

export async function getSqlCourseById(courseId: string) {
  try {
    const rows = await db
      .select()
      .from(campusCourses)
      .where(eq(campusCourses.id, courseId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getSqlCourseById', error);
  }
}

export async function listSqlCourses(includeUnpublished: boolean) {
  try {
    if (includeUnpublished) {
      return await db
        .select()
        .from(campusCourses)
        .orderBy(desc(campusCourses.updatedAt))
        .limit(200);
    }
    return await db
      .select()
      .from(campusCourses)
      .where(eq(campusCourses.isPublished, true))
      .orderBy(desc(campusCourses.updatedAt))
      .limit(200);
  } catch (error) {
    dbError('listSqlCourses', error);
  }
}

export interface SqlCourseUpsertInput {
  id: string;
  code?: string;
  title: string;
  slug: string;
  category: string;
  level: string;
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
}

export async function upsertSqlCourse(input: SqlCourseUpsertInput) {
  try {
    const now = new Date();
    const rows = await db
      .insert(campusCourses)
      .values({
        id: input.id,
        code: input.code ?? '',
        title: input.title,
        slug: input.slug,
        category: input.category,
        level: input.level,
        duration: input.duration,
        instructorName: input.instructorName,
        priceLabel: input.priceLabel,
        summary: input.summary,
        description: input.description,
        coverImage: input.coverImage,
        lessonCount: input.lessonCount,
        isPublished: input.isPublished,
        startDate: input.startDate ?? '',
        endDate: input.endDate ?? '',
        createdBy: input.createdBy,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: campusCourses.id,
        set: {
          code: input.code ?? '',
          title: input.title,
          slug: input.slug,
          category: input.category,
          level: input.level,
          duration: input.duration,
          instructorName: input.instructorName,
          priceLabel: input.priceLabel,
          summary: input.summary,
          description: input.description,
          coverImage: input.coverImage,
          lessonCount: input.lessonCount,
          isPublished: input.isPublished,
          startDate: input.startDate ?? '',
          endDate: input.endDate ?? '',
          updatedAt: now,
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('upsertSqlCourse', error);
  }
}

export async function deleteSqlCourse(courseId: string) {
  try {
    await db.delete(campusCourses).where(eq(campusCourses.id, courseId));
  } catch (error) {
    dbError('deleteSqlCourse', error);
  }
}

export interface SqlCourseLessonInput {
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
}

export async function listSqlCourseLessons(courseId: string) {
  try {
    return await db
      .select()
      .from(courseLessons)
      .where(eq(courseLessons.courseId, courseId))
      .orderBy(asc(courseLessons.order))
      .limit(100);
  } catch (error) {
    dbError('listSqlCourseLessons', error);
  }
}

export async function upsertSqlCourseLesson(input: SqlCourseLessonInput) {
  try {
    const now = new Date();
    const rows = await db
      .insert(courseLessons)
      .values({
        id: input.id,
        courseId: input.courseId,
        order: input.order,
        title: input.title,
        moduleTitle: input.moduleTitle,
        durationMinutes: input.durationMinutes,
        content: input.content,
        videoUrl: input.videoUrl,
        quizQuestion: input.quizQuestion,
        quizOptionsJson: JSON.stringify(input.quizOptions ?? []),
        quizCorrectIndex: input.quizCorrectIndex,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: courseLessons.id,
        set: {
          order: input.order,
          title: input.title,
          moduleTitle: input.moduleTitle,
          durationMinutes: input.durationMinutes,
          content: input.content,
          videoUrl: input.videoUrl,
          quizQuestion: input.quizQuestion,
          quizOptionsJson: JSON.stringify(input.quizOptions ?? []),
          quizCorrectIndex: input.quizCorrectIndex,
          updatedAt: now,
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('upsertSqlCourseLesson', error);
  }
}

export async function deleteSqlCourseLesson(courseId: string, lessonId: string) {
  try {
    await db
      .delete(courseLessons)
      .where(and(eq(courseLessons.courseId, courseId), eq(courseLessons.id, lessonId)));
  } catch (error) {
    dbError('deleteSqlCourseLesson', error);
  }
}

export interface SqlStructureNodeInput {
  id: string;
  courseId: string;
  nodeType: string;
  parentId: string;
  order: number;
  title: string;
  description: string;
  panelType: string;
  content: string;
  resourceUrl: string;
  dueDate: string;
  quizQuestion: string;
  quizOptions: string[];
  quizCorrectIndex: number;
  examConfigJson?: string;
}

export async function listSqlStructureNodes(courseId: string) {
  try {
    return await db
      .select()
      .from(courseStructureNodes)
      .where(eq(courseStructureNodes.courseId, courseId))
      .orderBy(courseStructureNodes.order);
  } catch (error) {
    dbError('listSqlStructureNodes', error);
  }
}

export async function upsertSqlStructureNode(input: SqlStructureNodeInput) {
  try {
    const now = new Date();
    const rows = await db
      .insert(courseStructureNodes)
      .values({
        id: input.id,
        courseId: input.courseId,
        nodeType: input.nodeType,
        parentId: input.parentId,
        order: input.order,
        title: input.title,
        description: input.description,
        panelType: input.panelType,
        content: input.content,
        resourceUrl: input.resourceUrl,
        dueDate: input.dueDate,
        quizQuestion: input.quizQuestion,
        quizOptionsJson: JSON.stringify(input.quizOptions ?? []),
        quizCorrectIndex: input.quizCorrectIndex,
        examConfigJson: input.examConfigJson ?? '',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: courseStructureNodes.id,
        set: {
          order: input.order,
          title: input.title,
          description: input.description,
          panelType: input.panelType,
          content: input.content,
          resourceUrl: input.resourceUrl,
          dueDate: input.dueDate,
          quizQuestion: input.quizQuestion,
          quizOptionsJson: JSON.stringify(input.quizOptions ?? []),
          quizCorrectIndex: input.quizCorrectIndex,
          examConfigJson: input.examConfigJson ?? '',
          updatedAt: now,
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('upsertSqlStructureNode', error);
  }
}

export async function deleteSqlStructureNodes(courseId: string, nodeIds: string[]) {
  if (nodeIds.length === 0) return;
  try {
    await db
      .delete(courseStructureNodes)
      .where(
        and(
          eq(courseStructureNodes.courseId, courseId),
          inArray(courseStructureNodes.id, nodeIds)
        )
      );
  } catch (error) {
    dbError('deleteSqlStructureNodes', error);
  }
}

export interface SqlPanelEntryInput {
  id: string;
  courseId: string;
  panelId: string;
  entryType: string;
  authorUid: string;
  authorName: string;
  authorCedula: string;
  authorRole: string;
  content: string;
  attachmentUrl: string;
  gradeScore?: number | null;
  gradeFeedback?: string;
  gradedByName?: string;
  gradedAtIso?: string;
}

export async function listSqlPanelEntries(courseId: string, viewerUid: string, isStaff: boolean) {
  try {
    const allRows = await db
      .select()
      .from(coursePanelEntries)
      .where(eq(coursePanelEntries.courseId, courseId))
      .orderBy(desc(coursePanelEntries.createdAt))
      .limit(200);
    if (isStaff) return allRows;
    return allRows.filter((row) => row.entryType === 'forum_post' || row.authorUid === viewerUid);
  } catch (error) {
    dbError('listSqlPanelEntries', error);
  }
}

export async function getSqlPanelEntryById(courseId: string, entryId: string) {
  try {
    const rows = await db
      .select()
      .from(coursePanelEntries)
      .where(
        and(
          eq(coursePanelEntries.courseId, courseId),
          eq(coursePanelEntries.id, entryId)
        )
      )
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getSqlPanelEntryById', error);
  }
}

export async function upsertSqlPanelEntry(input: SqlPanelEntryInput) {
  try {
    const rows = await db
      .insert(coursePanelEntries)
      .values({
        id: input.id,
        courseId: input.courseId,
        panelId: input.panelId,
        entryType: input.entryType,
        authorUid: input.authorUid,
        authorName: input.authorName,
        authorCedula: input.authorCedula,
        authorRole: input.authorRole,
        content: input.content,
        attachmentUrl: input.attachmentUrl,
        ...(input.gradeScore !== undefined ? { gradeScore: input.gradeScore } : {}),
        ...(input.gradeFeedback !== undefined ? { gradeFeedback: input.gradeFeedback } : {}),
        ...(input.gradedByName !== undefined ? { gradedByName: input.gradedByName } : {}),
        ...(input.gradedAtIso !== undefined ? { gradedAtIso: input.gradedAtIso } : {}),
        createdAt: new Date(),
      })
      .onConflictDoUpdate({
        target: coursePanelEntries.id,
        set: {
          content: input.content,
          attachmentUrl: input.attachmentUrl,
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('upsertSqlPanelEntry', error);
  }
}

export async function gradeSqlPanelEntry(params: {
  courseId: string;
  entryId: string;
  gradeScore: number;
  gradeFeedback: string;
  gradedByName: string;
  gradedAtIso: string;
}) {
  try {
    const rows = await db
      .update(coursePanelEntries)
      .set({
        gradeScore: params.gradeScore,
        gradeFeedback: params.gradeFeedback,
        gradedByName: params.gradedByName,
        gradedAtIso: params.gradedAtIso,
      })
      .where(
        and(
          eq(coursePanelEntries.courseId, params.courseId),
          eq(coursePanelEntries.id, params.entryId)
        )
      )
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    dbError('gradeSqlPanelEntry', error);
  }
}

export async function deleteSqlPanelEntry(courseId: string, entryId: string) {
  try {
    await db
      .delete(coursePanelEntries)
      .where(
        and(
          eq(coursePanelEntries.courseId, courseId),
          eq(coursePanelEntries.id, entryId)
        )
      );
  } catch (error) {
    dbError('deleteSqlPanelEntry', error);
  }
}

export interface SqlEnrollmentInput {
  id: string;
  userId: string;
  userCedula: string;
  userName: string;
  userEmail: string;
  courseId: string;
  courseTitle: string;
  paymentReference: string;
  status: string;
  completedLessonIds: string[];
  progressPercent: number;
}

export async function getSqlEnrollmentById(enrollmentId: string) {
  try {
    const rows = await db
      .select()
      .from(campusEnrollments)
      .where(eq(campusEnrollments.id, enrollmentId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getSqlEnrollmentById', error);
  }
}

export async function listSqlEnrollments(viewerUid: string, isStaff: boolean) {
  try {
    if (isStaff) {
      return await db
        .select()
        .from(campusEnrollments)
        .orderBy(desc(campusEnrollments.updatedAt))
        .limit(300);
    }
    return await db
      .select()
      .from(campusEnrollments)
      .where(eq(campusEnrollments.userId, viewerUid))
      .orderBy(desc(campusEnrollments.updatedAt))
      .limit(100);
  } catch (error) {
    dbError('listSqlEnrollments', error);
  }
}

export async function upsertSqlEnrollment(input: SqlEnrollmentInput) {
  try {
    const now = new Date();
    const rows = await db
      .insert(campusEnrollments)
      .values({
        id: input.id,
        userId: input.userId,
        userCedula: input.userCedula,
        userName: input.userName,
        userEmail: input.userEmail,
        courseId: input.courseId,
        courseTitle: input.courseTitle,
        paymentReference: input.paymentReference,
        status: input.status,
        completedLessonIdsJson: JSON.stringify(input.completedLessonIds ?? []),
        progressPercent: input.progressPercent,
        enrolledAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: campusEnrollments.id,
        set: {
          status: input.status,
          completedLessonIdsJson: JSON.stringify(input.completedLessonIds ?? []),
          progressPercent: input.progressPercent,
          updatedAt: now,
        },
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('upsertSqlEnrollment', error);
  }
}

export async function deleteSqlEnrollment(enrollmentId: string) {
  try {
    await db.delete(campusEnrollments).where(eq(campusEnrollments.id, enrollmentId));
  } catch (error) {
    dbError('deleteSqlEnrollment', error);
  }
}

export async function listSqlTeacherNotes() {
  try {
    return await db
      .select()
      .from(teacherStudentNotes)
      .orderBy(desc(teacherStudentNotes.createdAt))
      .limit(200);
  } catch (error) {
    dbError('listSqlTeacherNotes', error);
  }
}

export async function insertSqlTeacherNote(input: {
  id: string;
  studentId: string;
  studentCedula: string;
  studentName: string;
  authorUid: string;
  authorName: string;
  authorCedula: string;
  content: string;
}) {
  try {
    const rows = await db
      .insert(teacherStudentNotes)
      .values({
        ...input,
        createdAt: new Date(),
      })
      .onConflictDoNothing()
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    dbError('insertSqlTeacherNote', error);
  }
}

export async function deleteSqlTeacherNote(noteId: string) {
  try {
    await db.delete(teacherStudentNotes).where(eq(teacherStudentNotes.id, noteId));
  } catch (error) {
    dbError('deleteSqlTeacherNote', error);
  }
}

export async function listSqlAuditLogs() {
  try {
    return await db
      .select()
      .from(teacherAuditLogs)
      .orderBy(desc(teacherAuditLogs.createdAt))
      .limit(200);
  } catch (error) {
    dbError('listSqlAuditLogs', error);
  }
}

export async function insertSqlAuditLog(input: {
  id: string;
  actorUid: string;
  actorName: string;
  actorCedula: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetName: string;
  details: string;
  ipAddress: string;
  deviceInfo: string;
}) {
  try {
    const rows = await db
      .insert(teacherAuditLogs)
      .values({
        ...input,
        createdAt: new Date(),
      })
      .onConflictDoNothing()
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    dbError('insertSqlAuditLog', error);
  }
}

const DEFAULT_SQL_STORAGE_LIMIT_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB Cloud SQL Developer quota
const SQL_POOL_MAX_CONNECTIONS = 10;
export const SQL_MAINTENANCE_THRESHOLD_PERCENT = 85;
const CAPACITY_CACHE_TTL_MS = 15_000;

function resolveSqlStorageLimitBytes(): number {
  const envLimitBytes = Number(process.env['SQL_STORAGE_LIMIT_BYTES'] ?? 0);
  return Number.isFinite(envLimitBytes) && envLimitBytes > 0
    ? envLimitBytes
    : DEFAULT_SQL_STORAGE_LIMIT_BYTES;
}

export interface SqlStorageCapacityResult {
  usedBytes: number;
  limitBytes: number;
  percentUsed: number;
  maintenanceActive: boolean;
  thresholdPercent: number;
  checkedAtIso: string;
}

let cachedCapacity: { value: SqlStorageCapacityResult; expiresAt: number } | null = null;

export async function getSqlStorageCapacity(forceRefresh = false): Promise<SqlStorageCapacityResult> {
  const now = Date.now();
  if (!forceRefresh && cachedCapacity && cachedCapacity.expiresAt > now) {
    return cachedCapacity.value;
  }
  const result = await db.execute(sql`
    SELECT pg_database_size(current_database())::bigint AS db_size_bytes
  `);
  const row = (result.rows[0] ?? {}) as Record<string, unknown>;
  const usedBytes = Number(row.db_size_bytes ?? 0);
  const limitBytes = resolveSqlStorageLimitBytes();
  const percentUsed =
    limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 10000) / 100) : 0;
  const value: SqlStorageCapacityResult = {
    usedBytes,
    limitBytes,
    percentUsed,
    maintenanceActive: percentUsed >= SQL_MAINTENANCE_THRESHOLD_PERCENT,
    thresholdPercent: SQL_MAINTENANCE_THRESHOLD_PERCENT,
    checkedAtIso: new Date().toISOString(),
  };
  cachedCapacity = { value, expiresAt: now + CAPACITY_CACHE_TTL_MS };
  return value;
}

export interface SqlTableStat {
  tableName: string;
  rowCount: number;
  totalBytes: number;
}

export interface SqlSystemStatusResult {
  connected: boolean;
  checkedAtIso: string;
  latencyMs: number;
  databaseName: string;
  serverVersion: string;
  maintenanceActive: boolean;
  maintenanceThresholdPercent: number;
  storage: {
    usedBytes: number;
    limitBytes: number;
    percentUsed: number;
  };
  connections: {
    serverActive: number;
    serverTotal: number;
    serverMax: number;
    poolTotal: number;
    poolIdle: number;
    poolWaiting: number;
    poolMax: number;
  };
  tables: SqlTableStat[];
}

const KNOWN_CAMPUS_TABLES = [
  'campus_users',
  'campus_courses',
  'course_lessons',
  'course_structure_nodes',
  'course_panel_entries',
  'campus_enrollments',
  'teacher_student_notes',
  'teacher_audit_logs',
  'login_email_codes',
  'campus_sessions',
  'registration_email_verifications',
  'account_recovery_requests',
] as const;

export async function getSqlSystemStatus(): Promise<SqlSystemStatusResult> {
  const startedAt = Date.now();
  try {
    const metaResult = await db.execute(sql`
      SELECT
        current_database() AS db_name,
        pg_database_size(current_database())::bigint AS db_size_bytes,
        current_setting('server_version') AS server_version,
        current_setting('max_connections')::int AS max_connections
    `);

    const connResult = await db.execute(sql`
      SELECT
        COUNT(*)::int AS total_connections,
        COUNT(*) FILTER (WHERE state = 'active')::int AS active_connections
      FROM pg_stat_activity
      WHERE datname = current_database()
    `);

    const tableSizesResult = await db.execute(sql`
      SELECT
        c.relname AS table_name,
        pg_total_relation_size(c.oid)::bigint AS total_bytes
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
      ORDER BY c.relname ASC
    `);

    const countsResult = await db.execute(sql`
      SELECT 'campus_users' AS table_name, COUNT(*)::int AS row_count FROM campus_users
      UNION ALL
      SELECT 'campus_courses', COUNT(*)::int FROM campus_courses
      UNION ALL
      SELECT 'course_lessons', COUNT(*)::int FROM course_lessons
      UNION ALL
      SELECT 'course_structure_nodes', COUNT(*)::int FROM course_structure_nodes
      UNION ALL
      SELECT 'course_panel_entries', COUNT(*)::int FROM course_panel_entries
      UNION ALL
      SELECT 'campus_enrollments', COUNT(*)::int FROM campus_enrollments
      UNION ALL
      SELECT 'teacher_student_notes', COUNT(*)::int FROM teacher_student_notes
      UNION ALL
      SELECT 'teacher_audit_logs', COUNT(*)::int FROM teacher_audit_logs
      UNION ALL
      SELECT 'login_email_codes', COUNT(*)::int FROM login_email_codes
      UNION ALL
      SELECT 'campus_sessions', COUNT(*)::int FROM campus_sessions
      UNION ALL
      SELECT 'registration_email_verifications', COUNT(*)::int FROM registration_email_verifications
      UNION ALL
      SELECT 'account_recovery_requests', COUNT(*)::int FROM account_recovery_requests
    `);

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const metaRow = (metaResult.rows[0] ?? {}) as Record<string, unknown>;
    const connRow = (connResult.rows[0] ?? {}) as Record<string, unknown>;

    const usedBytes = Number(metaRow.db_size_bytes ?? 0);
    const limitBytes = resolveSqlStorageLimitBytes();
    const percentUsed =
      limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 10000) / 100) : 0;
    const maintenanceActive = percentUsed >= SQL_MAINTENANCE_THRESHOLD_PERCENT;
    const checkedAtIso = new Date().toISOString();

    cachedCapacity = {
      value: {
        usedBytes,
        limitBytes,
        percentUsed,
        maintenanceActive,
        thresholdPercent: SQL_MAINTENANCE_THRESHOLD_PERCENT,
        checkedAtIso,
      },
      expiresAt: Date.now() + CAPACITY_CACHE_TTL_MS,
    };

    const sizeMap = new Map<string, number>();
    for (const row of tableSizesResult.rows as Record<string, unknown>[]) {
      sizeMap.set(String(row.table_name ?? ''), Number(row.total_bytes ?? 0));
    }

    const countMap = new Map<string, number>();
    for (const row of countsResult.rows as Record<string, unknown>[]) {
      countMap.set(String(row.table_name ?? ''), Number(row.row_count ?? 0));
    }

    const tables: SqlTableStat[] = KNOWN_CAMPUS_TABLES.map((tableName) => ({
      tableName,
      rowCount: countMap.get(tableName) ?? 0,
      totalBytes: sizeMap.get(tableName) ?? 0,
    }));

    return {
      connected: true,
      checkedAtIso,
      latencyMs,
      databaseName: String(metaRow.db_name ?? process.env['SQL_DB_NAME'] ?? 'postgres'),
      serverVersion: String(metaRow.server_version ?? 'PostgreSQL'),
      maintenanceActive,
      maintenanceThresholdPercent: SQL_MAINTENANCE_THRESHOLD_PERCENT,
      storage: {
        usedBytes,
        limitBytes,
        percentUsed,
      },
      connections: {
        serverActive: Number(connRow.active_connections ?? 1),
        serverTotal: Number(connRow.total_connections ?? 1),
        serverMax: Number(metaRow.max_connections ?? 100),
        poolTotal: pool.totalCount,
        poolIdle: pool.idleCount,
        poolWaiting: pool.waitingCount,
        poolMax: SQL_POOL_MAX_CONNECTIONS,
      },
      tables,
    };
  } catch (error) {
    dbError('getSqlSystemStatus', error);
  }
}

export async function findSqlUserByCedula(cedula: string) {
  try {
    const cleanCedula = cedula.trim();
    const rows = await db
      .select()
      .from(campusUsers)
      .where(eq(campusUsers.cedula, cleanCedula))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('findSqlUserByCedula', error);
  }
}

export async function createLoginEmailCode(input: {
  id: string;
  uid: string;
  cedula: string;
  contactEmail: string;
  displayName: string;
  codeSalt: string;
  codeHash: string;
  maxAttempts: number;
  expiresAt: Date;
}) {
  try {
    const cleanCedula = input.cedula.trim();
    const cleanEmail = input.contactEmail.trim().toLowerCase();

    await db
      .update(loginEmailCodes)
      .set({ status: 'expired' })
      .where(
        and(
          eq(loginEmailCodes.cedula, cleanCedula),
          eq(loginEmailCodes.status, 'pending')
        )
      );

    const rows = await db
      .insert(loginEmailCodes)
      .values({
        id: input.id,
        uid: input.uid,
        cedula: cleanCedula,
        contactEmail: cleanEmail,
        displayName: input.displayName.slice(0, 160),
        codeSalt: input.codeSalt,
        codeHash: input.codeHash,
        attempts: 0,
        maxAttempts: input.maxAttempts,
        status: 'pending',
        expiresAt: input.expiresAt,
        createdAt: new Date(),
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('createLoginEmailCode', error);
  }
}

export async function getLatestPendingLoginCode(cedula: string) {
  try {
    const rows = await db
      .select()
      .from(loginEmailCodes)
      .where(
        and(
          eq(loginEmailCodes.cedula, cedula.trim()),
          eq(loginEmailCodes.status, 'pending')
        )
      )
      .orderBy(desc(loginEmailCodes.createdAt))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getLatestPendingLoginCode', error);
  }
}

export async function incrementLoginCodeAttempts(
  id: string,
  nextStatus?: 'locked' | 'expired'
) {
  try {
    await db
      .update(loginEmailCodes)
      .set({
        attempts: sql`${loginEmailCodes.attempts} + 1`,
        ...(nextStatus ? { status: nextStatus } : {}),
      })
      .where(eq(loginEmailCodes.id, id));
  } catch (error) {
    dbError('incrementLoginCodeAttempts', error);
  }
}

export async function markLoginCodeUsed(id: string) {
  try {
    const rows = await db
      .update(loginEmailCodes)
      .set({
        status: 'used',
        usedAt: new Date(),
      })
      .where(eq(loginEmailCodes.id, id))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    dbError('markLoginCodeUsed', error);
  }
}

export async function createCampusSession(input: {
  id: string;
  tokenHash: string;
  uid: string;
  cedula: string;
  email: string;
  userAgent: string;
  ipAddress: string;
  expiresAt: Date;
}) {
  try {
    const rows = await db
      .insert(campusSessions)
      .values({
        id: input.id,
        tokenHash: input.tokenHash,
        uid: input.uid,
        cedula: input.cedula,
        email: input.email,
        userAgent: input.userAgent.slice(0, 260),
        ipAddress: input.ipAddress.slice(0, 80),
        expiresAt: input.expiresAt,
        createdAt: new Date(),
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('createCampusSession', error);
  }
}

export async function getActiveCampusSessionByTokenHash(tokenHash: string) {
  try {
    const now = new Date();
    const rows = await db
      .select()
      .from(campusSessions)
      .where(
        and(
          eq(campusSessions.tokenHash, tokenHash),
          isNull(campusSessions.revokedAt),
          gt(campusSessions.expiresAt, now)
        )
      )
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getActiveCampusSessionByTokenHash', error);
  }
}

export async function revokeCampusSessionByTokenHash(tokenHash: string) {
  try {
    await db
      .update(campusSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(campusSessions.tokenHash, tokenHash), isNull(campusSessions.revokedAt)));
  } catch (error) {
    dbError('revokeCampusSessionByTokenHash', error);
  }
}

export async function revokeAllCampusSessionsForUid(uid: string) {
  try {
    await db
      .update(campusSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(campusSessions.uid, uid), isNull(campusSessions.revokedAt)));
  } catch (error) {
    dbError('revokeAllCampusSessionsForUid', error);
  }
}

export async function createAccountRecoveryRequest(input: {
  id: string;
  referenceCode: string;
  uid: string;
  cedula: string;
  displayName: string;
  contactEmail: string;
  codeSalt: string;
  codeHash: string;
  expiresAt: Date;
}) {
  try {
    await db
      .update(accountRecoveryRequests)
      .set({ status: 'expired' })
      .where(
        and(
          eq(accountRecoveryRequests.cedula, input.cedula),
          eq(accountRecoveryRequests.status, 'code_sent')
        )
      );

    const rows = await db
      .insert(accountRecoveryRequests)
      .values({
        id: input.id,
        referenceCode: input.referenceCode,
        uid: input.uid,
        cedula: input.cedula,
        displayName: input.displayName,
        contactEmail: input.contactEmail,
        codeSalt: input.codeSalt,
        codeHash: input.codeHash,
        attempts: 0,
        status: 'code_sent',
        expiresAt: input.expiresAt,
        createdAt: new Date(),
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('createAccountRecoveryRequest', error);
  }
}

export async function getLatestActiveRecoveryRequest(cedula: string) {
  try {
    const rows = await db
      .select()
      .from(accountRecoveryRequests)
      .where(
        and(
          eq(accountRecoveryRequests.cedula, cedula.trim()),
          eq(accountRecoveryRequests.status, 'code_sent')
        )
      )
      .orderBy(desc(accountRecoveryRequests.createdAt))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getLatestActiveRecoveryRequest', error);
  }
}

export async function incrementRecoveryAttempts(id: string, lockAsExpired: boolean) {
  try {
    await db
      .update(accountRecoveryRequests)
      .set({
        attempts: sql`${accountRecoveryRequests.attempts} + 1`,
        ...(lockAsExpired ? { status: 'expired' } : {}),
      })
      .where(eq(accountRecoveryRequests.id, id));
  } catch (error) {
    dbError('incrementRecoveryAttempts', error);
  }
}

export async function markRecoveryRequestVerified(
  id: string,
  resetTokenHash?: string,
  resetTokenExpiresAt?: Date
) {
  try {
    const now = new Date();
    const rows = await db
      .update(accountRecoveryRequests)
      .set({
        status: 'verified',
        verifiedAt: now,
        ...(resetTokenHash ? { resetTokenHash } : {}),
        ...(resetTokenExpiresAt ? { resetTokenExpiresAt } : {}),
      })
      .where(eq(accountRecoveryRequests.id, id))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    dbError('markRecoveryRequestVerified', error);
  }
}

export async function getVerifiedRecoveryRequestByResetToken(
  cedula: string,
  resetTokenHash: string
) {
  try {
    const now = new Date();
    const rows = await db
      .select()
      .from(accountRecoveryRequests)
      .where(
        and(
          eq(accountRecoveryRequests.cedula, cedula.trim()),
          eq(accountRecoveryRequests.status, 'verified'),
          eq(accountRecoveryRequests.resetTokenHash, resetTokenHash),
          gt(accountRecoveryRequests.resetTokenExpiresAt, now)
        )
      )
      .orderBy(desc(accountRecoveryRequests.verifiedAt))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getVerifiedRecoveryRequestByResetToken', error);
  }
}

export async function completeRecoveryPasswordReset(id: string) {
  try {
    const rows = await db
      .update(accountRecoveryRequests)
      .set({
        status: 'resolved',
        resetTokenHash: '',
        resetTokenExpiresAt: null,
        resolvedAt: new Date(),
        resolvedByName: 'Restablecido por el usuario',
      })
      .where(eq(accountRecoveryRequests.id, id))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    dbError('completeRecoveryPasswordReset', error);
  }
}

export async function listSqlRecoveryRequests() {
  try {
    const rows = await db
      .select({
        id: accountRecoveryRequests.id,
        referenceCode: accountRecoveryRequests.referenceCode,
        uid: accountRecoveryRequests.uid,
        cedula: accountRecoveryRequests.cedula,
        displayName: accountRecoveryRequests.displayName,
        contactEmail: accountRecoveryRequests.contactEmail,
        status: accountRecoveryRequests.status,
        verifiedAt: accountRecoveryRequests.verifiedAt,
        resolvedAt: accountRecoveryRequests.resolvedAt,
        resolvedByName: accountRecoveryRequests.resolvedByName,
        createdAt: accountRecoveryRequests.createdAt,
      })
      .from(accountRecoveryRequests)
      .where(inArray(accountRecoveryRequests.status, ['verified', 'resolved']))
      .orderBy(desc(accountRecoveryRequests.createdAt))
      .limit(100);
    return rows;
  } catch (error) {
    dbError('listSqlRecoveryRequests', error);
  }
}

export async function resolveSqlRecoveryRequest(id: string, resolvedByName: string) {
  try {
    const rows = await db
      .update(accountRecoveryRequests)
      .set({
        status: 'resolved',
        resolvedAt: new Date(),
        resolvedByName: resolvedByName.slice(0, 160),
      })
      .where(eq(accountRecoveryRequests.id, id))
      .returning({
        id: accountRecoveryRequests.id,
        referenceCode: accountRecoveryRequests.referenceCode,
        status: accountRecoveryRequests.status,
        resolvedAt: accountRecoveryRequests.resolvedAt,
        resolvedByName: accountRecoveryRequests.resolvedByName,
      });
    return rows[0] ?? null;
  } catch (error) {
    dbError('resolveSqlRecoveryRequest', error);
  }
}

export async function createRegistrationEmailVerification(input: {
  id: string;
  cedula: string;
  contactEmail: string;
  displayName: string;
  codeSalt: string;
  codeHash: string;
  maxAttempts: number;
  expiresAt: Date;
}) {
  try {
    const cleanCedula = input.cedula.trim();
    const cleanEmail = input.contactEmail.trim().toLowerCase();

    await db
      .update(registrationEmailVerifications)
      .set({ status: 'expired' })
      .where(
        and(
          eq(registrationEmailVerifications.cedula, cleanCedula),
          eq(registrationEmailVerifications.status, 'pending')
        )
      );

    const rows = await db
      .insert(registrationEmailVerifications)
      .values({
        id: input.id,
        cedula: cleanCedula,
        contactEmail: cleanEmail,
        displayName: input.displayName.slice(0, 160),
        codeSalt: input.codeSalt,
        codeHash: input.codeHash,
        attempts: 0,
        maxAttempts: input.maxAttempts,
        status: 'pending',
        expiresAt: input.expiresAt,
        createdAt: new Date(),
      })
      .returning();
    return rows[0];
  } catch (error) {
    dbError('createRegistrationEmailVerification', error);
  }
}

export async function getLatestPendingRegistrationVerification(
  cedula: string,
  contactEmail: string
) {
  try {
    const cleanCedula = cedula.trim();
    const cleanEmail = contactEmail.trim().toLowerCase();
    const rows = await db
      .select()
      .from(registrationEmailVerifications)
      .where(
        and(
          eq(registrationEmailVerifications.cedula, cleanCedula),
          eq(registrationEmailVerifications.contactEmail, cleanEmail),
          eq(registrationEmailVerifications.status, 'pending')
        )
      )
      .orderBy(desc(registrationEmailVerifications.createdAt))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    dbError('getLatestPendingRegistrationVerification', error);
  }
}

export async function incrementRegistrationVerificationAttempts(
  id: string,
  nextStatus?: 'locked' | 'expired'
) {
  try {
    await db
      .update(registrationEmailVerifications)
      .set({
        attempts: sql`${registrationEmailVerifications.attempts} + 1`,
        ...(nextStatus ? { status: nextStatus } : {}),
      })
      .where(eq(registrationEmailVerifications.id, id));
  } catch (error) {
    dbError('incrementRegistrationVerificationAttempts', error);
  }
}

export async function markRegistrationVerificationVerified(id: string) {
  try {
    const rows = await db
      .update(registrationEmailVerifications)
      .set({
        status: 'verified',
        verifiedAt: new Date(),
      })
      .where(eq(registrationEmailVerifications.id, id))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    dbError('markRegistrationVerificationVerified', error);
  }
}


