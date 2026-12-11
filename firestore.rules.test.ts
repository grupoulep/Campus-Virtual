/**
 * Security Rules Verification Plan — Teacher Panel, Private Notes & Immutable Audit Trail
 */

export const FIRESTORE_RULES_TEST_CASES = [
  { id: 'DD-01', name: 'Unauthenticated user cannot read or write any collection', expected: 'DENY' },
  { id: 'DD-02', name: 'Registering student cannot self-approve or self-assign role=teacher/admin', expected: 'DENY' },
  { id: 'DD-03', name: 'Approved student CANNOT self-enroll (create campus_enrollments)', expected: 'DENY' },
  { id: 'DD-04', name: 'Unenrolled student CANNOT read course lessons', expected: 'DENY' },
  { id: 'DD-05', name: 'Student CANNOT read, list, create, or delete /campus_teacher_notes', expected: 'DENY' },
  { id: 'DD-06', name: 'Student CANNOT read, list, or create /campus_teacher_audit_logs', expected: 'DENY' },
  { id: 'DD-07', name: 'Teacher or Admin CANNOT update or delete /campus_teacher_audit_logs (append-only)', expected: 'DENY' },
  { id: 'DD-08', name: 'Teacher CANNOT escalate a student role to teacher/admin or edit admin profiles', expected: 'DENY' },
  { id: 'DD-09', name: 'Teacher CANNOT forge authorUid or actorUid belonging to another user', expected: 'DENY' },
  { id: 'DD-10', name: 'Teacher can edit student info, create private notes, publish templates, and append audit logs', expected: 'ALLOW' },
  { id: 'DD-11', name: 'Enrolled student can read course lessons and update own lesson progress', expected: 'ALLOW' },
  { id: 'DD-12', name: 'Admin (902050377) can manage all users, approvals, courses, notes, and view audit logs', expected: 'ALLOW' },
] as const;
