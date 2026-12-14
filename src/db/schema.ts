import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const campusUsers = pgTable('campus_users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  cedula: text('cedula').notNull().default(''),
  firstName: text('first_name').notNull().default(''),
  secondName: text('second_name').notNull().default(''),
  firstLastName: text('first_last_name').notNull().default(''),
  secondLastName: text('second_last_name').notNull().default(''),
  displayName: text('display_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  birthDate: text('birth_date').notNull().default(''),
  issueDate: text('issue_date').notNull().default(''),
  contactEmail: text('contact_email').notNull().default(''),
  email: text('email').notNull(),
  photoUrl: text('photo_url').notNull().default(''),
  role: text('role').notNull().default('student'),
  accountStatus: text('account_status').notNull().default('pending'),
  program: text('program').notNull().default(''),
  bio: text('bio').notNull().default(''),
  assignedCourseIdsJson: text('assigned_course_ids_json').notNull().default('[]'),
  allowedPanelsJson: text('allowed_panels_json').notNull().default('[]'),
  passwordSalt: text('password_salt').notNull().default(''),
  passwordHash: text('password_hash').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const campusCourses = pgTable('campus_courses', {
  id: text('id').primaryKey(),
  code: text('code').notNull().default(''),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  category: text('category').notNull(),
  level: text('level').notNull(),
  duration: text('duration').notNull(),
  instructorName: text('instructor_name').notNull(),
  priceLabel: text('price_label').notNull(),
  summary: text('summary').notNull(),
  description: text('description').notNull(),
  coverImage: text('cover_image').notNull(),
  lessonCount: integer('lesson_count').notNull().default(0),
  isPublished: boolean('is_published').notNull().default(false),
  startDate: text('start_date').notNull().default(''),
  endDate: text('end_date').notNull().default(''),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const courseLessons = pgTable('course_lessons', {
  id: text('id').primaryKey(),
  courseId: text('course_id')
    .notNull()
    .references(() => campusCourses.id, { onDelete: 'cascade' }),
  order: integer('order').notNull().default(1),
  title: text('title').notNull(),
  moduleTitle: text('module_title').notNull().default('Módulo 1'),
  durationMinutes: integer('duration_minutes').notNull().default(15),
  content: text('content').notNull().default(''),
  videoUrl: text('video_url').notNull().default(''),
  quizQuestion: text('quiz_question').notNull().default(''),
  quizOptionsJson: text('quiz_options_json').notNull().default('[]'),
  quizCorrectIndex: integer('quiz_correct_index').notNull().default(-1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const courseStructureNodes = pgTable('course_structure_nodes', {
  id: text('id').primaryKey(),
  courseId: text('course_id')
    .notNull()
    .references(() => campusCourses.id, { onDelete: 'cascade' }),
  nodeType: text('node_type').notNull(),
  parentId: text('parent_id').notNull().default(''),
  order: integer('order').notNull().default(1),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  panelType: text('panel_type').notNull().default(''),
  content: text('content').notNull().default(''),
  resourceUrl: text('resource_url').notNull().default(''),
  dueDate: text('due_date').notNull().default(''),
  quizQuestion: text('quiz_question').notNull().default(''),
  quizOptionsJson: text('quiz_options_json').notNull().default('[]'),
  quizCorrectIndex: integer('quiz_correct_index').notNull().default(-1),
  examConfigJson: text('exam_config_json').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const coursePanelEntries = pgTable('course_panel_entries', {
  id: text('id').primaryKey(),
  courseId: text('course_id')
    .notNull()
    .references(() => campusCourses.id, { onDelete: 'cascade' }),
  panelId: text('panel_id').notNull(),
  entryType: text('entry_type').notNull(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  authorCedula: text('author_cedula').notNull().default(''),
  authorRole: text('author_role').notNull().default('student'),
  content: text('content').notNull(),
  attachmentUrl: text('attachment_url').notNull().default(''),
  gradeScore: doublePrecision('grade_score'),
  gradeFeedback: text('grade_feedback').notNull().default(''),
  gradedByName: text('graded_by_name').notNull().default(''),
  gradedAtIso: text('graded_at_iso').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const campusEnrollments = pgTable('campus_enrollments', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  userCedula: text('user_cedula').notNull().default(''),
  userName: text('user_name').notNull(),
  userEmail: text('user_email').notNull(),
  courseId: text('course_id')
    .notNull()
    .references(() => campusCourses.id, { onDelete: 'cascade' }),
  courseTitle: text('course_title').notNull(),
  paymentReference: text('payment_reference').notNull().default(''),
  status: text('status').notNull().default('active'),
  completedLessonIdsJson: text('completed_lesson_ids_json').notNull().default('[]'),
  progressPercent: integer('progress_percent').notNull().default(0),
  enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const teacherStudentNotes = pgTable('teacher_student_notes', {
  id: text('id').primaryKey(),
  studentId: text('student_id').notNull(),
  studentCedula: text('student_cedula').notNull().default(''),
  studentName: text('student_name').notNull(),
  authorUid: text('author_uid').notNull(),
  authorName: text('author_name').notNull(),
  authorCedula: text('author_cedula').notNull().default(''),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const teacherAuditLogs = pgTable('teacher_audit_logs', {
  id: text('id').primaryKey(),
  actorUid: text('actor_uid').notNull(),
  actorName: text('actor_name').notNull(),
  actorCedula: text('actor_cedula').notNull().default(''),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetName: text('target_name').notNull(),
  details: text('details').notNull(),
  ipAddress: text('ip_address').notNull().default(''),
  deviceInfo: text('device_info').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const accountRecoveryRequests = pgTable('account_recovery_requests', {
  id: text('id').primaryKey(),
  referenceCode: text('reference_code').notNull(),
  uid: text('uid').notNull(),
  cedula: text('cedula').notNull(),
  displayName: text('display_name').notNull().default(''),
  contactEmail: text('contact_email').notNull(),
  codeSalt: text('code_salt').notNull(),
  codeHash: text('code_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  status: text('status').notNull().default('code_sent'),
  expiresAt: timestamp('expires_at').notNull(),
  verifiedAt: timestamp('verified_at'),
  resetTokenHash: text('reset_token_hash').notNull().default(''),
  resetTokenExpiresAt: timestamp('reset_token_expires_at'),
  resolvedAt: timestamp('resolved_at'),
  resolvedByName: text('resolved_by_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const registrationEmailVerifications = pgTable('registration_email_verifications', {
  id: text('id').primaryKey(),
  cedula: text('cedula').notNull(),
  contactEmail: text('contact_email').notNull(),
  displayName: text('display_name').notNull().default(''),
  codeSalt: text('code_salt').notNull(),
  codeHash: text('code_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(3),
  status: text('status').notNull().default('pending'),
  expiresAt: timestamp('expires_at').notNull(),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const loginEmailCodes = pgTable('login_email_codes', {
  id: text('id').primaryKey(),
  uid: text('uid').notNull(),
  cedula: text('cedula').notNull(),
  contactEmail: text('contact_email').notNull(),
  displayName: text('display_name').notNull().default(''),
  codeSalt: text('code_salt').notNull(),
  codeHash: text('code_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(5),
  status: text('status').notNull().default('pending'),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const campusSessions = pgTable('campus_sessions', {
  id: text('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  uid: text('uid').notNull(),
  cedula: text('cedula').notNull(),
  email: text('email').notNull(),
  userAgent: text('user_agent').notNull().default(''),
  ipAddress: text('ip_address').notNull().default(''),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const campusCoursesRelations = relations(campusCourses, ({ many }) => ({
  lessons: many(courseLessons),
  structureNodes: many(courseStructureNodes),
  panelEntries: many(coursePanelEntries),
  enrollments: many(campusEnrollments),
}));

export const courseLessonsRelations = relations(courseLessons, ({ one }) => ({
  course: one(campusCourses, {
    fields: [courseLessons.courseId],
    references: [campusCourses.id],
  }),
}));

export const courseStructureNodesRelations = relations(courseStructureNodes, ({ one }) => ({
  course: one(campusCourses, {
    fields: [courseStructureNodes.courseId],
    references: [campusCourses.id],
  }),
}));

export const coursePanelEntriesRelations = relations(coursePanelEntries, ({ one }) => ({
  course: one(campusCourses, {
    fields: [coursePanelEntries.courseId],
    references: [campusCourses.id],
  }),
}));

export const campusEnrollmentsRelations = relations(campusEnrollments, ({ one }) => ({
  course: one(campusCourses, {
    fields: [campusEnrollments.courseId],
    references: [campusCourses.id],
  }),
}));
