import React, { useMemo, useState } from 'react';
import { ArrowRight, CalendarClock, ChevronDown, ChevronRight } from 'lucide-react';
import { useLms } from '../../lms/LmsContext';
import {
  calculateStudentCourseGrades,
  daysUntilDue,
  formatShortDate,
} from '../../lms/utils';

interface LmsStudentDashboardProps {
  onOpenCourse: (courseId: string, focusBlockId?: string) => void;
}

export const LmsStudentDashboard: React.FC<LmsStudentDashboardProps> = ({ onOpenCourse }) => {
  const { db, currentUser } = useLms();
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);

  const courseSummaries = useMemo(() => {
    const enrolledCourseIds = new Set(
      db.enrollments.filter((e) => e.student_id === currentUser.id).map((e) => e.course_id)
    );
    return db.courses
      .filter((c) => c.is_active && enrolledCourseIds.has(c.id))
      .map((course) => {
        const enrollment =
          db.enrollments.find(
            (e) => e.course_id === course.id && e.student_id === currentUser.id
          ) ?? null;
        const teacher = db.users.find((u) => u.id === course.teacher_id);
        const summary = calculateStudentCourseGrades({
          course,
          studentId: currentUser.id,
          blocks: db.course_blocks,
          enrollment,
          submissions: db.submissions,
          grades: db.grades,
        });
        return {
          course,
          teacherName: teacher?.full_name ?? 'Docente asignado',
          summary,
        };
      });
  }, [db, currentUser.id]);

  const upcomingActivities = useMemo(() => {
    const items: Array<{
      courseId: string;
      courseCode: string;
      courseTitle: string;
      blockId: string;
      title: string;
      dueDate?: string;
      weightPercent: number;
      daysLeft: number | null;
    }> = [];

    for (const entry of courseSummaries) {
      for (const b of entry.summary.breakdown) {
        if (b.status === 'pending') {
          items.push({
            courseId: entry.course.id,
            courseCode: entry.course.code,
            courseTitle: entry.course.title,
            blockId: b.activity.id,
            title: b.activity.title,
            dueDate: b.activity.due_date,
            weightPercent: b.weightPercent,
            daysLeft: daysUntilDue(b.activity.due_date),
          });
        }
      }
    }

    return items.sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [courseSummaries]);

  const globalMetrics = useMemo(() => {
    const gradedSummaries = courseSummaries.filter((c) => c.summary.projectedGrade !== null);
    const avgProjected =
      gradedSummaries.length > 0
        ? gradedSummaries.reduce((acc, c) => acc + (c.summary.projectedGrade ?? 0), 0) /
          gradedSummaries.length
        : null;
    const totalGraded = courseSummaries.reduce((acc, c) => acc + c.summary.gradedCount, 0);
    const totalActivities = courseSummaries.reduce((acc, c) => acc + c.summary.activitiesCount, 0);
    return {
      avgProjected,
      totalGraded,
      totalActivities,
      pendingDeadlines: upcomingActivities.length,
    };
  }, [courseSummaries, upcomingActivities.length]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Panel del Estudiante · Resumen Académico
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
            Resumen de Notas y Progreso
          </h1>
        </div>
        <div className="text-xs text-slate-500 font-mono">
          Estudiante: <span className="text-slate-900 font-medium">{currentUser.full_name}</span> · C.C. {currentUser.cedula}
        </div>
      </div>

      {/* Flat 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Promedio proyectado</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {globalMetrics.avgProjected !== null
              ? `${globalMetrics.avgProjected.toFixed(2)} / 5.0`
              : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Ponderado sobre evaluadas</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Cursos inscritos</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {courseSummaries.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Activos en periodo actual</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Actividades calificadas</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {globalMetrics.totalGraded} / {globalMetrics.totalActivities}
          </div>
          <div className="mt-1 text-xs text-slate-500">Con retroalimentación docente</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Entregas pendientes</div>
          <div
            className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
              globalMetrics.pendingDeadlines > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {globalMetrics.pendingDeadlines}
          </div>
          <div className="mt-1 text-xs text-slate-500">Próximas fechas límite</div>
        </div>
      </div>

      {/* Flat Table: Enrolled Courses & Accumulated Grades */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
            Mis Cursos y Calificaciones Acumuladas
          </h2>
          <span className="text-xs text-slate-500">
            Haz clic en "Desglose" para ver el detalle sin salir del tablero
          </span>
        </div>

        <div className="border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Curso</th>
                <th className="py-2.5 px-3">Progreso</th>
                <th className="py-2.5 px-3 text-right">Evaluadas</th>
                <th className="py-2.5 px-3 text-right">Acumulada</th>
                <th className="py-2.5 px-3 text-right">Promedio actual</th>
                <th className="py-2.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {courseSummaries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No tienes cursos inscritos actualmente.
                  </td>
                </tr>
              ) : (
                courseSummaries.map(({ course, teacherName, summary }) => {
                  const isExpanded = expandedCourseId === course.id;
                  return (
                    <React.Fragment key={course.id}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[#002D56]">
                              {course.code}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-semibold text-slate-900">{course.title}</span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Docente: {teacherName}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 w-40">
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600 mb-1">
                            <span>{summary.progressPercent}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full bg-[#002D56]"
                              style={{ width: `${summary.progressPercent}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                          {summary.gradedCount} / {summary.activitiesCount}
                          <div className="text-[11px] text-slate-400">
                            {summary.evaluatedWeight}% del curso
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                          {summary.accumulatedGrade.toFixed(2)}
                          <span className="text-xs text-slate-400">
                            {' '}
                            / {course.grading_scale_max.toFixed(1)}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                          {summary.projectedGrade !== null ? (
                            <div>
                              <span
                                className={`font-semibold ${
                                  summary.isPassing ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {summary.projectedGrade.toFixed(2)}
                              </span>
                              <div className="text-[11px] font-sans text-slate-500">
                                {summary.isPassing ? 'Aprobando' : 'En seguimiento'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs font-sans text-slate-400">Sin notas</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCourseId(isExpanded ? null : course.id)
                              }
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              Desglose
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenCourse(course.id)}
                              className="inline-flex items-center gap-1 bg-[#002D56] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D]"
                            >
                              Entrar al curso
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Inline Quick Breakdown Sub-row */}
                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={6} className="px-4 py-3 border-t border-slate-100">
                            <div className="space-y-2">
                              <div className="text-xs font-semibold text-slate-700">
                                Desglose rápido de actividades — {course.code}
                              </div>
                              {summary.breakdown.length === 0 ? (
                                <p className="text-xs text-slate-500">
                                  No hay actividades evaluables configuradas.
                                </p>
                              ) : (
                                <div className="divide-y divide-slate-200/80 border border-slate-200 bg-white">
                                  {summary.breakdown.map((item) => (
                                    <div
                                      key={item.activity.id}
                                      className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <span className="font-medium text-slate-900">
                                          {item.activity.title}
                                        </span>
                                        <span className="text-slate-400 mx-1.5">·</span>
                                        <span className="font-mono tabular-nums text-slate-500">
                                          Peso {item.weightPercent}%
                                        </span>
                                        {item.grade?.feedback && (
                                          <p className="text-slate-600 mt-0.5 truncate max-w-2xl">
                                            Docente: "{item.grade.feedback}"
                                          </p>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                                        {item.grade ? (
                                          <span className="font-semibold text-emerald-700">
                                            {item.grade.score.toFixed(1)} / {item.maxScore.toFixed(1)}
                                          </span>
                                        ) : item.status === 'submitted' ? (
                                          <span className="font-sans font-medium text-sky-700">
                                            Entregada · Sin calificar
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onOpenCourse(course.id, item.activity.id)
                                            }
                                            className="font-sans font-semibold text-[#002D56] hover:underline"
                                          >
                                            Entregar ({formatShortDate(item.activity.due_date)})
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Upcoming Deadlines Flat List */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[#002D56]" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
            Alertas de Próximas Entregas
          </h2>
        </div>

        {upcomingActivities.length === 0 ? (
          <div className="border border-slate-200 bg-white px-4 py-5 text-sm text-emerald-700">
            Estás al día con todas las actividades evaluables de tus cursos.
          </div>
        ) : (
          <div className="border border-slate-200 bg-white divide-y divide-slate-200">
            {upcomingActivities.map((item) => {
              const urgencyText =
                item.daysLeft === null
                  ? 'Sin fecha límite'
                  : item.daysLeft < 0
                    ? `Vencida hace ${Math.abs(item.daysLeft)} días`
                    : item.daysLeft === 0
                      ? 'Vence hoy'
                      : `Faltan ${item.daysLeft} días`;

              const urgencyClass =
                item.daysLeft !== null && item.daysLeft <= 3
                  ? 'text-rose-700 font-semibold'
                  : 'text-amber-700 font-medium';

              return (
                <div
                  key={item.blockId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-mono font-semibold text-[#002D56]">
                        {item.courseCode}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">{item.courseTitle}</span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 mt-0.5">{item.title}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-slate-700">
                        Límite: {formatShortDate(item.dueDate)} · Peso {item.weightPercent}%
                      </div>
                      <div className={`font-sans ${urgencyClass}`}>{urgencyText}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenCourse(item.courseId, item.blockId)}
                      className="border border-[#002D56] bg-white px-3 py-1.5 font-medium text-[#002D56] hover:bg-[#002D56] hover:text-white transition-colors whitespace-nowrap"
                    >
                      Ir a entregar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
