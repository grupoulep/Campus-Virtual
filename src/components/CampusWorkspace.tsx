import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookPlus,
  Database,
  FileText,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useCampusAuth } from '../campus/CampusAuthContext';
import {
  listCampusUsers,
  listCourses,
  listUserEnrollments,
  seedDemoStudents,
  seedStarterCourses,
} from '../campus/firestoreCampus';
import {
  listTestCourses,
  listTestUserEnrollments,
  listTestUsers,
} from '../campus/testMode';
import type {
  CampusCourse,
  CampusEnrollment,
  CampusSection,
  CampusUserProfile,
  TeacherSectionId,
} from '../campus/types';
import { withBase } from '../security/paths';
import { getMediaData } from '../security/vault';
import CampusAdminApprovalsView from './CampusAdminApprovalsView';
import {
  CampusCatalogView,
  CampusDashboardView,
} from './CampusCatalogViews';
import CampusProfileView from './CampusProfileView';
import CoursePhasesWorkspace from './CoursePhasesWorkspace';
import TeacherPanelContainer from './TeacherPanelContainer';

const TEACHER_SECTIONS: TeacherSectionId[] = [
  'teacher-dashboard',
  'teacher-assignments',
  'teacher-students',
  'teacher-templates',
  'teacher-active-courses',
  'teacher-audit',
  'teacher-sql-status',
];

function isTeacherSection(section: CampusSection): section is TeacherSectionId {
  return (TEACHER_SECTIONS as string[]).includes(section);
}

export default function CampusWorkspace() {
  const {
    firebaseUser,
    profile,
    isAdmin,
    isTeacher,
    isTestMode,
    testModeRole,
    enterTestMode,
    logout,
    refreshProfile,
  } = useCampusAuth();
  const media = getMediaData();
  const isStaff = isAdmin || isTeacher;

  const [section, setSection] = useState<CampusSection>(() =>
    isStaff ? 'teacher-dashboard' : 'dashboard'
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [courses, setCourses] = useState<CampusCourse[]>([]);
  const [enrollments, setEnrollments] = useState<CampusEnrollment[]>([]);
  const [adminUsers, setAdminUsers] = useState<CampusUserProfile[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadingAdminUsers, setLoadingAdminUsers] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedingStudents, setSeedingStudents] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ulep_campus_sidebar_open') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleDesktopSidebar = () => {
    setDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('ulep_campus_sidebar_open', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const loadAdminUsers = useCallback(async () => {
    if (isTestMode) {
      setAdminUsers(listTestUsers());
      return;
    }
    if (!isStaff) return;
    setLoadingAdminUsers(true);
    try {
      const loaded = await listCampusUsers();
      setAdminUsers(loaded);
    } finally {
      setLoadingAdminUsers(false);
    }
  }, [isStaff, isTestMode]);

  const loadCampusData = useCallback(async () => {
    if (isTestMode && profile) {
      setLoadingData(true);
      try {
        setCourses(listTestCourses(isStaff));
        setEnrollments(listTestUserEnrollments(profile.uid));
        if (isStaff) {
          setAdminUsers(listTestUsers());
        }
      } finally {
        setLoadingData(false);
      }
      return;
    }

    if (!firebaseUser) return;
    setLoadingData(true);
    try {
      const [loadedCourses, loadedEnrollments] = await Promise.all([
        listCourses(isStaff),
        listUserEnrollments(firebaseUser.uid),
      ]);
      setCourses(loadedCourses);
      setEnrollments(loadedEnrollments);
      if (isStaff) {
        const loadedUsers = await listCampusUsers();
        setAdminUsers(loadedUsers);
      }
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser, isStaff, isTestMode, profile]);

  useEffect(() => {
    void loadCampusData();
  }, [loadCampusData]);

  useEffect(() => {
    if (isTestMode) {
      setSection(testModeRole === 'teacher' ? 'teacher-dashboard' : 'dashboard');
      setSelectedCourseId(null);
    }
  }, [isTestMode, testModeRole]);

  const handleSeedStarterCourses = async () => {
    if (!firebaseUser || !isAdmin || seeding) return;
    setSeeding(true);
    try {
      await seedStarterCourses(firebaseUser.uid);
      await loadCampusData();
    } finally {
      setSeeding(false);
    }
  };

  const handleSeedDemoStudents = async () => {
    if (!isAdmin || seedingStudents) return;
    setSeedingStudents(true);
    try {
      await seedDemoStudents();
      await loadAdminUsers();
    } finally {
      setSeedingStudents(false);
    }
  };

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId]
  );

  const selectedEnrollment = useMemo(
    () => enrollments.find((e) => e.courseId === selectedCourseId) ?? null,
    [enrollments, selectedCourseId]
  );

  const pendingApprovalsCount = useMemo(
    () => adminUsers.filter((u) => u.role === 'student' && u.accountStatus === 'pending').length,
    [adminUsers]
  );

  const activeCoursesCount = useMemo(
    () => courses.filter((c) => c.isPublished).length,
    [courses]
  );

  const templatesCount = useMemo(
    () => courses.filter((c) => !c.isPublished).length,
    [courses]
  );

  const studentsCount = useMemo(
    () => adminUsers.filter((u) => u.role === 'student').length,
    [adminUsers]
  );

  const closeSidebar = () => {
    setMobileNavOpen(false);
    setDesktopSidebarOpen(false);
    try {
      window.localStorage.setItem('ulep_campus_sidebar_open', 'false');
    } catch {
      // Ignore storage errors
    }
  };

  const openCourse = (course: CampusCourse) => {
    const isEnrolled = enrollments.some((e) => e.courseId === course.id);
    if (!isEnrolled) {
      return;
    }
    setSelectedCourseId(course.id);
    setSection('course-detail');
    closeSidebar();
  };

  const navigateTo = (next: CampusSection) => {
    setSection(next);
    if (next !== 'course-detail') {
      setSelectedCourseId(null);
    }
    closeSidebar();
  };

  if ((!firebaseUser && !isTestMode) || !profile) {
    return null;
  }

  const navItems: {
    id: CampusSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    highlightCount?: boolean;
  }[] = isStaff
    ? [
        { id: 'teacher-dashboard', label: 'Panel docente', icon: LayoutDashboard },
        { id: 'teacher-assignments', label: 'Asignación de curso', icon: BookPlus },
        { id: 'teacher-students', label: 'Estudiantes', icon: Users, count: studentsCount },
        { id: 'teacher-templates', label: 'Plantillas', icon: FileText, count: templatesCount },
        {
          id: 'teacher-active-courses',
          label: 'Cursos activos',
          icon: Layers,
          count: activeCoursesCount,
        },
        { id: 'teacher-audit', label: 'Auditoría', icon: ShieldCheck },
        { id: 'teacher-sql-status', label: 'Estado SQL', icon: Database },
        ...(isAdmin
          ? [
              {
                id: 'admin-approvals' as CampusSection,
                label: 'Solicitudes de registro',
                icon: UserCheck,
                count: pendingApprovalsCount,
                highlightCount: pendingApprovalsCount > 0,
              },
            ]
          : []),
      ]
    : [
        { id: 'dashboard', label: 'Panel principal', icon: LayoutDashboard },
        { id: 'catalog', label: 'Curso', icon: BookOpen, count: enrollments.length },
        { id: 'profile', label: 'Mi perfil', icon: User },
      ];

  const sectionTitleMap: Record<CampusSection, string> = {
    dashboard: 'Panel principal',
    catalog: 'Curso',
    'my-courses': 'Curso',
    'course-detail': selectedCourse?.title ?? 'Aula virtual',
    profile: 'Mi perfil',
    'admin-approvals': 'Solicitudes de registro',
    admin: 'Panel docente',
    'teacher-dashboard': 'Panel docente',
    'teacher-assignments': 'Asignación de curso',
    'teacher-students': 'Estudiantes',
    'teacher-templates': 'Plantillas',
    'teacher-active-courses': 'Cursos activos',
    'teacher-audit': 'Auditoría',
    'teacher-sql-status': 'Estado SQL y plataforma',
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-blue-950 text-blue-100">
      <div className="px-5 py-5 border-b border-blue-900 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigateTo(isStaff ? 'teacher-dashboard' : 'dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <img
            src={withBase(media.logoFooter)}
            alt="Fundación ULEP"
            className="h-9 object-contain"
          />
          <span className="text-xs font-semibold text-sky-300 whitespace-nowrap">
            Campus Virtual
          </span>
        </button>
        <button
          type="button"
          onClick={toggleDesktopSidebar}
          aria-label="Ocultar panel lateral"
          title="Ocultar panel lateral"
          className="hidden lg:flex min-w-[34px] min-h-[34px] items-center justify-center rounded-lg text-blue-200 hover:bg-blue-900 hover:text-white transition-colors cursor-pointer"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Cerrar menú lateral"
          className="lg:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-blue-200 hover:bg-blue-900 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Navegación del Campus Virtual" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map(({ id, label, icon: Icon, count, highlightCount }) => {
          const isActive =
            section === id ||
            (section === 'course-detail' && id === 'catalog') ||
            (section === 'admin' && id === 'teacher-dashboard');
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigateTo(id)}
              className={`w-full min-h-[42px] px-3.5 py-2 rounded-lg text-sm font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-sky-500/20 text-white border border-sky-400/40'
                  : 'text-blue-200 hover:bg-blue-900/70 hover:text-white border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-sky-300' : 'text-blue-300'}`}
                />
                <span className="truncate">{label}</span>
              </span>
              {typeof count === 'number' && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    highlightCount ? 'text-amber-300 font-bold' : 'text-sky-300'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sign Out */}
      <div className="p-4 border-t border-blue-900">
        <button
          type="button"
          onClick={() => {
            closeSidebar();
            void logout();
          }}
          className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-blue-900/80 hover:bg-blue-800 text-xs font-semibold text-blue-100 flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-sky-300" />
          <span>{isTestMode ? 'Salir de modo prueba' : 'Cerrar sesión'}</span>
        </button>
      </div>
    </div>
  );

  const activeTeacherSection: TeacherSectionId = isTeacherSection(section)
    ? section
    : 'teacher-dashboard';

  return (
    <div className="min-h-screen bg-white flex">
      {/* Desktop Collapsible Sidebar */}
      {desktopSidebarOpen && (
        <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
          {SidebarContent}
        </aside>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-blue-950/60"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Bar */}
        <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-30 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Abrir menú del campus"
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-blue-950 hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              aria-label={desktopSidebarOpen ? 'Ocultar panel lateral' : 'Mostrar panel lateral'}
              title={desktopSidebarOpen ? 'Ocultar panel lateral' : 'Mostrar panel lateral'}
              className="hidden lg:inline-flex min-h-[36px] px-2.5 py-1.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-blue-950 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              {desktopSidebarOpen ? (
                <>
                  <PanelLeftClose className="w-4 h-4 text-sky-700" />
                  <span className="hidden xl:inline">Ocultar menú</span>
                </>
              ) : (
                <>
                  <PanelLeftOpen className="w-4 h-4 text-sky-700" />
                  <span>Mostrar menú</span>
                </>
              )}
            </button>
            {section !== 'catalog' &&
              section !== 'my-courses' &&
              section !== 'course-detail' &&
              section !== 'teacher-active-courses' && (
                <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
                  <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                    Campus Virtual
                  </span>
                  <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                    /
                  </span>
                  <span className="font-bold text-blue-950 truncate">
                    {sectionTitleMap[section]}
                  </span>
                </div>
              )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isTestMode && (
              <button
                type="button"
                onClick={() =>
                  enterTestMode(testModeRole === 'teacher' ? 'student' : 'teacher')
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-blue-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {testModeRole === 'teacher'
                  ? 'Probar como Estudiante'
                  : 'Probar como Profesor'}
              </button>
            )}
            {isAdmin && section !== 'admin-approvals' && pendingApprovalsCount > 0 && (
              <button
                type="button"
                onClick={() => navigateTo('admin-approvals')}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Solicitudes ({pendingApprovalsCount})
              </button>
            )}
            {section !== 'catalog' &&
              section !== 'my-courses' &&
              section !== 'course-detail' &&
              section !== 'teacher-active-courses' &&
              (isStaff ? (
                <button
                  type="button"
                  onClick={() =>
                    navigateTo(section === 'teacher-audit' ? 'teacher-dashboard' : 'teacher-audit')
                  }
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {section === 'teacher-audit' ? 'Panel docente' : 'Ver auditoría'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo('catalog')}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Curso
                </button>
              ))}
          </div>
        </header>

        {/* Active Campus View */}
        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 transition-all ${
            desktopSidebarOpen ? 'max-w-6xl' : 'max-w-7xl'
          }`}
        >
          {loadingData ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
              <span>Cargando tu espacio en el Campus Virtual...</span>
            </div>
          ) : (
            <>
              {!isStaff && section === 'dashboard' && (
                <CampusDashboardView
                  profile={profile}
                  courses={courses}
                  enrollments={enrollments}
                  isTestMode={isTestMode}
                />
              )}

              {!isStaff && (section === 'catalog' || section === 'my-courses') && (
                <CampusCatalogView
                  courses={courses}
                  enrollments={enrollments}
                  isStaff={false}
                  onOpenCourse={openCourse}
                  onNavigateManage={() => navigateTo('teacher-dashboard')}
                />
              )}

              {!isStaff && section === 'course-detail' && selectedCourse && (
                <CoursePhasesWorkspace
                  course={selectedCourse}
                  profile={profile}
                  enrollment={selectedEnrollment}
                  canEdit={false}
                  isTestMode={isTestMode}
                  onBack={() => navigateTo('catalog')}
                  onEnrollmentUpdated={(updated) => {
                    setEnrollments((prev) =>
                      prev.map((item) => (item.id === updated.id ? updated : item))
                    );
                  }}
                />
              )}

              {section === 'profile' && (
                <CampusProfileView
                  profile={profile}
                  testModeRole={testModeRole}
                  onProfileUpdated={refreshProfile}
                />
              )}

              {section === 'admin-approvals' && isAdmin && (
                <CampusAdminApprovalsView
                  users={adminUsers}
                  loading={loadingAdminUsers}
                  seedingStudents={seedingStudents}
                  onSeedDemoStudents={handleSeedDemoStudents}
                  onUsersChanged={loadAdminUsers}
                />
              )}

              {isStaff && (isTeacherSection(section) || section === 'admin' || section === 'dashboard' || section === 'catalog') && (
                <TeacherPanelContainer
                  activeSection={activeTeacherSection}
                  actorProfile={profile}
                  ownerUid={firebaseUser?.uid ?? profile.uid}
                  courses={courses}
                  users={adminUsers}
                  isAdmin={isAdmin}
                  isTestMode={isTestMode}
                  seeding={seeding}
                  seedingStudents={seedingStudents}
                  onSeedStarterCourses={handleSeedStarterCourses}
                  onSeedDemoStudents={handleSeedDemoStudents}
                  onDataChanged={loadCampusData}
                  onNavigateSection={(next) => navigateTo(next)}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
