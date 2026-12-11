import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { collectClientAuditMeta } from '../campus/clientMeta';
import {
  addLessonToCourse,
  assignStudentToCourse,
  createCourse,
  createTeacherAuditLog,
  createTeacherNote,
  deleteCourse,
  deleteEnrollmentAdmin,
  deleteLessonFromCourse,
  deleteTeacherNote,
  listAllEnrollments,
  listCourseLessons,
  listTeacherAuditLogs,
  listTeacherNotes,
  publishTemplateAsActiveCourse,
  updateCourse,
  updateStudentProfileStaff,
  type CourseFormPayload,
  type LessonFormPayload,
  type StaffStudentEditPayload,
} from '../campus/firestoreCampus';
import {
  addTestLesson,
  assignTestStudentToCourse,
  createTestAuditLog,
  createTestCourse,
  createTestTeacherNote,
  deleteTestCourse,
  deleteTestEnrollment,
  deleteTestLesson,
  deleteTestTeacherNote,
  listTestAllEnrollments,
  listTestAuditLogs,
  listTestCourseLessons,
  listTestTeacherNotes,
  publishTestTemplateAsActiveCourse,
  updateTestCourse,
  updateTestStudentProfile,
} from '../campus/testMode';
import type {
  AuditTargetType,
  CampusCourse,
  CampusEnrollment,
  CampusLesson,
  CampusUserProfile,
  TeacherAuditLog,
  TeacherSectionId,
  TeacherStudentNote,
} from '../campus/types';
import TeacherActiveCoursesSection from './teacher/TeacherActiveCoursesSection';
import TeacherAssignmentsSection from './teacher/TeacherAssignmentsSection';
import TeacherAuditSection from './teacher/TeacherAuditSection';
import TeacherDashboardSection from './teacher/TeacherDashboardSection';
import TeacherSqlStatusSection from './teacher/TeacherSqlStatusSection';
import TeacherStudentsSection from './teacher/TeacherStudentsSection';
import TeacherTemplatesSection from './teacher/TeacherTemplatesSection';

interface TeacherPanelContainerProps {
  activeSection: TeacherSectionId;
  actorProfile: CampusUserProfile;
  ownerUid: string;
  courses: CampusCourse[];
  users: CampusUserProfile[];
  isAdmin: boolean;
  isTestMode: boolean;
  seeding: boolean;
  seedingStudents: boolean;
  onSeedStarterCourses: () => Promise<void>;
  onSeedDemoStudents: () => Promise<void>;
  onDataChanged: () => Promise<void>;
  onNavigateSection: (section: TeacherSectionId) => void;
}

export default function TeacherPanelContainer({
  activeSection,
  actorProfile,
  ownerUid,
  courses,
  users,
  isAdmin,
  isTestMode,
  seeding,
  seedingStudents,
  onSeedStarterCourses,
  onSeedDemoStudents,
  onDataChanged,
  onNavigateSection,
}: TeacherPanelContainerProps) {
  const [enrollments, setEnrollments] = useState<CampusEnrollment[]>([]);
  const [teacherNotes, setTeacherNotes] = useState<TeacherStudentNote[]>([]);
  const [auditLogs, setAuditLogs] = useState<TeacherAuditLog[]>([]);
  const [loadingPanel, setLoadingPanel] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const loadPanelRecords = useCallback(async () => {
    setLoadingPanel(true);
    try {
      if (isTestMode) {
        setEnrollments(listTestAllEnrollments());
        setTeacherNotes(listTestTeacherNotes());
        setAuditLogs(listTestAuditLogs());
      } else {
        const [loadedEnrollments, loadedNotes, loadedLogs] = await Promise.all([
          listAllEnrollments(),
          listTeacherNotes(),
          listTeacherAuditLogs(),
        ]);
        setEnrollments(loadedEnrollments);
        setTeacherNotes(loadedNotes);
        setAuditLogs(loadedLogs);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'No fue posible cargar los datos del panel.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setLoadingPanel(false);
    }
  }, [isTestMode]);

  useEffect(() => {
    void loadPanelRecords();
  }, [loadPanelRecords]);

  const recordAudit = useCallback(
    async (entry: {
      action: string;
      targetType: AuditTargetType;
      targetName: string;
      details: string;
    }) => {
      try {
        const { ipAddress, deviceInfo } = await collectClientAuditMeta();
        const created = isTestMode
          ? createTestAuditLog({
              actor: actorProfile,
              action: entry.action,
              targetType: entry.targetType,
              targetName: entry.targetName,
              details: entry.details,
              ipAddress,
              deviceInfo,
            })
          : await createTeacherAuditLog({
              actor: actorProfile,
              action: entry.action,
              targetType: entry.targetType,
              targetName: entry.targetName,
              details: entry.details,
              ipAddress,
              deviceInfo,
            });
        setAuditLogs((prev) => [created, ...prev]);
      } catch {
        // Do not block primary UI flow if audit metadata fails transiently
      }
    },
    [actorProfile, isTestMode]
  );

  const runAction = async (
    task: () => Promise<void>,
    successMessage: string
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      await task();
      setFeedback({ type: 'success', message: successMessage });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Ocurrió un error al guardar los cambios.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setBusy(false);
    }
  };

  const students = useMemo(
    () => users.filter((u) => u.role === 'student'),
    [users]
  );

  const activeCourses = useMemo(
    () => courses.filter((c) => c.isPublished),
    [courses]
  );

  const templates = useMemo(
    () => courses.filter((c) => !c.isPublished),
    [courses]
  );

  const loadLessons = useCallback(
    async (courseId: string): Promise<CampusLesson[]> => {
      if (isTestMode) {
        return listTestCourseLessons(courseId);
      }
      return listCourseLessons(courseId);
    },
    [isTestMode]
  );

  // --- Assignment Handlers ---
  const handleAssignCourses = async (params: {
    student: CampusUserProfile;
    courses: CampusCourse[];
    reference: string;
  }) => {
    await runAction(async () => {
      for (const course of params.courses) {
        if (isTestMode) {
          assignTestStudentToCourse({
            student: params.student,
            course,
            paymentReference: params.reference,
          });
        } else {
          await assignStudentToCourse({
            student: params.student,
            course,
            paymentReference: params.reference,
          });
        }
      }
      const titles = params.courses.map((c) => c.title).join(', ');
      await recordAudit({
        action: 'ASIGNAR_CURSOS',
        targetType: 'enrollment',
        targetName: `${params.student.displayName} (CC ${params.student.cedula})`,
        details: `Se asignó ${params.courses.length} curso(s): ${titles}.${
          params.reference.trim() ? ` Ref: ${params.reference.trim()}.` : ''
        }`,
      });
      await loadPanelRecords();
      await onDataChanged();
    }, `Se asignaron ${params.courses.length} curso(s) a ${params.student.displayName}.`);
  };

  const handleRemoveEnrollment = async (enrollment: CampusEnrollment) => {
    await runAction(async () => {
      if (isTestMode) {
        deleteTestEnrollment(enrollment.id);
      } else {
        await deleteEnrollmentAdmin(enrollment.id);
      }
      await recordAudit({
        action: 'RETIRAR_CURSO_ESTUDIANTE',
        targetType: 'enrollment',
        targetName: `${enrollment.userName} (CC ${enrollment.userCedula})`,
        details: `Se retiró la matrícula del curso "${enrollment.courseTitle}".`,
      });
      await loadPanelRecords();
      await onDataChanged();
    }, `Curso retirado de ${enrollment.userName}.`);
  };

  // --- Student Profile & Internal Notes Handlers ---
  const handleSaveStudent = async (
    student: CampusUserProfile,
    payload: StaffStudentEditPayload
  ) => {
    await runAction(async () => {
      const changes: string[] = [];
      if (student.firstName !== payload.firstName || student.firstLastName !== payload.firstLastName) {
        changes.push('nombre completo');
      }
      if (student.phone !== payload.phone) {
        changes.push(`teléfono (${student.phone || 'vacío'} → ${payload.phone})`);
      }
      if (student.contactEmail !== payload.contactEmail) {
        changes.push(`correo (${student.contactEmail || 'vacío'} → ${payload.contactEmail})`);
      }
      if (student.program !== payload.program) {
        changes.push(`programa (${student.program || 'vacío'} → ${payload.program})`);
      }
      if (student.accountStatus !== payload.accountStatus) {
        changes.push(`estado (${student.accountStatus} → ${payload.accountStatus})`);
      }
      if (student.birthDate !== payload.birthDate || student.issueDate !== payload.issueDate) {
        changes.push('fechas de documento/nacimiento');
      }

      if (isTestMode) {
        updateTestStudentProfile(student.uid, payload);
      } else {
        await updateStudentProfileStaff(student.uid, payload);
      }

      await recordAudit({
        action: 'EDITAR_ESTUDIANTE',
        targetType: 'student',
        targetName: `${student.displayName} (CC ${student.cedula})`,
        details:
          changes.length > 0
            ? `Se actualizó: ${changes.join(', ')}.`
            : 'Se guardó actualización del perfil del estudiante.',
      });
      await onDataChanged();
    }, `Información de ${student.displayName} actualizada.`);
  };

  const handleAddNote = async (student: CampusUserProfile, content: string) => {
    await runAction(async () => {
      const created = isTestMode
        ? createTestTeacherNote({ student, author: actorProfile, content })
        : await createTeacherNote({ student, author: actorProfile, content });
      setTeacherNotes((prev) => [created, ...prev]);

      await recordAudit({
        action: 'AGREGAR_COMENTARIO_INTERNO',
        targetType: 'note',
        targetName: `${student.displayName} (CC ${student.cedula})`,
        details: `Comentario privado agregado: "${content.slice(0, 140)}${content.length > 140 ? '...' : ''}"`,
      });
    }, `Comentario docente guardado para ${student.displayName}.`);
  };

  const handleDeleteNote = async (note: TeacherStudentNote) => {
    await runAction(async () => {
      if (isTestMode) {
        deleteTestTeacherNote(note.id);
      } else {
        await deleteTeacherNote(note.id);
      }
      setTeacherNotes((prev) => prev.filter((n) => n.id !== note.id));

      await recordAudit({
        action: 'ELIMINAR_COMENTARIO_INTERNO',
        targetType: 'note',
        targetName: `${note.studentName} (CC ${note.studentCedula})`,
        details: `Se eliminó comentario interno creado por ${note.authorName}.`,
      });
    }, 'Comentario docente eliminado.');
  };

  // --- Templates Handlers ---
  const handleCreateTemplate = async (
    payload: CourseFormPayload,
    firstLesson?: LessonFormPayload
  ) => {
    await runAction(async () => {
      if (isTestMode) {
        createTestCourse(ownerUid, { ...payload, isPublished: false }, firstLesson);
      } else {
        await createCourse(ownerUid, { ...payload, isPublished: false }, firstLesson);
      }
      await recordAudit({
        action: 'CREAR_PLANTILLA',
        targetType: 'template',
        targetName: payload.title,
        details: `Nueva plantilla creada en categoría ${payload.category} (${payload.duration})${
          firstLesson ? ` con lección inicial "${firstLesson.title}".` : '.'
        }`,
      });
      await onDataChanged();
    }, `Plantilla "${payload.title}" creada correctamente.`);
  };

  const handleUpdateTemplate = async (course: CampusCourse, payload: CourseFormPayload) => {
    await runAction(async () => {
      if (isTestMode) {
        updateTestCourse(course.id, { ...payload, isPublished: false }, course.lessonCount);
      } else {
        await updateCourse(course.id, { ...payload, isPublished: false }, course.lessonCount);
      }
      await recordAudit({
        action: 'EDITAR_PLANTILLA',
        targetType: 'template',
        targetName: payload.title,
        details: `Se modificaron los datos base de la plantilla "${course.title}".`,
      });
      await onDataChanged();
    }, `Plantilla "${payload.title}" actualizada.`);
  };

  const handleDeleteTemplate = async (course: CampusCourse) => {
    await runAction(async () => {
      if (isTestMode) {
        deleteTestCourse(course.id);
      } else {
        await deleteCourse(course.id);
      }
      await recordAudit({
        action: 'ELIMINAR_PLANTILLA',
        targetType: 'template',
        targetName: course.title,
        details: `Se eliminó la plantilla "${course.title}" y sus lecciones asociadas.`,
      });
      await onDataChanged();
    }, `Plantilla "${course.title}" eliminada.`);
  };

  const handlePublishTemplate = async (params: {
    template: CampusCourse;
    startDate: string;
    endDate: string;
  }) => {
    await runAction(async () => {
      if (isTestMode) {
        publishTestTemplateAsActiveCourse({
          ownerUid,
          template: params.template,
          startDate: params.startDate,
          endDate: params.endDate,
        });
      } else {
        await publishTemplateAsActiveCourse({
          ownerUid,
          template: params.template,
          startDate: params.startDate,
          endDate: params.endDate,
        });
      }
      await recordAudit({
        action: 'PUBLICAR_PLANTILLA',
        targetType: 'course',
        targetName: params.template.title,
        details: `Plantilla publicada como curso activo. Fechas: ${params.startDate || 'sin inicio'} a ${
          params.endDate || 'sin cierre'
        }.`,
      });
      await onDataChanged();
    }, `La plantilla "${params.template.title}" fue publicada en Cursos activos.`);
  };

  // --- Active Courses & Lessons Handlers ---
  const handleCreateActiveCourse = async (payload: CourseFormPayload) => {
    await runAction(async () => {
      if (isTestMode) {
        createTestCourse(ownerUid, { ...payload, isPublished: true });
      } else {
        await createCourse(ownerUid, { ...payload, isPublished: true });
      }
      await recordAudit({
        action: 'CREAR_CURSO_ACTIVO',
        targetType: 'course',
        targetName: payload.title,
        details: `Se creó curso activo (${payload.category}, ${payload.duration}). Fechas: ${
          payload.startDate || 'sin inicio'
        } a ${payload.endDate || 'sin cierre'}.`,
      });
      await onDataChanged();
    }, `Curso activo "${payload.title}" creado.`);
  };

  const handleUpdateCourse = async (course: CampusCourse, payload: CourseFormPayload) => {
    await runAction(async () => {
      if (isTestMode) {
        updateTestCourse(course.id, { ...payload, isPublished: true }, course.lessonCount);
      } else {
        await updateCourse(course.id, { ...payload, isPublished: true }, course.lessonCount);
      }
      await recordAudit({
        action: 'EDITAR_CURSO_ACTIVO',
        targetType: 'course',
        targetName: payload.title,
        details: `Se actualizaron datos/fechas del curso "${payload.title}" (${
          payload.startDate || 'sin inicio'
        } → ${payload.endDate || 'sin cierre'}).`,
      });
      await onDataChanged();
    }, `Datos del curso "${payload.title}" guardados.`);
  };

  const handleMoveCourseToTemplates = async (course: CampusCourse) => {
    await runAction(async () => {
      const payload: CourseFormPayload = {
        title: course.title,
        category: course.category,
        level: course.level,
        duration: course.duration,
        instructorName: course.instructorName,
        priceLabel: course.priceLabel,
        summary: course.summary,
        description: course.description,
        coverImage: course.coverImage,
        isPublished: false,
        startDate: course.startDate ?? '',
        endDate: course.endDate ?? '',
      };
      if (isTestMode) {
        updateTestCourse(course.id, payload, course.lessonCount);
      } else {
        await updateCourse(course.id, payload, course.lessonCount);
      }
      await recordAudit({
        action: 'MOVER_CURSO_A_PLANTILLAS',
        targetType: 'course',
        targetName: course.title,
        details: `El curso activo "${course.title}" fue desactivado y trasladado a Plantillas.`,
      });
      await onDataChanged();
    }, `"${course.title}" se movió a Plantillas.`);
  };

  const handleDeleteCourse = async (course: CampusCourse) => {
    await runAction(async () => {
      if (isTestMode) {
        deleteTestCourse(course.id);
      } else {
        await deleteCourse(course.id);
      }
      await recordAudit({
        action: 'ELIMINAR_CURSO_ACTIVO',
        targetType: 'course',
        targetName: course.title,
        details: `Se eliminó el curso activo "${course.title}" y todas sus lecciones.`,
      });
      await loadPanelRecords();
      await onDataChanged();
    }, `Curso "${course.title}" eliminado.`);
  };

  const handleAddLesson = async (course: CampusCourse, payload: LessonFormPayload) => {
    await runAction(async () => {
      if (isTestMode) {
        addTestLesson(course.id, payload);
      } else {
        await addLessonToCourse(course.id, payload, course.lessonCount);
      }
      await recordAudit({
        action: 'AGREGAR_LECCION',
        targetType: 'lesson',
        targetName: `${course.title} · ${payload.title}`,
        details: `Se agregó lección "${payload.title}" en ${payload.moduleTitle} (${payload.durationMinutes} min).`,
      });
      await onDataChanged();
    }, `Lección "${payload.title}" agregada.`);
  };

  const handleDeleteLesson = async (course: CampusCourse, lesson: CampusLesson) => {
    await runAction(async () => {
      if (isTestMode) {
        deleteTestLesson(course.id, lesson.id);
      } else {
        await deleteLessonFromCourse(course.id, lesson.id, course.lessonCount);
      }
      await recordAudit({
        action: 'ELIMINAR_LECCION',
        targetType: 'lesson',
        targetName: `${course.title} · ${lesson.title}`,
        details: `Se eliminó la lección #${lesson.order} "${lesson.title}" del curso "${course.title}".`,
      });
      await onDataChanged();
    }, `Lección "${lesson.title}" eliminada.`);
  };

  if (loadingPanel) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
        <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
        <span>Cargando módulo docente...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeSection === 'teacher-dashboard' && (
        <TeacherDashboardSection
          courses={courses}
          users={users}
          enrollments={enrollments}
          isAdmin={isAdmin}
          seeding={seeding}
          seedingStudents={seedingStudents}
          onSeedStarterCourses={onSeedStarterCourses}
          onSeedDemoStudents={onSeedDemoStudents}
          onNavigateSection={onNavigateSection}
        />
      )}

      {activeSection === 'teacher-assignments' && (
        <TeacherAssignmentsSection
          students={students}
          activeCourses={activeCourses}
          enrollments={enrollments}
          busy={busy}
          onAssignCourses={handleAssignCourses}
          onRemoveEnrollment={handleRemoveEnrollment}
        />
      )}

      {activeSection === 'teacher-students' && (
        <TeacherStudentsSection
          students={students}
          teacherNotes={teacherNotes}
          busy={busy}
          onSaveStudent={handleSaveStudent}
          onAddNote={handleAddNote}
          onDeleteNote={handleDeleteNote}
        />
      )}

      {activeSection === 'teacher-templates' && (
        <TeacherTemplatesSection
          templates={templates}
          actorProfile={actorProfile}
          defaultInstructorName={actorProfile.displayName}
          isTestMode={isTestMode}
          busy={busy}
          loadLessons={loadLessons}
          onCreateTemplate={handleCreateTemplate}
          onUpdateTemplate={handleUpdateTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onAddLesson={handleAddLesson}
          onDeleteLesson={handleDeleteLesson}
          onPublishTemplate={handlePublishTemplate}
          onAudit={recordAudit}
        />
      )}

      {activeSection === 'teacher-active-courses' && (
        <TeacherActiveCoursesSection
          activeCourses={activeCourses}
          actorProfile={actorProfile}
          defaultInstructorName={actorProfile.displayName}
          isTestMode={isTestMode}
          busy={busy}
          onCreateActiveCourse={handleCreateActiveCourse}
          onUpdateCourse={handleUpdateCourse}
          onMoveCourseToTemplates={handleMoveCourseToTemplates}
          onDeleteCourse={handleDeleteCourse}
          onAudit={recordAudit}
        />
      )}

      {activeSection === 'teacher-audit' && <TeacherAuditSection logs={auditLogs} />}

      {activeSection === 'teacher-sql-status' && (
        <TeacherSqlStatusSection isTestMode={isTestMode} />
      )}
    </div>
  );
}
