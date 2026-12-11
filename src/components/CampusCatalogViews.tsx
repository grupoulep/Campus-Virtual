import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import { listCourseLessons } from '../campus/firestoreCampus';
import { listTestCourseLessons } from '../campus/testMode';
import {
  getCourseCode,
  type CampusCourse,
  type CampusEnrollment,
  type CampusLesson,
  type CampusUserProfile,
} from '../campus/types';
import CourseCoverImage from './CourseCoverImage';
import ExpandableBox from './ExpandableBox';

interface DashboardProps {
  profile: CampusUserProfile;
  courses: CampusCourse[];
  enrollments: CampusEnrollment[];
  isTestMode: boolean;
}

export function CampusDashboardView({
  profile,
  courses,
  enrollments,
  isTestMode,
}: DashboardProps) {
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);
  const [lessonsByCourse, setLessonsByCourse] = useState<Record<string, CampusLesson[]>>({});
  const [loadingCourseId, setLoadingCourseId] = useState<string | null>(null);

  const enrolledItems = useMemo(
    () =>
      enrollments
        .map((enrollment) => ({
          enrollment,
          course: courses.find((c) => c.id === enrollment.courseId) ?? null,
        }))
        .filter((pair): pair is { enrollment: CampusEnrollment; course: CampusCourse } =>
          Boolean(pair.course)
        ),
    [enrollments, courses]
  );

  const handleToggleCourse = async (courseId: string) => {
    if (expandedCourseId === courseId) {
      setExpandedCourseId(null);
      return;
    }

    setExpandedCourseId(courseId);

    if (lessonsByCourse[courseId]) {
      return;
    }

    if (isTestMode) {
      const loaded = listTestCourseLessons(courseId);
      setLessonsByCourse((prev) => ({ ...prev, [courseId]: loaded }));
      return;
    }

    setLoadingCourseId(courseId);
    try {
      const loaded = await listCourseLessons(courseId);
      setLessonsByCourse((prev) => ({ ...prev, [courseId]: loaded }));
    } finally {
      setLoadingCourseId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting Rectangle */}
      <div className="bg-blue-950 text-white rounded-lg p-6 sm:p-8">
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
          Hola, {profile.displayName}
        </h2>
        <p className="text-sm sm:text-base text-blue-100/90 mt-2">
          ¡Mucho ánimo! Cada paso que das hoy te acerca a tus metas.
        </p>
      </div>

      {/* Expandable Course Blocks with Grades Table */}
      <ExpandableBox
        maxHeight={460}
        forceExpanded={expandedCourseId !== null}
        className="border-y border-slate-200"
      >
        <div className="divide-y divide-slate-200">
        {enrolledItems.length === 0 ? (
          <div className="py-8 text-sm text-slate-600">
            Aún no tienes cursos asignados.
          </div>
        ) : (
          enrolledItems.map(({ course, enrollment }) => {
            const isOpen = expandedCourseId === course.id;
            const courseCode = getCourseCode(course);
            const lessons = lessonsByCourse[course.id] ?? [];
            const isLoading = loadingCourseId === course.id;
            const completedSet = new Set(enrollment.completedLessonIds);

            const gradeRows = lessons.map((lesson) => {
              const explicitGrade = enrollment.lessonGrades?.[lesson.id];
              const isGraded = typeof explicitGrade === 'number' || completedSet.has(lesson.id);
              const score = typeof explicitGrade === 'number' ? explicitGrade : isGraded ? 5.0 : null;
              return {
                id: lesson.id,
                order: lesson.order,
                title: lesson.title,
                isGraded,
                score,
              };
            });

            const gradedScores = gradeRows
              .map((r) => r.score)
              .filter((v): v is number => typeof v === 'number');
            const pendingCount = gradeRows.filter((r) => !r.isGraded).length;
            const averageScore =
              gradedScores.length > 0
                ? (gradedScores.reduce((acc, n) => acc + n, 0) / gradedScores.length).toFixed(1)
                : '—';

            const doneCount = enrollment.completedLessonIds.length;
            const totalUnits = Math.max(lessons.length, course.lessonCount, doneCount, 1);
            const displayPercent = Math.max(
              0,
              Math.min(
                100,
                enrollment.progressPercent > 0
                  ? enrollment.progressPercent
                  : doneCount > 0
                  ? Math.round((doneCount / totalUnits) * 100)
                  : 0
              )
            );

            return (
              <div key={course.id} className="bg-white">
                <button
                  type="button"
                  onClick={() => void handleToggleCourse(course.id)}
                  aria-expanded={isOpen}
                  className="w-full px-4 py-4 flex flex-col gap-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="w-full flex items-center justify-between gap-4">
                    <div className="min-w-0 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                      <span className="text-sm sm:text-base font-bold text-blue-950 truncate">
                        {course.title}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-sky-700 shrink-0">
                        {courseCode}
                      </span>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                  </div>

                  {/* Línea de trabajos hechos por curso */}
                  <div className="w-full space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">
                        Trabajos hechos:{' '}
                        <span className="font-mono font-bold text-blue-950">{doneCount}</span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-sky-700">
                        {displayPercent}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden border border-slate-200/80">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          displayPercent >= 100 ? 'bg-emerald-600' : 'bg-sky-600'
                        }`}
                        style={{ width: `${displayPercent}%` }}
                      />
                    </div>
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-200">
                    {isLoading ? (
                      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                        <span>Cargando notas...</span>
                      </div>
                    ) : gradeRows.length === 0 ? (
                      <div className="p-5 text-xs text-slate-500">
                        No hay evaluaciones registradas en este curso.
                      </div>
                    ) : (
                      <ExpandableBox maxHeight={280}>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-sm">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                                <th className="py-3 px-5">Evaluación</th>
                                <th className="py-3 px-4">Estado</th>
                                <th className="py-3 px-5 text-right">Nota</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {gradeRows.map((row) => (
                                <tr key={row.id} className="hover:bg-slate-50/70">
                                  <td className="py-3 px-5 text-xs sm:text-sm font-medium text-blue-950">
                                    {row.order}. {row.title}
                                  </td>
                                  <td className="py-3 px-4 text-xs font-semibold">
                                    <span
                                      className={
                                        row.isGraded ? 'text-emerald-700' : 'text-amber-700'
                                      }
                                    >
                                      {row.isGraded ? 'Calificada' : 'Pendiente'}
                                    </span>
                                  </td>
                                  <td className="py-3 px-5 text-right font-mono tabular-nums text-xs sm:text-sm font-bold text-blue-950">
                                    {row.score !== null ? `${row.score.toFixed(1)} / 5.0` : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr className="border-t border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-700">
                                <td className="py-3 px-5">
                                  Calificadas: {gradedScores.length} · Faltan: {pendingCount}
                                </td>
                                <td className="py-3 px-4">Promedio</td>
                                <td className="py-3 px-5 text-right font-mono tabular-nums font-bold text-blue-950">
                                  {averageScore === '—' ? '—' : `${averageScore} / 5.0`}
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </ExpandableBox>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        </div>
      </ExpandableBox>
    </div>
  );
}

interface CatalogProps {
  courses: CampusCourse[];
  enrollments: CampusEnrollment[];
  isStaff: boolean;
  onOpenCourse: (course: CampusCourse) => void;
  onNavigateManage: () => void;
}

export function CampusCatalogView({
  courses,
  enrollments,
  isStaff,
  onOpenCourse,
  onNavigateManage,
}: CatalogProps) {
  const enrolledCourses = useMemo(() => {
    const enrolledIds = new Set(enrollments.map((e) => e.courseId));
    return courses.filter((c) => enrolledIds.has(c.id));
  }, [courses, enrollments]);

  // Student view: course cover, course name, línea de trabajos hechos, and "Ingresar" button
  if (!isStaff) {
    if (enrolledCourses.length === 0) {
      return (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          No tienes cursos asignados.
        </div>
      );
    }

    return (
      <ExpandableBox maxHeight={640} fadeTone="slate" className="rounded-xl overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {enrolledCourses.map((course) => {
            const enrollment = enrollments.find((e) => e.courseId === course.id);
            const doneCount = enrollment?.completedLessonIds.length ?? 0;
            const totalUnits = Math.max(course.lessonCount, doneCount, 1);
            const progressPercent = Math.max(
              0,
              Math.min(
                100,
                enrollment?.progressPercent && enrollment.progressPercent > 0
                  ? enrollment.progressPercent
                  : doneCount > 0
                  ? Math.round((doneCount / totalUnits) * 100)
                  : 0
              )
            );

            return (
              <article
                key={course.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between hover:border-sky-300 transition-colors"
              >
                <div>
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    <CourseCoverImage
                      src={course.coverImage}
                      alt={course.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-4 pt-4 pb-2 space-y-2.5">
                    <h3 className="text-sm sm:text-base font-bold text-blue-950 leading-snug">
                      {course.title}
                    </h3>

                    {/* Línea de trabajos hechos por curso */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-600">
                          Trabajos hechos:{' '}
                          <span className="font-mono font-bold text-blue-950">{doneCount}</span>
                        </span>
                        <span className="font-mono tabular-nums font-bold text-sky-700">
                          {progressPercent}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden border border-slate-200/80">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            progressPercent >= 100 ? 'bg-emerald-600' : 'bg-sky-600'
                          }`}
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="p-4 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenCourse(course)}
                    className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Ingresar</span>
                    <ArrowRight className="w-4 h-4 text-sky-300" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </ExpandableBox>
    );
  }

  // Staff view (Teacher / Admin)
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {courses.map((course) => (
        <article
          key={course.id}
          className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col"
        >
          <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
            <CourseCoverImage
              src={course.coverImage}
              alt={course.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-4 flex flex-col gap-3">
            <p className="text-sm font-bold text-blue-950 truncate">{course.title}</p>
            <button
              type="button"
              onClick={onNavigateManage}
              className="w-full min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Gestionar en panel</span>
              <ArrowRight className="w-3.5 h-3.5 text-sky-600" />
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
