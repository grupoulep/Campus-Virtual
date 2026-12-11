# Security Specification — Campus Virtual Fundación ULEP (Teacher Panel, Private Notes & Audit Trail)

## Authentication & Authorization Model
- **Method**: Firebase Auth Email/Password mapped deterministically from the user's numeric **Cédula** (`^[0-9]{5,15}$`) to `<cedula>@campus.fundacionulep.fun`.
- **Roles**:
  - `isAdmin()`: Primary admin (`902050377@campus.fundacionulep.fun`) or UID present in `/admins/{uid}`.
  - `isTeacher()`: Approved campus account in `/campus_users/{uid}` with `role == 'teacher'` and `accountStatus == 'approved'`.
  - `isStaff()`: `isAdmin() || isTeacher()`.
  - `isApprovedCampusUser()`: `isAdmin()` or approved campus account in `/campus_users/{uid}`.

## Collection Invariants
1. **Default-Deny Catch-All**: `match /{document=**} { allow read, write: if false; }`.
2. **`/admins/{uid}`**: Self-`get` only; `list`, `create`, `update`, `delete` denied.
3. **`/campus_users/{userId}`**:
   - PII isolated: `get` by owner or `isStaff()`; `list` by `isStaff()`.
   - Teachers can update student records (`existing().role == 'student' && incoming().role == 'student'`) without changing immutable `uid`, `cedula`, `email`, `createdAt`, or escalating roles.
   - Students can only edit non-privileged fields (UI restricts to `phone`).
4. **`/campus_courses/{courseId}` & `/lessons/{lessonId}`**:
   - `isPublished == false` represents course templates (staff-only); `isPublished == true` represents active courses with optional `startDate` and `endDate`.
   - Lesson reads strictly require `isStaff()` or an existing enrollment at `/campus_enrollments/{request.auth.uid}_{courseId}`.
5. **`/campus_enrollments/{enrollmentId}`**: Creation and deletion strictly restricted to `isStaff()`.
6. **`/campus_teacher_notes/{noteId}`**: Private teacher comments on students. Strictly `isStaff()` for `get`, `list`, `create`, `delete`; `update` denied; students NEVER have read or write access.
7. **`/campus_teacher_audit_logs/{logId}`**: Immutable append-only audit trail recording every teacher panel action with `actorUid == request.auth.uid`, `ipAddress`, `deviceInfo`, and server `createdAt == request.time`. `get`, `list`, `create` restricted to `isStaff()`; `update` and `delete` strictly denied for everyone.
