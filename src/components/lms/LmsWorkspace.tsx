import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Menu,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Users,
  X,
  ArrowLeft,
} from 'lucide-react';
import { useLms } from '../../lms/LmsContext';
import type { LmsRole } from '../../lms/types';
import { withBase } from '../../security/paths';
import { LmsAdminApprovalsGrid } from './LmsAdminApprovalsGrid';
import { LmsAdminCoursesGrid } from './LmsAdminCoursesGrid';
import { LmsAuthPortal } from './LmsAuthPortal';
import { LmsCourseTree } from './LmsCourseTree';
import { LmsForumPanel } from './LmsForumPanel';
import { LmsStudentDashboard } from './LmsStudentDashboard';
import { LmsStudentGradesTable } from './LmsStudentGradesTable';
import { LmsTeacherGradebook } from './LmsTeacherGradebook';

type MainView =
  | { kind: 'student_dashboard' }
  | { kind: 'teacher_gradebook'; courseId: string; activityId?: string | null }
  | { kind: 'admin_courses' }
  | { kind: 'admin_approvals' }
  | {
      kind: 'course';
      courseId: string;
      tab: 'content' | 'forum' | 'grades';
      focusBlockId?: string | null;
      gradeActivityId?: string | null;
    }
  | { kind: 'auth' };

const ROLE_OPTIONS: Array<{ id: LmsRole; label: string }> = [
  { id: 'admin', label: 'Administrador' },
  { id: 'teacher', label: 'Profesor' },
  { id: 'student', label: 'Estudiante' },
];

export const LmsWorkspace: React.FC = () => {
  const {
    db,
    activeRole,
    activeStudentId,
    currentUser,
    setActiveRole,
    setActiveStudentId,
    resetDemoData,
  } = useLms();

  const [view, setView] = useState<MainView>(() => {
    if (activeRole === 'admin') return { kind: 'admin_courses' };
    if (activeRole === 'teacher') {
      return { kind: 'teacher_gradebook', courseId: db.courses[0]?.id ?? '' };
    }
    return { kind: 'student_dashboard' };
  });

  const [masterMode, setMasterMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  // Smoothly align view when switching roles via Top Bar Role Switcher
  useEffect(() => {
    setView((prev) => {
      if (prev.kind === 'auth') return prev;
      if (prev.kind === 'course') {
        // Stay inside the same course when switching roles so testers can inspect the exact same tree!
        if (activeRole === 'student') {
          setMasterMode(false);
        } else if (activeRole === 'admin') {
          setMasterMode(true);
        }
        return prev;
      }
      if (activeRole === 'admin') return { kind: 'admin_courses' };
      if (activeRole === 'teacher') {
        return { kind: 'teacher_gradebook', courseId: db.courses[0]?.id ?? '' };
      }
      return { kind: 'student_dashboard' };
    });
  }, [activeRole, db.courses]);

  const pendingApprovalsCount = useMemo(
    () => db.users.filter((u) => u.role === 'student' && u.account_status === 'pending').length,
    [db.users]
  );

  const approvedStudents = useMemo(
    () => db.users.filter((u) => u.role === 'student' && u.account_status === 'approved'),
    [db.users]
  );

  const visibleCourses = useMemo(() => {
    if (activeRole === 'admin') return db.courses;
    if (activeRole === 'teacher') {
      return db.courses.filter((c) => c.teacher_id === currentUser.id || c.is_active);
    }
    const enrolledIds = new Set(
      db.enrollments.filter((e) => e.student_id === currentUser.id).map((e) => e.course_id)
    );
    return db.courses.filter((c) => c.is_active && enrolledIds.has(c.id));
  }, [db.courses, db.enrollments, activeRole, currentUser.id]);

  const activeCourse = useMemo(() => {
    if (view.kind !== 'course') return null;
    return db.courses.find((c) => c.id === view.courseId) ?? null;
  }, [view, db.courses]);

  const openCourse = (
    courseId: string,
    opts?: {
      tab?: 'content' | 'forum' | 'grades';
      focusBlockId?: string | null;
      gradeActivityId?: string | null;
      enableMaster?: boolean;
    }
  ) => {
    if (typeof opts?.enableMaster === 'boolean') {
      setMasterMode(opts.enableMaster);
    } else if (activeRole === 'student') {
      setMasterMode(false);
    }
    setView({
      kind: 'course',
      courseId,
      tab: opts?.tab ?? 'content',
      focusBlockId: opts?.focusBlockId ?? null,
      gradeActivityId: opts?.gradeActivityId ?? null,
    });
    setMobileMenuOpen(false);
  };

  const navigateHomeForRole = () => {
    if (activeRole === 'admin') setView({ kind: 'admin_courses' });
    else if (activeRole === 'teacher') {
      setView({ kind: 'teacher_gradebook', courseId: db.courses[0]?.id ?? '' });
    } else {
      setView({ kind: 'student_dashboard' });
    }
    setMobileMenuOpen(false);
  };

  const roleTitle =
    activeRole === 'admin'
      ? 'Administrador'
      : activeRole === 'teacher'
        ? 'Profesor'
        : 'Estudiante';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Active User Summary */}
      <div className="px-4 py-4 border-b border-slate-200">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Sesión activa · {roleTitle}
        </div>
        <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
          {currentUser.full_name}
        </div>
        <div className="text-xs font-mono text-slate-500 mt-0.5">C.C. {currentUser.cedula}</div>
      </div>

      {/* Role-Specific Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div className="space-y-1">
          {activeRole === 'student' && (
            <button
              type="button"
              onClick={() => {
                setView({ kind: 'student_dashboard' });
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors ${
                view.kind === 'student_dashboard'
                  ? 'bg-[#002D56] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              Resumen de Notas
            </button>
          )}

          {activeRole === 'teacher' && (
            <button
              type="button"
              onClick={() => {
                setView({
                  kind: 'teacher_gradebook',
                  courseId: visibleCourses[0]?.id ?? db.courses[0]?.id ?? '',
                });
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors ${
                view.kind === 'teacher_gradebook'
                  ? 'bg-[#002D56] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ClipboardCheck className="h-4 w-4 shrink-0" />
              Centro de Calificaciones
            </button>
          )}

          {activeRole === 'admin' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setView({ kind: 'admin_courses' });
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors ${
                  view.kind === 'admin_courses'
                    ? 'bg-[#002D56] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                Gestión de Cursos
              </button>
              <button
                type="button"
                onClick={() => {
                  setView({ kind: 'admin_approvals' });
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium transition-colors ${
                  view.kind === 'admin_approvals'
                    ? 'bg-[#002D56] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <UserCheck className="h-4 w-4 shrink-0" />
                  Solicitudes de Registro
                </span>
                {pendingApprovalsCount > 0 && (
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      view.kind === 'admin_approvals' ? 'text-sky-200' : 'text-amber-700'
                    }`}
                  >
                    {pendingApprovalsCount}
                  </span>
                )}
              </button>
            </>
          )}
        </div>

        {/* Courses Quick List */}
        <div className="space-y-1.5">
          <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {activeRole === 'admin'
              ? 'Cursos (Modo Maestro)'
              : activeRole === 'teacher'
                ? 'Cursos asignados'
                : 'Mis cursos inscritos'}
          </div>
          {visibleCourses.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-400">Sin cursos disponibles</div>
          ) : (
            visibleCourses.map((course) => {
              const isSelected = view.kind === 'course' && view.courseId === course.id;
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() =>
                    openCourse(course.id, {
                      tab: 'content',
                      enableMaster: activeRole === 'admin',
                    })
                  }
                  className={`w-full text-left px-3 py-2 transition-colors ${
                    isSelected
                      ? 'bg-slate-100 text-[#002D56] font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-mono text-[11px] text-slate-500">{course.code}</div>
                  <div className="text-xs leading-snug line-clamp-2 mt-0.5">{course.title}</div>
                </button>
              );
            })
          )}
        </div>
      </nav>

      {/* Student Switcher (when in Student testing mode) + Reset Demo */}
      <div className="border-t border-slate-200 p-3 space-y-2.5 bg-slate-50/70">
        {activeRole === 'student' && approvedStudents.length > 1 && (
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Probar como estudiante:
            </label>
            <select
              value={activeStudentId}
              onChange={(e) => setActiveStudentId(e.target.value)}
              className="w-full border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#002D56] focus:outline-none"
            >
              {approvedStudents.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.first_name} {st.first_last_name} ({st.cedula})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-xs">
          {confirmReset ? (
            <div className="flex items-center justify-between w-full gap-2">
              <span className="text-slate-600">¿Restaurar datos?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetDemoData();
                    setConfirmReset(false);
                  }}
                  className="font-semibold text-rose-700 hover:underline"
                >
                  Sí
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-slate-500 hover:underline"
                >
                  No
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar datos demo
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Corporate Bar with Live Role Switcher */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white">
        <div className="h-full max-w-[1600px] mx-auto px-3 sm:px-5 flex items-center justify-between gap-3">
          {/* Left: Brand & Mobile Toggle */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900"
              aria-label="Abrir navegación"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={navigateHomeForRole}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              {!logoFailed ? (
                <img
                  src={withBase('/assets/media/logo-principal.png')}
                  alt="Fundación ULEP"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-8 w-auto object-contain shrink-0"
                />
              ) : (
                <GraduationCap className="h-6 w-6 text-[#002D56] shrink-0" />
              )}
              <div className="hidden sm:block leading-tight min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">
                  Campus Virtual ULEP
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  Plataforma LMS Modular
                </div>
              </div>
            </button>
          </div>

          {/* Right: Live Role Switcher + Standalone Auth Button */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="hidden md:inline text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Vista:
              </span>
              <div
                role="tablist"
                aria-label="Selector de rol de prueba"
                className="inline-flex border border-slate-200 bg-slate-100 p-0.5 text-xs"
              >
                {ROLE_OPTIONS.map((opt) => {
                  const isActive = activeRole === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setActiveRole(opt.id);
                        if (view.kind === 'auth') {
                          if (opt.id === 'admin') setView({ kind: 'admin_courses' });
                          else if (opt.id === 'teacher') {
                            setView({
                              kind: 'teacher_gradebook',
                              courseId: db.courses[0]?.id ?? '',
                            });
                          } else {
                            setView({ kind: 'student_dashboard' });
                          }
                        }
                      }}
                      className={`px-2.5 sm:px-3 py-1 font-medium whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-[#002D56] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setView(view.kind === 'auth' ? { kind: 'student_dashboard' } : { kind: 'auth' })
              }
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                view.kind === 'auth'
                  ? 'border-[#002D56] bg-sky-50 text-[#002D56]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Acceso / Registro</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Body Shell */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto relative">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white">
          <div className="sticky top-14 h-[calc(100vh-3.5rem)]">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-40 flex">
            <div
              className="fixed inset-0 bg-slate-900/30"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-50 w-72 max-w-[85vw] bg-white border-r border-slate-200 h-full">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Primary Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {/* 1. AUTH / REGISTRATION VIEW */}
          {view.kind === 'auth' && <LmsAuthPortal onSuccessExit={navigateHomeForRole} />}

          {/* 2. STUDENT DASHBOARD */}
          {view.kind === 'student_dashboard' && (
            <LmsStudentDashboard
              onOpenCourse={(courseId, focusBlockId) =>
                openCourse(courseId, { tab: 'content', focusBlockId })
              }
            />
          )}

          {/* 3. TEACHER GLOBAL GRADEBOOK */}
          {view.kind === 'teacher_gradebook' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Panel del Profesor · Evaluación y Seguimiento
                  </p>
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
                    Centro de Calificaciones en Línea
                  </h1>
                </div>
                {view.courseId && (
                  <button
                    type="button"
                    onClick={() =>
                      openCourse(view.courseId, { tab: 'content', enableMaster: true })
                    }
                    className="border border-[#002D56] bg-white px-3.5 py-1.5 text-xs font-medium text-[#002D56] hover:bg-[#002D56] hover:text-white transition-colors whitespace-nowrap"
                  >
                    Editar contenido del curso →
                  </button>
                )}
              </div>

              <LmsTeacherGradebook
                courseId={view.courseId || db.courses[0]?.id || ''}
                initialActivityId={view.activityId}
                showCourseSelector
                onSelectCourse={(nextId) =>
                  setView({ kind: 'teacher_gradebook', courseId: nextId })
                }
              />
            </div>
          )}

          {/* 4. ADMIN COURSES TABLE */}
          {view.kind === 'admin_courses' && (
            <LmsAdminCoursesGrid
              onOpenCourseMaster={(courseId) =>
                openCourse(courseId, { tab: 'content', enableMaster: true })
              }
            />
          )}

          {/* 5. ADMIN REGISTRATION APPROVALS */}
          {view.kind === 'admin_approvals' && <LmsAdminApprovalsGrid />}

          {/* 6. INTERNAL COURSE VIEW (CONTENT TREE / FORUMS / GRADES) */}
          {view.kind === 'course' && activeCourse && (
            <div className="space-y-5">
              {/* Breadcrumb & Course Header */}
              <div className="border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={navigateHomeForRole}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#002D56]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      {activeRole === 'admin'
                        ? 'Volver a Gestión de Cursos'
                        : activeRole === 'teacher'
                          ? 'Volver al Centro de Calificaciones'
                          : 'Volver al Resumen de Notas'}
                    </button>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono text-xs font-semibold text-[#002D56]">
                        {activeCourse.code}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-xs text-slate-500">
                        Docente:{' '}
                        {db.users.find((u) => u.id === activeCourse.teacher_id)?.full_name ??
                          'Asignado'}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-xs text-slate-500">
                        Escala 0.0 – {activeCourse.grading_scale_max.toFixed(1)}
                      </span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
                      {activeCourse.title}
                    </h1>
                    {activeCourse.description && (
                      <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                        {activeCourse.description}
                      </p>
                    )}
                  </div>

                  {activeCourse.cover_image && (
                    <img
                      src={withBase(activeCourse.cover_image)}
                      alt={activeCourse.title}
                      referrerPolicy="no-referrer"
                      className="hidden md:block h-20 w-36 object-cover border border-slate-200 shrink-0"
                    />
                  )}
                </div>

                {/* Course Internal Flat Tabs */}
                <div className="flex items-center gap-6 border-t border-slate-200 pt-3 -mb-1 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setView({ ...view, tab: 'content', focusBlockId: null })}
                    className={`inline-flex items-center gap-1.5 pb-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      view.tab === 'content'
                        ? 'border-[#002D56] text-[#002D56]'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Contenido del curso
                  </button>

                  <button
                    type="button"
                    onClick={() => setView({ ...view, tab: 'forum' })}
                    className={`inline-flex items-center gap-1.5 pb-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      view.tab === 'forum'
                        ? 'border-[#002D56] text-[#002D56]'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Foro ({db.forum_posts.filter((p) => p.course_id === activeCourse.id).length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setView({ ...view, tab: 'grades' })}
                    className={`inline-flex items-center gap-1.5 pb-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      view.tab === 'grades'
                        ? 'border-[#002D56] text-[#002D56]'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {activeRole === 'student' ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Mis Notas
                      </>
                    ) : (
                      <>
                        <Users className="h-3.5 w-3.5" />
                        Calificaciones
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* TAB 1: RECURSIVE COURSE CONTENT & MODO MAESTRO */}
              {view.tab === 'content' && (
                <LmsCourseTree
                  course={activeCourse}
                  canEdit={activeRole === 'admin' || activeRole === 'teacher'}
                  masterMode={masterMode}
                  onToggleMasterMode={setMasterMode}
                  focusBlockId={view.focusBlockId}
                  onJumpToGradeActivity={(activityId) =>
                    setView({
                      ...view,
                      tab: 'grades',
                      gradeActivityId: activityId,
                    })
                  }
                />
              )}

              {/* TAB 2: COURSE FORUMS */}
              {view.tab === 'forum' && (
                <div className="border border-slate-200 bg-white p-5">
                  <LmsForumPanel
                    courseId={activeCourse.id}
                    blockId={null}
                    title={`Foro de discusión — ${activeCourse.code}`}
                    prompt="Espacio centralizado de debate técnico y consultas académicas del curso. Las respuestas del docente se destacan automáticamente."
                    showAllCourseThreads
                  />
                </div>
              )}

              {/* TAB 3: GRADES (STUDENT TABLE OR TEACHER INLINE GRADEBOOK) */}
              {view.tab === 'grades' &&
                (activeRole === 'student' ? (
                  <LmsStudentGradesTable
                    course={activeCourse}
                    onJumpToActivity={(activityId) =>
                      setView({
                        ...view,
                        tab: 'content',
                        focusBlockId: activityId,
                      })
                    }
                  />
                ) : (
                  <LmsTeacherGradebook
                    courseId={activeCourse.id}
                    initialActivityId={view.gradeActivityId}
                  />
                ))}
            </div>
          )}
        </main>
      </div>

      {/* Minimal Institutional Footer */}
      <footer className="border-t border-slate-200 bg-white py-3.5 px-5">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <span className="font-semibold text-slate-800">Fundación ULEP</span>
            <span className="text-slate-300">·</span>
            <span>Campus Virtual LMS</span>
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            Arquitectura desacoplada · Persistencia localStorage · Modelo relacional SQL
          </div>
        </div>
      </footer>
    </div>
  );
};
