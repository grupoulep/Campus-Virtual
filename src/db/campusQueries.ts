import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  campusCourses,
  campusEnrollments,
  campusUsers,
  coursePanelEntries,
  courseStructureNodes,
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
          updatedAt: now,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    dbError('upsertCampusUser', error);
  }
}

export async function listSqlCampusUsers() {
  try {
    return await db.select().from(campusUsers).orderBy(desc(campusUsers.createdAt)).limit(300);
  } catch (error) {
    dbError('listSqlCampusUsers', error);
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
  'course_structure_nodes',
  'course_panel_entries',
  'campus_enrollments',
  'teacher_student_notes',
  'teacher_audit_logs',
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
      SELECT 'course_structure_nodes', COUNT(*)::int FROM course_structure_nodes
      UNION ALL
      SELECT 'course_panel_entries', COUNT(*)::int FROM course_panel_entries
      UNION ALL
      SELECT 'campus_enrollments', COUNT(*)::int FROM campus_enrollments
      UNION ALL
      SELECT 'teacher_student_notes', COUNT(*)::int FROM teacher_student_notes
      UNION ALL
      SELECT 'teacher_audit_logs', COUNT(*)::int FROM teacher_audit_logs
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
