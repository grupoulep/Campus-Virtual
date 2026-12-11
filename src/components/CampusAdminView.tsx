import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  addLessonToCourse,
  assignStudentToCourse,
  createCourse,
  deleteCourse,
  deleteEnrollmentAdmin,
  deleteLessonFromCourse,
  listAllEnrollments,
  listCourseLessons,
  updateCourse,
  type CourseFormPayload,
} from '../campus/firestoreCampus';
import {
  addTestLesson,
  assignTestStudentToCourse,
  createTestCourse,
  deleteTestCourse,
  deleteTestEnrollment,
  deleteTestLesson,
  listTestAllEnrollments,
  listTestCourseLessons,
  updateTestCourse,
} from '../campus/testMode';
import {
  BLUEPRINT_LIMITS,
  CAMPUS_COVER_OPTIONS,
  COURSE_CATEGORIES,
  COURSE_LEVELS,
  type CampusCourse,
  type CampusEnrollment,
  type CampusLesson,
  type CampusUserProfile,
  type CourseCategory,
  type CourseLevel,
} from '../campus/types';

interface CampusAdminViewProps {
  adminUid: string;
  courses: CampusCourse[];
  users: CampusUserProfile[];
  seeding: boolean;
  seedingStudents: boolean;
  mode?: 'admin' | 'teacher';
  isTestMode?: boolean;
  onSeedStarterCourses: () => Promise<void>;
  onSeedDemoStudents: () => Promise<void>;
  onCoursesChanged: () => Promise<void>;
  onNavigateApprovals: () => void;
}

type AdminTab = 'courses' | 'users' | 'enrollments';

const EMPTY_COURSE_FORM: CourseFormPayload = {
  title: '',
  category: 'Tecnología',
  level: 'Básico',
  duration: '24 horas',
  instructorName: '',
  priceLabel: 'Gratuito',
  summary: '',
  description: '',
  coverImage: CAMPUS_COVER_OPTIONS[0].path,
  isPublished: true,
};

export default function CampusAdminView({
  adminUid,
  courses,
  users,
  seeding,
  seedingStudents,
  mode = 'admin',
  isTestMode = false,
  onSeedStarterCourses,
  onSeedDemoStudents,
  onCoursesChanged,
  onNavigateApprovals,
}: CampusAdminViewProps) {
  const isTeacherMode = mode === 'teacher';
  const [activeTab, setActiveTab] = useState<AdminTab>('courses');
  const [enrollments, setEnrollments] = useState<CampusEnrollment[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Course editor modal/drawer state
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CampusCourse | null>(null);
  const [courseForm, setCourseForm] = useState<CourseFormPayload>(EMPTY_COURSE_FORM);
  const [firstLessonTitle, setFirstLessonTitle] = useState('');
  const [firstLessonContent, setFirstLessonContent] = useState('');
  const [savingCourse, setSavingCourse] = useState(false);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);

  // Lesson manager state for expanded course
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [expandedLessons, setExpandedLessons] = useState<CampusLesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(false);
  const [lessonModule, setLessonModule] = useState('Módulo 1 · Fundamentos');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonMinutes, setLessonMinutes] = useState(30);
  const [lessonContent, setLessonContent] = useState('');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [savingLesson, setSavingLesson] = useState(false);

  // Direct student enrollment assignment state (Teacher / Admin)
  const [expandedStudentsCourseId, setExpandedStudentsCourseId] = useState<string | null>(null);
  const [courseAssignStudentUid, setCourseAssignStudentUid] = useState('');
  const [courseAssignRef, setCourseAssignRef] = useState('ASIGNACION-DOCENTE-2026');
  const [assignStudentUid, setAssignStudentUid] = useState('');
  const [assignCourseId, setAssignCourseId] = useState('');
  const [assignRef, setAssignRef] = useState('ASIGNACION-DOCENTE-2026');
  const [assigningEnrollment, setAssigningEnrollment] = useState(false);

  const loadAdminRecords = async () => {
    setLoadingAdminData(true);
    try {
      const loadedEnrollments = isTestMode
        ? listTestAllEnrollments()
        : await listAllEnrollments();
      setEnrollments(loadedEnrollments);
    } finally {
      setLoadingAdminData(false);
    }
  };

  useEffect(() => {
    void loadAdminRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTestMode]);

  const loadExpandedLessons = async (courseId: string) => {
    setLoadingLessons(true);
    try {
      const list = isTestMode
        ? listTestCourseLessons(courseId)
        : await listCourseLessons(courseId);
      setExpandedLessons(list);
    } finally {
      setLoadingLessons(false);
    }
  };

  const handleToggleLessonsPanel = (courseId: string) => {
    setExpandedStudentsCourseId(null);
    if (expandedCourseId === courseId) {
      setExpandedCourseId(null);
      setExpandedLessons([]);
      return;
    }
    setExpandedCourseId(courseId);
    void loadExpandedLessons(courseId);
  };

  const handleToggleCourseStudentsPanel = (courseId: string) => {
    setExpandedCourseId(null);
    setExpandedLessons([]);
    if (expandedStudentsCourseId === courseId) {
      setExpandedStudentsCourseId(null);
      return;
    }
    setExpandedStudentsCourseId(courseId);
    setCourseAssignStudentUid('');
  };

  const openCreateForm = () => {
    setEditingCourse(null);
    setCourseForm(EMPTY_COURSE_FORM);
    setFirstLessonTitle('');
    setFirstLessonContent('');
    setShowCourseForm(true);
    setFeedback(null);
  };

  const openEditForm = (course: CampusCourse) => {
    setEditingCourse(course);
    setCourseForm({
      title: course.title,
      category: course.category,
      level: course.level,
      duration: course.duration,
      instructorName: course.instructorName,
      priceLabel: course.priceLabel,
      summary: course.summary,
      description: course.description,
      coverImage: course.coverImage,
      isPublished: course.isPublished,
    });
    setFirstLessonTitle('');
    setFirstLessonContent('');
    setShowCourseForm(true);
    setFeedback(null);
  };

  const handleSaveCourse = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (
      courseForm.title.trim().length < BLUEPRINT_LIMITS.courseTitleMin ||
      courseForm.summary.trim().length < BLUEPRINT_LIMITS.summaryMin ||
      courseForm.description.trim().length < BLUEPRINT_LIMITS.descriptionMin ||
      courseForm.instructorName.trim().length < 2
    ) {
      setFeedback({
        tone: 'err',
        text: 'Completa el título (mín. 3 caracteres), docente, resumen y descripción (mín. 10 caracteres).',
      });
      return;
    }

    setSavingCourse(true);
    setFeedback(null);
    try {
      if (editingCourse) {
        if (isTestMode) {
          updateTestCourse(editingCourse.id, courseForm, editingCourse.lessonCount);
        } else {
          await updateCourse(editingCourse.id, courseForm, editingCourse.lessonCount);
        }
        setFeedback({ tone: 'ok', text: 'Curso actualizado correctamente.' });
      } else {
        const hasInitialLesson =
          firstLessonTitle.trim().length >= 2 && firstLessonContent.trim().length >= 10;
        const initialLessonPayload = hasInitialLesson
          ? {
              order: 1,
              moduleTitle: 'Módulo 1 · Introducción',
              title: firstLessonTitle,
              durationMinutes: 30,
              content: firstLessonContent,
              videoUrl: '',
              quizQuestion: '',
              quizOptions: [],
              quizCorrectIndex: -1,
            }
          : undefined;

        if (isTestMode) {
          createTestCourse(adminUid, courseForm, initialLessonPayload);
        } else {
          await createCourse(adminUid, courseForm, initialLessonPayload);
        }
        setFeedback({ tone: 'ok', text: 'Nuevo curso creado en el Campus Virtual.' });
      }
      setShowCourseForm(false);
      await onCoursesChanged();
    } catch {
      setFeedback({ tone: 'err', text: 'No se pudo guardar el curso. Verifica los campos.' });
    } finally {
      setSavingCourse(false);
    }
  };

  const handleTogglePublished = async (course: CampusCourse) => {
    setFeedback(null);
    try {
      const nextPayload: CourseFormPayload = {
        title: course.title,
        category: course.category,
        level: course.level,
        duration: course.duration,
        instructorName: course.instructorName,
        priceLabel: course.priceLabel,
        summary: course.summary,
        description: course.description,
        coverImage: course.coverImage,
        isPublished: !course.isPublished,
      };
      if (isTestMode) {
        updateTestCourse(course.id, nextPayload, course.lessonCount);
      } else {
        await updateCourse(course.id, nextPayload, course.lessonCount);
      }
      await onCoursesChanged();
      setFeedback({
        tone: 'ok',
        text: !course.isPublished
          ? `Curso "${course.title}" publicado para estudiantes.`
          : `Curso "${course.title}" movido a borrador.`,
      });
    } catch {
      setFeedback({ tone: 'err', text: 'No se pudo actualizar el estado de publicación.' });
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    setFeedback(null);
    try {
      if (isTestMode) {
        deleteTestCourse(courseId);
      } else {
        await deleteCourse(courseId);
      }
      if (expandedCourseId === courseId) {
        setExpandedCourseId(null);
        setExpandedLessons([]);
      }
      setConfirmDeleteCourseId(null);
      await onCoursesChanged();
      setFeedback({ tone: 'ok', text: 'Curso eliminado del catálogo.' });
    } catch {
      setFeedback({ tone: 'err', text: 'No se pudo eliminar el curso.' });
    }
  };

  const handleAddLesson = async (e: React.FormEvent<HTMLFormElement>, course: CampusCourse) => {
    e.preventDefault();
    if (lessonTitle.trim().length < 2 || lessonContent.trim().length < 10) {
      setFeedback({
        tone: 'err',
        text: 'Ingresa un título (mín. 2 caracteres) y contenido de lección (mín. 10 caracteres).',
      });
      return;
    }
    setSavingLesson(true);
    setFeedback(null);
    try {
      const lessonPayload = {
        order: expandedLessons.length + 1,
        moduleTitle: lessonModule || 'Módulo general',
        title: lessonTitle,
        durationMinutes: lessonMinutes,
        content: lessonContent,
        videoUrl: lessonVideoUrl,
        quizQuestion: '',
        quizOptions: [],
        quizCorrectIndex: -1,
      };
      if (isTestMode) {
        addTestLesson(course.id, lessonPayload);
      } else {
        await addLessonToCourse(course.id, lessonPayload, course.lessonCount);
      }
      setLessonTitle('');
      setLessonContent('');
      setLessonVideoUrl('');
      await Promise.all([loadExpandedLessons(course.id), onCoursesChanged()]);
      setFeedback({ tone: 'ok', text: 'Lección agregada al curso.' });
    } catch {
      setFeedback({ tone: 'err', text: 'No se pudo agregar la lección.' });
    } finally {
      setSavingLesson(false);
    }
  };

  const handleDeleteLesson = async (course: CampusCourse, lessonId: string) => {
    setFeedback(null);
    try {
      if (isTestMode) {
        deleteTestLesson(course.id, lessonId);
      } else {
        await deleteLessonFromCourse(course.id, lessonId, course.lessonCount);
      }
      await Promise.all([loadExpandedLessons(course.id), onCoursesChanged()]);
      setFeedback({ tone: 'ok', text: 'Lección eliminada.' });
    } catch {
      setFeedback({ tone: 'err', text: 'No se pudo eliminar la lección.' });
    }
  };

  const handleDeleteEnrollment = async (enrollmentId: string) => {
    setFeedback(null);
    try {
      if (isTestMode) {
        deleteTestEnrollment(enrollmentId);
      } else {
        await deleteEnrollmentAdmin(enrollmentId);
      }
      setEnrollments((prev) => prev.filter((item) => item.id !== enrollmentId));
      setFeedback({ tone: 'ok', text: 'Estudiante retirado del curso.' });
    } catch {
      setFeedback({ tone: 'err', text: 'No se pudo retirar la matrícula.' });
    }
  };

  const approvedStudents = useMemo(
    () => users.filter((u) => u.role === 'student' && u.accountStatus === 'approved'),
    [users]
  );

  const handleAssignStudentToCourse = async (params: {
    studentUid: string;
    courseId: string;
    reference: string;
  }) => {
    if (assigningEnrollment) return;
    const student = approvedStudents.find((u) => u.uid === params.studentUid);
    const course = courses.find((c) => c.id === params.courseId);
    if (!student || !course) {
      setFeedback({
        tone: 'err',
        text: 'Selecciona un estudiante aprobado y un curso para asignar la matrícula.',
      });
      return;
    }

    const alreadyEnrolled = enrollments.some(
      (e) => e.userId === student.uid && e.courseId === course.id
    );
    if (alreadyEnrolled) {
      setFeedback({
        tone: 'err',
        text: `${student.displayName} ya está matriculado en "${course.title}".`,
      });
      return;
    }

    setAssigningEnrollment(true);
    setFeedback(null);
    try {
      const created = isTestMode
        ? assignTestStudentToCourse({
            student,
            course,
            paymentReference: params.reference,
          })
        : await assignStudentToCourse({
            student,
            course,
            paymentReference: params.reference,
          });
      setEnrollments((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setCourseAssignStudentUid('');
      setAssignStudentUid('');
      setFeedback({
        tone: 'ok',
        text: `${student.displayName} fue matriculado en "${course.title}".`,
      });
    } catch {
      setFeedback({
        tone: 'err',
        text: 'No se pudo asignar el curso al estudiante. Verifica los permisos e intenta de nuevo.',
      });
    } finally {
      setAssigningEnrollment(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.cedula.toLowerCase().includes(q) ||
        u.program.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const filteredEnrollments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return enrollments;
    return enrollments.filter(
      (enr) =>
        enr.userName.toLowerCase().includes(q) ||
        enr.userCedula.toLowerCase().includes(q) ||
        enr.courseTitle.toLowerCase().includes(q) ||
        enr.paymentReference.toLowerCase().includes(q)
    );
  }, [enrollments, searchQuery]);

  const publishedCount = courses.filter((c) => c.isPublished).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-blue-950 tracking-tight">
            {isTeacherMode ? 'Panel del Profesor' : 'Panel de Administración del Campus'}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {isTeacherMode
              ? 'Gestiona cursos, lecciones y matricula directamente a los estudiantes en sus programas.'
              : 'Gestiona cursos, lecciones, usuarios registrados y asigna matrículas a estudiantes.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {!isTeacherMode && (
            <>
              <button
                type="button"
                onClick={onNavigateApprovals}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>
                  Solicitudes (
                  {users.filter((u) => u.role === 'student' && u.accountStatus === 'pending').length})
                </span>
              </button>
              <button
                type="button"
                disabled={seedingStudents}
                onClick={() => void onSeedDemoStudents()}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Users className="w-4 h-4 text-sky-600" />
                <span>{seedingStudents ? 'Cargando...' : 'Cargar estudiantes de prueba'}</span>
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void onSeedStarterCourses()}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-blue-950 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-sky-600" />
                <span>{seeding ? 'Cargando...' : 'Cargar cursos base'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-sky-300" />
            <span>Nuevo curso</span>
          </button>
        </div>
      </div>

      {/* Admin KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Cursos totales', value: String(courses.length) },
          { label: 'Cursos publicados', value: String(publishedCount) },
          { label: 'Usuarios registrados', value: loadingAdminData ? '...' : String(users.length) },
          {
            label: 'Matrículas activas',
            value: loadingAdminData ? '...' : String(enrollments.length),
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">{kpi.label}</p>
            <p className="text-2xl font-extrabold text-blue-950 font-mono tabular-nums mt-1">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.tone === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Create / Edit Course Panel */}
      {showCourseForm && (
        <form
          onSubmit={handleSaveCourse}
          className="bg-white rounded-2xl border border-sky-300 p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <h3 className="text-lg font-bold text-blue-950">
              {editingCourse ? `Editar curso: ${editingCourse.title}` : 'Crear nuevo curso'}
            </h3>
            <button
              type="button"
              onClick={() => setShowCourseForm(false)}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Título del curso *
              </label>
              <input
                type="text"
                required
                minLength={BLUEPRINT_LIMITS.courseTitleMin}
                maxLength={BLUEPRINT_LIMITS.courseTitleMax}
                value={courseForm.title}
                onChange={(e) => setCourseForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Ej. Desarrollo Web con React"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Docente o tutor *
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.instructorMax}
                value={courseForm.instructorName}
                onChange={(e) => setCourseForm((f) => ({ ...f, instructorName: e.target.value }))}
                placeholder="Ej. Ing. Carlos Mendoza"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Categoría</label>
              <select
                value={courseForm.category}
                onChange={(e) =>
                  setCourseForm((f) => ({ ...f, category: e.target.value as CourseCategory }))
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {COURSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nivel</label>
              <select
                value={courseForm.level}
                onChange={(e) =>
                  setCourseForm((f) => ({ ...f, level: e.target.value as CourseLevel }))
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {COURSE_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Duración</label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.durationMax}
                value={courseForm.duration}
                onChange={(e) => setCourseForm((f) => ({ ...f, duration: e.target.value }))}
                placeholder="Ej. 24 horas"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Modalidad / Costo
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.priceLabelMax}
                value={courseForm.priceLabel}
                onChange={(e) => setCourseForm((f) => ({ ...f, priceLabel: e.target.value }))}
                placeholder="Ej. Gratuito / Beca ULEP"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Imagen de portada
              </label>
              <select
                value={courseForm.coverImage}
                onChange={(e) => setCourseForm((f) => ({ ...f, coverImage: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {CAMPUS_COVER_OPTIONS.map((opt) => (
                  <option key={opt.path} value={opt.path}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={courseForm.isPublished}
                  onChange={(e) => setCourseForm((f) => ({ ...f, isPublished: e.target.checked }))}
                  className="w-4 h-4 rounded border-slate-300 text-blue-950"
                />
                <span>Publicar inmediatamente en el catálogo estudiantil</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Resumen breve (mín. 10 caracteres) *
            </label>
            <input
              type="text"
              required
              minLength={BLUEPRINT_LIMITS.summaryMin}
              maxLength={BLUEPRINT_LIMITS.summaryMax}
              value={courseForm.summary}
              onChange={(e) => setCourseForm((f) => ({ ...f, summary: e.target.value }))}
              placeholder="Descripción corta que aparecerá en la tarjeta del catálogo."
              className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Descripción completa y objetivos (mín. 10 caracteres) *
            </label>
            <textarea
              rows={3}
              required
              minLength={BLUEPRINT_LIMITS.descriptionMin}
              maxLength={BLUEPRINT_LIMITS.descriptionMax}
              value={courseForm.description}
              onChange={(e) => setCourseForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm resize-y"
            />
          </div>

          {!editingCourse && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <p className="text-xs font-bold text-blue-950">
                Primera lección (opcional — puedes agregar más luego)
              </p>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.lessonTitleMax}
                value={firstLessonTitle}
                onChange={(e) => setFirstLessonTitle(e.target.value)}
                placeholder="Título de la lección 1"
                className="w-full min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <textarea
                rows={3}
                maxLength={BLUEPRINT_LIMITS.lessonContentMax}
                value={firstLessonContent}
                onChange={(e) => setFirstLessonContent(e.target.value)}
                placeholder="Contenido de estudio de la primera lección..."
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm resize-y"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCourseForm(false)}
              className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingCourse}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {savingCourse
                ? 'Guardando...'
                : editingCourse
                ? 'Guardar cambios'
                : 'Crear curso'}
            </button>
          </div>
        </form>
      )}

      {/* Segmented Admin Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'courses', label: `Cursos (${courses.length})` },
            { id: 'users', label: `Estudiantes (${users.length})` },
            { id: 'enrollments', label: `Matrículas (${enrollments.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as AdminTab)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-blue-950 shadow-sm'
                  : 'text-slate-600 hover:text-blue-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab !== 'courses' && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar registros..."
              className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            />
          </div>
        )}
      </div>

      {/* TAB 1: Courses & Lessons Management */}
      {activeTab === 'courses' && (
        <div className="space-y-3">
          {courses.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
              <BookOpen className="w-8 h-8 text-sky-600 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-blue-950">No hay cursos registrados aún</p>
              <p className="text-xs text-slate-600 mt-1">
                Usa "Cargar cursos base" o "Nuevo curso" para poblar el catálogo del Campus Virtual.
              </p>
            </div>
          ) : (
            courses.map((course) => {
              const isExpanded = expandedCourseId === course.id;
              const isStudentsExpanded = expandedStudentsCourseId === course.id;
              const courseEnrollments = enrollments.filter((e) => e.courseId === course.id);
              const enrolledUserIds = new Set(courseEnrollments.map((e) => e.userId));
              const availableStudentsForCourse = approvedStudents.filter(
                (s) => !enrolledUserIds.has(s.uid)
              );

              return (
                <div
                  key={course.id}
                  className="bg-white rounded-xl border border-slate-200 overflow-hidden"
                >
                  <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        {course.category} · {course.level} ·{' '}
                        <span className="font-mono tabular-nums">
                          {course.lessonCount} lecciones
                        </span>{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">
                          {courseEnrollments.length} estudiante
                          {courseEnrollments.length === 1 ? '' : 's'}
                        </span>{' '}
                        ·{' '}
                        <span
                          className={
                            course.isPublished
                              ? 'text-emerald-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {course.isPublished ? 'Publicado' : 'Borrador'}
                        </span>
                      </p>
                      <h4 className="text-base font-bold text-blue-950 mt-0.5">{course.title}</h4>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Docente: {course.instructorName} · {course.duration} · {course.priceLabel}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleCourseStudentsPanel(course.id)}
                        className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                          isStudentsExpanded
                            ? 'border-sky-400 bg-sky-50 text-blue-950'
                            : 'border-sky-300 bg-sky-50/50 hover:bg-sky-50 text-blue-950'
                        }`}
                      >
                        <UserPlus className="w-3.5 h-3.5 text-sky-600" />
                        <span>Estudiantes ({courseEnrollments.length})</span>
                        {isStudentsExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleLessonsPanel(course.id)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-blue-950 cursor-pointer whitespace-nowrap"
                      >
                        <span>Lecciones</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditForm(course)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleTogglePublished(course)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                      >
                        {course.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Ocultar</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Publicar</span>
                          </>
                        )}
                      </button>

                      {confirmDeleteCourseId === course.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteCourse(course.id)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCourseId(null)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCourseId(course.id)}
                          aria-label={`Eliminar ${course.title}`}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-slate-500 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Course Students Assignment Panel */}
                  {isStudentsExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50 p-5 space-y-5">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleAssignStudentToCourse({
                            studentUid: courseAssignStudentUid,
                            courseId: course.id,
                            reference: courseAssignRef,
                          });
                        }}
                        className="bg-white rounded-lg border border-slate-200 p-4 space-y-3"
                      >
                        <div>
                          <p className="text-xs font-bold text-blue-950">
                            Matricular estudiante en este curso
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            El estudiante tendrá acceso inmediato al aula virtual de "{course.title}"
                            desde su panel.
                          </p>
                        </div>

                        {availableStudentsForCourse.length === 0 ? (
                          <p className="text-xs text-slate-600">
                            Todos los estudiantes aprobados ya están matriculados en este curso.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                            <div className="md:col-span-6">
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Estudiante aprobado
                              </label>
                              <select
                                required
                                value={courseAssignStudentUid}
                                onChange={(e) => setCourseAssignStudentUid(e.target.value)}
                                className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                              >
                                <option value="">Selecciona un estudiante...</option>
                                {availableStudentsForCourse.map((st) => (
                                  <option key={st.uid} value={st.uid}>
                                    {st.displayName} · C.C. {st.cedula}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="md:col-span-3">
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Referencia / Cohorte
                              </label>
                              <input
                                type="text"
                                required
                                maxLength={BLUEPRINT_LIMITS.paymentRefMax}
                                value={courseAssignRef}
                                onChange={(e) => setCourseAssignRef(e.target.value)}
                                className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900"
                              />
                            </div>
                            <div className="md:col-span-3">
                              <button
                                type="submit"
                                disabled={assigningEnrollment || !courseAssignStudentUid}
                                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <UserPlus className="w-3.5 h-3.5 text-sky-300" />
                                <span>{assigningEnrollment ? 'Asignando...' : 'Matricular'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </form>

                      <div>
                        <h5 className="text-xs font-bold text-blue-950 mb-2">
                          Estudiantes matriculados ({courseEnrollments.length})
                        </h5>
                        {courseEnrollments.length === 0 ? (
                          <p className="text-xs text-slate-600">
                            Aún no hay estudiantes asignados a este curso.
                          </p>
                        ) : (
                          <ul className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200">
                            {courseEnrollments.map((enr) => (
                              <li
                                key={enr.id}
                                className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-blue-950 truncate">
                                    {enr.userName}
                                  </p>
                                  <p className="text-slate-500 font-mono tabular-nums">
                                    C.C. {enr.userCedula || '—'} · Avance {enr.progressPercent}% ·{' '}
                                    {enr.paymentReference}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteEnrollment(enr.id)}
                                  className="text-red-600 hover:text-red-800 font-semibold cursor-pointer shrink-0"
                                >
                                  Retirar
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Expanded Lesson Editor */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50 p-5 space-y-5">
                      <div>
                        <h5 className="text-xs font-bold text-blue-950 mb-2">
                          Lecciones actuales ({expandedLessons.length})
                        </h5>
                        {loadingLessons ? (
                          <p className="text-xs text-slate-500 flex items-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando lecciones...
                          </p>
                        ) : expandedLessons.length === 0 ? (
                          <p className="text-xs text-slate-600">
                            Este curso no tiene lecciones aún. Agrega la primera abajo.
                          </p>
                        ) : (
                          <ul className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200">
                            {expandedLessons.map((lesson) => (
                              <li
                                key={lesson.id}
                                className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="text-slate-500">{lesson.moduleTitle}</p>
                                  <p className="font-semibold text-blue-950">
                                    {lesson.order}. {lesson.title} ·{' '}
                                    <span className="font-mono tabular-nums text-slate-500">
                                      {lesson.durationMinutes} min
                                    </span>
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteLesson(course, lesson.id)}
                                  className="text-red-600 hover:text-red-800 font-semibold cursor-pointer shrink-0"
                                >
                                  Quitar
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <form
                        onSubmit={(e) => void handleAddLesson(e, course)}
                        className="bg-white rounded-lg border border-slate-200 p-4 space-y-3"
                      >
                        <p className="text-xs font-bold text-blue-950">Agregar nueva lección</p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            required
                            maxLength={BLUEPRINT_LIMITS.moduleTitleMax}
                            value={lessonModule}
                            onChange={(e) => setLessonModule(e.target.value)}
                            placeholder="Módulo"
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                          />
                          <input
                            type="text"
                            required
                            maxLength={BLUEPRINT_LIMITS.lessonTitleMax}
                            value={lessonTitle}
                            onChange={(e) => setLessonTitle(e.target.value)}
                            placeholder="Título de la lección *"
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                          />
                          <input
                            type="number"
                            min={1}
                            max={600}
                            value={lessonMinutes}
                            onChange={(e) => setLessonMinutes(Number(e.target.value) || 30)}
                            placeholder="Minutos"
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono tabular-nums"
                          />
                        </div>
                        <input
                          type="url"
                          maxLength={BLUEPRINT_LIMITS.videoUrlMax}
                          value={lessonVideoUrl}
                          onChange={(e) => setLessonVideoUrl(e.target.value)}
                          placeholder="Enlace HTTPS a video o material (opcional)"
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                        />
                        <textarea
                          rows={3}
                          required
                          maxLength={BLUEPRINT_LIMITS.lessonContentMax}
                          value={lessonContent}
                          onChange={(e) => setLessonContent(e.target.value)}
                          placeholder="Contenido de estudio de la lección (mín. 10 caracteres)..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs resize-y"
                        />
                        <button
                          type="submit"
                          disabled={savingLesson}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-sky-300" />
                          <span>{savingLesson ? 'Agregando...' : 'Agregar lección'}</span>
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: Users Shown to Admin */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {loadingAdminData ? (
            <div className="p-8 text-center text-sm text-slate-500">Cargando usuarios...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              <Users className="w-7 h-7 text-sky-600 mx-auto mb-2" />
              No se encontraron usuarios registrados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Nombre</th>
                    <th className="py-3 px-4">Cédula</th>
                    <th className="py-3 px-4">Teléfono y correo</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Rol</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-blue-950">{u.displayName}</td>
                      <td className="py-3 px-4 text-slate-600 text-xs font-mono tabular-nums">
                        {u.cedula || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-xs">
                        <p className="font-mono tabular-nums">{u.phone || '—'}</p>
                        <p className="text-slate-500">{u.contactEmail || '—'}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            u.accountStatus === 'approved'
                              ? 'text-emerald-700'
                              : u.accountStatus === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }
                        >
                          {u.accountStatus === 'approved'
                            ? 'Aprobado'
                            : u.accountStatus === 'rejected'
                            ? 'Rechazado'
                            : 'Pendiente'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-semibold">
                        <span
                          className={
                            u.role === 'admin' || u.role === 'teacher'
                              ? 'text-sky-700'
                              : 'text-slate-700'
                          }
                        >
                          {u.role === 'admin'
                            ? 'Administrador'
                            : u.role === 'teacher'
                            ? 'Profesor'
                            : 'Estudiante'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Enrollments Assignment & Monitoring */}
      {activeTab === 'enrollments' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAssignStudentToCourse({
                studentUid: assignStudentUid,
                courseId: assignCourseId,
                reference: assignRef,
              });
            }}
            className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-bold text-blue-950">
                Matricular estudiante en un curso
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Asigna directamente el acceso a un curso. Los estudiantes no pueden inscribirse por
                su cuenta desde el panel estudiantil.
              </p>
            </div>

            {approvedStudents.length === 0 || courses.length === 0 ? (
              <p className="text-xs text-slate-500">
                Se requiere al menos un estudiante aprobado y un curso creado para asignar
                matrículas.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Estudiante aprobado
                  </label>
                  <select
                    required
                    value={assignStudentUid}
                    onChange={(e) => setAssignStudentUid(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                  >
                    <option value="">Selecciona un estudiante...</option>
                    {approvedStudents.map((st) => (
                      <option key={st.uid} value={st.uid}>
                        {st.displayName} · C.C. {st.cedula}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Curso a asignar
                  </label>
                  <select
                    required
                    value={assignCourseId}
                    onChange={(e) => setAssignCourseId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                  >
                    <option value="">Selecciona un curso...</option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.title} {!course.isPublished ? '(Borrador)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referencia
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.paymentRefMax}
                    value={assignRef}
                    onChange={(e) => setAssignRef(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900"
                  />
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={assigningEnrollment || !assignStudentUid || !assignCourseId}
                    className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-sky-300" />
                    <span>{assigningEnrollment ? 'Asignando...' : 'Matricular'}</span>
                  </button>
                </div>
              </div>
            )}
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {loadingAdminData ? (
              <div className="p-8 text-center text-sm text-slate-500">Cargando matrículas...</div>
            ) : filteredEnrollments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Aún no hay estudiantes matriculados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Estudiante</th>
                      <th className="py-3 px-4">Curso</th>
                      <th className="py-3 px-4">Referencia</th>
                      <th className="py-3 px-4 text-right">Avance</th>
                      <th className="py-3 px-4">Estado</th>
                      <th className="py-3 px-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEnrollments.map((enr) => (
                      <tr key={enr.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-blue-950 text-xs sm:text-sm">
                            {enr.userName}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            C.C. {enr.userCedula || '—'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs sm:text-sm text-slate-700">
                          {enr.courseTitle}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                          {enr.paymentReference}
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-mono tabular-nums font-bold text-blue-950">
                          {enr.progressPercent}%
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold">
                          <span
                            className={
                              enr.status === 'completed' ? 'text-emerald-700' : 'text-sky-700'
                            }
                          >
                            {enr.status === 'completed' ? 'Finalizado' : 'En curso'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDeleteEnrollment(enr.id)}
                            className="text-xs font-semibold text-red-600 hover:text-red-800 cursor-pointer"
                          >
                            Retirar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
