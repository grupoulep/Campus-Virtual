import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { listCourseLessons } from '../campus/firestoreCampus';
import {
  getCourseCode,
  type CampusCourse,
  type CampusEnrollment,
  type CampusLesson,
  type CampusUserProfile,
} from '../campus/types';
import { EditorialBanner } from './CampusVisuals';
import CourseCoverImage from './CourseCoverImage';
import ExpandableBox from './ExpandableBox';

interface DashboardProps {
  profile: CampusUserProfile;
  courses: CampusCourse[];
  enrollments: CampusEnrollment[];
}

export function CampusDashboardView({
  profile,
  courses,
  enrollments,
}: DashboardProps) {
  const [lessonsByCourse, setLessonsByCourse] = useState<Record<string, CampusLesson[]>>({});
  const [loadingLessons, setLoadingLessons] = useState(false);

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

  useEffect(() => {
    let active = true;
    const courseIds = enrolledItems.map((item) => item.course.id);

    if (courseIds.length === 0) {
      setLoadingLessons(false);
      return;
    }

    setLoadingLessons(true);
    void Promise.all(
      courseIds.map(async (id) => {
        try {
          const loaded = await listCourseLessons(id);
          return [id, loaded] as const;
        } catch {
          return [id, [] as CampusLesson[]] as const;
        }
      })
    ).then((results) => {
      if (!active) return;
      const next: Record<string, CampusLesson[]> = {};
      for (const [id, list] of results) {
        next[id] = list;
      }
      setLessonsByCourse(next);
      setLoadingLessons(false);
    });

    return () => {
      active = false;
    };
  }, [enrolledItems]);

  return (
    <div className="space-y-6">
      {/* Redesigned Student Welcome Banner */}
      <EditorialBanner variant="welcome" className="p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="min-w-0">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
              Hola, {profile.displayName}
            </h2>
            <p className="text-sm sm:text-base text-blue-100/90 mt-1.5 max-w-2xl leading-relaxed">
              ¡Mucho ánimo! Cada paso que das hoy te acerca a tus metas académicas.
            </p>
          </div>

          <div className="flex items-center gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 sm:border-l border-white/15 sm:pl-6 shrink-0">
            <div>
              <p className="text-xs text-blue-200/80">Cursos activos</p>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-white mt-0.5">
                {enrolledItems.length}
              </p>
            </div>
            <div className="h-9 w-px bg-white/15" aria-hidden="true" />
            <div>
              <p className="text-xs text-blue-200/80">Avance general</p>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-sky-300 mt-0.5">
                {enrolledItems.length > 0
                  ? `${Math.round(
                      enrolledItems.reduce((acc, item) => acc + (item.enrollment.progressPercent || 0), 0) /
                        enrolledItems.length
                    )}%`
                  : '0%'}
              </p>
            </div>
          </div>
        </div>
      </EditorialBanner>

      {/* Always-visible Grades Boxes ("Cuadros de notas") */}
      {enrolledItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          Aún no tienes cursos asignados.
        </div>
      ) : (
        <div
          className={
            enrolledItems.length === 1
              ? 'grid grid-cols-1 gap-6'
              : 'grid grid-cols-1 xl:grid-cols-2 gap-6'
          }
        >
          {enrolledItems.map(({ course, enrollment }) => {
            const lessons = lessonsByCourse[course.id] ?? [];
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

            const gradedRows = gradeRows.filter((r) => r.isGraded && r.score !== null);
            const pendingRows = gradeRows.filter((r) => !r.isGraded);
            const averageScore =
              gradedRows.length > 0
                ? (
                    gradedRows.reduce((acc, row) => acc + (row.score ?? 0), 0) / gradedRows.length
                  ).toFixed(1)
                : '—';

            return (
              <section
                key={course.id}
                aria-label={`Cuadro de notas de ${course.title}`}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
              >
                {/* Header: Only course name and final grade */}
                <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between gap-4">
                  <h3 className="text-base sm:text-lg font-extrabold text-blue-950 tracking-tight min-w-0 truncate">
                    {course.title}
                  </h3>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] font-semibold text-slate-500">Nota definitiva</p>
                    <p className="text-lg sm:text-xl font-extrabold font-mono tabular-nums text-blue-950 leading-tight">
                      {averageScore === '—' ? '—' : `${averageScore} / 5.0`}
                    </p>
                  </div>
                </div>

                {/* Body: Obtained grades and missing grades */}
                <div className="flex-1">
                  {loadingLessons && lessons.length === 0 ? (
                    <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                      <span>Cargando notas...</span>
                    </div>
                  ) : gradeRows.length === 0 ? (
                    <div className="p-6 text-xs sm:text-sm text-slate-500">
                      No hay evaluaciones registradas en este curso.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-500">
                            <th className="py-3 px-5">Evaluación</th>
                            <th className="py-3 px-4">Estado</th>
                            <th className="py-3 px-5 text-right">Nota</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {gradeRows.map((row) => (
                            <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 px-5 text-xs sm:text-sm font-medium text-blue-950">
                                {row.order}. {row.title}
                              </td>
                              <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                                <span
                                  className={
                                    row.isGraded ? 'text-emerald-700' : 'text-amber-700'
                                  }
                                >
                                  {row.isGraded ? 'Calificada' : 'Pendiente'}
                                </span>
                              </td>
                              <td className="py-3 px-5 text-right font-mono tabular-nums text-xs sm:text-sm font-bold text-blue-950 whitespace-nowrap">
                                {row.score !== null ? `${row.score.toFixed(1)} / 5.0` : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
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
      <div className="space-y-6">
        <EditorialBanner variant="classroom" className="p-5 sm:p-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-sky-300">
              Mis cursos inscritos · {enrolledCourses.length}{' '}
              {enrolledCourses.length === 1 ? 'curso activo' : 'cursos activos'}
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-balance mt-0.5">
              Selecciona tu aula para continuar aprendiendo
            </h2>
          </div>
        </EditorialBanner>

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
      </div>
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
