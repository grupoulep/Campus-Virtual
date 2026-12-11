import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Search,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  getCourseCode,
  type CampusCourse,
  type CampusEnrollment,
  type CampusUserProfile,
  type TeacherSectionId,
} from '../../campus/types';
import ExpandableBox from '../ExpandableBox';

interface TeacherDashboardSectionProps {
  courses: CampusCourse[];
  users: CampusUserProfile[];
  enrollments: CampusEnrollment[];
  isAdmin: boolean;
  seeding: boolean;
  seedingStudents: boolean;
  onSeedStarterCourses: () => Promise<void>;
  onSeedDemoStudents: () => Promise<void>;
  onNavigateSection: (section: TeacherSectionId) => void;
}

function formatDateLabel(dateStr?: string): string {
  if (!dateStr) return 'Sin definir';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function TeacherDashboardSection({
  courses,
  users,
  enrollments,
  isAdmin,
  seeding,
  seedingStudents,
  onSeedStarterCourses,
  onSeedDemoStudents,
  onNavigateSection,
}: TeacherDashboardSectionProps) {
  const [studentFilter, setStudentFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [courseSearch, setCourseSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');

  const activeCourses = useMemo(
    () => courses.filter((c) => c.isPublished),
    [courses]
  );

  const filteredActiveCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return activeCourses;
    return activeCourses.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        getCourseCode(c).toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.instructorName.toLowerCase().includes(q) ||
        (c.startDate ?? '').includes(q) ||
        (c.endDate ?? '').includes(q)
    );
  }, [activeCourses, courseSearch]);

  const templateCount = useMemo(
    () => courses.filter((c) => !c.isPublished).length,
    [courses]
  );

  const students = useMemo(
    () => users.filter((u) => u.role === 'student'),
    [users]
  );

  const activeStudents = useMemo(
    () => students.filter((s) => s.accountStatus === 'approved'),
    [students]
  );

  const inactiveStudents = useMemo(
    () => students.filter((s) => s.accountStatus !== 'approved'),
    [students]
  );

  const filteredStudents = useMemo(() => {
    const base =
      studentFilter === 'active'
        ? activeStudents
        : studentFilter === 'inactive'
        ? inactiveStudents
        : students;
    const q = studentSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.cedula.toLowerCase().includes(q) ||
        s.contactEmail.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.program.toLowerCase().includes(q)
    );
  }, [activeStudents, inactiveStudents, studentFilter, studentSearch, students]);

  const enrollmentCountByCourse = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of enrollments) {
      map.set(e.courseId, (map.get(e.courseId) ?? 0) + 1);
    }
    return map;
  }, [enrollments]);

  const enrollmentCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of enrollments) {
      map.set(e.userId, (map.get(e.userId) ?? 0) + 1);
    }
    return map;
  }, [enrollments]);

  return (
    <div className="space-y-8">
      {/* Top KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <button
          type="button"
          onClick={() => onNavigateSection('teacher-active-courses')}
          className="py-4 px-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Cursos activos
            </span>
            <BookOpen className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-bold text-blue-950 font-mono tabular-nums">
            {activeCourses.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {templateCount} plantilla{templateCount === 1 ? '' : 's'} en biblioteca
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStudentFilter('active')}
          className="py-4 px-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Estudiantes activos
            </span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
            {activeStudents.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Habilitados en plataforma</p>
        </button>

        <button
          type="button"
          onClick={() => setStudentFilter('inactive')}
          className="py-4 px-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Estudiantes no activos
            </span>
            <UserX className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
            {inactiveStudents.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Pendientes o rechazados</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('teacher-assignments')}
          className="py-4 px-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Asignaciones activas
            </span>
            <Layers className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-2xl font-bold text-blue-950 font-mono tabular-nums">
            {enrollments.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Matrículas en cursos vigentes</p>
        </button>
      </div>

      {/* Admin seed shortcuts when empty in real mode */}
      {isAdmin && (courses.length === 0 || students.length === 0) && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-blue-950 font-medium">
            Puedes cargar cursos iniciales y estudiantes de ejemplo para comenzar.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {courses.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void onSeedStarterCourses()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {seeding ? 'Cargando cursos...' : 'Cargar cursos iniciales'}
              </button>
            )}
            {students.length === 0 && (
              <button
                type="button"
                disabled={seedingStudents}
                onClick={() => void onSeedDemoStudents()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-blue-950 text-blue-950 hover:bg-blue-100 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {seedingStudents ? 'Cargando estudiantes...' : 'Cargar estudiantes de prueba'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active Courses and Dates */}
      <section className="border-b border-slate-200 pb-2">
        <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-sky-600" />
            <div>
              <h2 className="text-base font-bold text-blue-950">Cursos activos y fechas</h2>
              <p className="text-xs text-slate-500">
                Vigencia, fechas de inicio y cierre de los cursos publicados
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Buscar curso, código o fecha..."
                className="w-full min-h-[36px] pl-9 pr-8 rounded-lg border border-slate-300 text-xs text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              {courseSearch && (
                <button
                  type="button"
                  onClick={() => setCourseSearch('')}
                  aria-label="Limpiar búsqueda de cursos"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('teacher-active-courses')}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-blue-950 cursor-pointer whitespace-nowrap"
            >
              Editar cursos activos
            </button>
          </div>
        </div>

        {filteredActiveCourses.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {activeCourses.length === 0
              ? 'No hay cursos activos publicados en este momento.'
              : 'No se encontraron cursos con ese criterio de búsqueda.'}
          </div>
        ) : (
          <ExpandableBox maxHeight={300}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-3 px-4 font-semibold">Código</th>
                    <th className="py-3 px-4 font-semibold">Curso</th>
                    <th className="py-3 px-4 font-semibold">Fecha inicio</th>
                    <th className="py-3 px-4 font-semibold">Fecha cierre</th>
                    <th className="py-3 px-4 font-semibold">Duración</th>
                    <th className="py-3 px-4 font-semibold text-right">Lecciones</th>
                    <th className="py-3 px-4 font-semibold text-right">Inscritos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredActiveCourses.map((course) => (
                    <tr key={course.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-sky-700 whitespace-nowrap">
                        {getCourseCode(course)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-blue-950">{course.title}</p>
                        <p className="text-xs text-slate-500">
                          {course.category} · {course.instructorName}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {formatDateLabel(course.startDate)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {formatDateLabel(course.endDate)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {course.duration}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right text-slate-700 tabular-nums">
                        {course.lessonCount}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right font-semibold text-blue-950 tabular-nums">
                        {enrollmentCountByCourse.get(course.id) ?? 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ExpandableBox>
        )}
      </section>

      {/* Active vs Inactive Students */}
      <section className="border-b border-slate-200 pb-2">
        <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-600" />
            <div>
              <h2 className="text-base font-bold text-blue-950">
                Estudiantes activos y no activos
              </h2>
              <p className="text-xs text-slate-500">
                Estado de acceso en el campus y número de cursos asignados
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Buscar estudiante o cédula..."
                className="w-full min-h-[36px] pl-9 pr-8 rounded-lg border border-slate-300 text-xs text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              {studentSearch && (
                <button
                  type="button"
                  onClick={() => setStudentSearch('')}
                  aria-label="Limpiar búsqueda de estudiantes"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-4 border-b border-slate-200">
              {(
                [
                  { key: 'all', label: `Todos (${students.length})` },
                  { key: 'active', label: `Activos (${activeStudents.length})` },
                  { key: 'inactive', label: `No activos (${inactiveStudents.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStudentFilter(tab.key)}
                  className={`pb-2 border-b-2 text-xs font-semibold transition-colors cursor-pointer ${
                    studentFilter === tab.key
                      ? 'border-blue-950 text-blue-950'
                      : 'border-transparent text-slate-500 hover:text-blue-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No se encontraron estudiantes con ese filtro.
          </div>
        ) : (
          <ExpandableBox maxHeight={340}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-3 px-4 font-semibold">Estudiante</th>
                    <th className="py-3 px-4 font-semibold">Cédula</th>
                    <th className="py-3 px-4 font-semibold">Teléfono</th>
                    <th className="py-3 px-4 font-semibold">Programa</th>
                    <th className="py-3 px-4 font-semibold">Estado</th>
                    <th className="py-3 px-4 font-semibold text-right">Cursos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((student) => {
                    const isActive = student.accountStatus === 'approved';
                    return (
                      <tr key={student.uid} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-blue-950">{student.displayName}</p>
                          <p className="text-xs text-slate-500">{student.contactEmail || student.email}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {student.cedula}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {student.phone || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{student.program || '—'}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Activo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                              <UserX className="w-3.5 h-3.5" />
                              {student.accountStatus === 'rejected' ? 'Rechazado' : 'Inactivo (Pendiente)'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-right font-semibold text-blue-950 tabular-nums">
                          {enrollmentCountByStudent.get(student.uid) ?? 0}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ExpandableBox>
        )}
      </section>
    </div>
  );
}
