import React, { useMemo } from 'react';
import { useLms } from '../../lms/LmsContext';
import type { Course } from '../../lms/types';
import { calculateStudentCourseGrades, formatShortDate } from '../../lms/utils';

interface LmsStudentGradesTableProps {
  course: Course;
  onJumpToActivity: (activityId: string) => void;
}

export const LmsStudentGradesTable: React.FC<LmsStudentGradesTableProps> = ({
  course,
  onJumpToActivity,
}) => {
  const { db, currentUser } = useLms();

  const summary = useMemo(() => {
    const enrollment =
      db.enrollments.find((e) => e.course_id === course.id && e.student_id === currentUser.id) ??
      null;
    return calculateStudentCourseGrades({
      course,
      studentId: currentUser.id,
      blocks: db.course_blocks,
      enrollment,
      submissions: db.submissions,
      grades: db.grades,
    });
  }, [db, course, currentUser.id]);

  return (
    <div className="space-y-4">
      {/* Compact Grade Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border border-slate-200 bg-white divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-3.5">
          <div className="text-xs text-slate-500">Nota acumulada</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {summary.accumulatedGrade.toFixed(2)} / {course.grading_scale_max.toFixed(1)}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500">Promedio proyectado</div>
          <div
            className={`mt-0.5 text-xl font-semibold font-mono tabular-nums ${
              summary.projectedGrade === null
                ? 'text-slate-400'
                : summary.isPassing
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            {summary.projectedGrade !== null
              ? `${summary.projectedGrade.toFixed(2)} / ${course.grading_scale_max.toFixed(1)}`
              : 'Sin evaluar'}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500">Peso evaluado</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {summary.evaluatedWeight}%{' '}
            <span className="text-xs font-normal text-slate-400">
              de {summary.totalConfiguredWeight}%
            </span>
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-500">Nota aprobatoria</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {course.passing_grade.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Detailed Activity-by-Activity Table */}
      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[740px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-4">Actividad evaluable</th>
              <th className="py-2.5 px-3 text-right">Peso</th>
              <th className="py-2.5 px-3">Estado</th>
              <th className="py-2.5 px-3 text-right">Puntaje</th>
              <th className="py-2.5 px-3 text-right">Aporte ponderado</th>
              <th className="py-2.5 px-4">Retroalimentación del docente</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {summary.breakdown.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  Este curso no tiene actividades evaluables registradas.
                </td>
              </tr>
            ) : (
              summary.breakdown.map((item) => (
                <tr key={item.activity.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onJumpToActivity(item.activity.id)}
                      className="text-left font-medium text-[#002D56] hover:underline"
                    >
                      {item.activity.title}
                    </button>
                    <div className="text-xs font-mono text-slate-500 mt-0.5">
                      Fecha límite: {formatShortDate(item.activity.due_date)}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {item.weightPercent}%
                  </td>
                  <td className="py-3 px-3 text-xs whitespace-nowrap">
                    {item.status === 'graded' ? (
                      <span className="font-semibold text-emerald-700">Calificada</span>
                    ) : item.status === 'submitted' ? (
                      <span className="font-semibold text-sky-700">Entregada</span>
                    ) : (
                      <span className="font-medium text-amber-700">Pendiente</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {item.grade ? (
                      <span className="font-semibold text-slate-900">
                        {item.grade.score.toFixed(1)}{' '}
                        <span className="text-xs text-slate-400">
                          / {item.maxScore.toFixed(1)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                    {item.grade ? `+${item.weightedContribution.toFixed(2)}` : '—'}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 max-w-sm leading-relaxed">
                    {item.grade?.feedback ? (
                      item.grade.feedback
                    ) : item.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => onJumpToActivity(item.activity.id)}
                        className="font-medium text-[#002D56] hover:underline"
                      >
                        Ir a realizar entrega →
                      </button>
                    ) : (
                      <span className="text-slate-400">Esperando calificación docente</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {summary.breakdown.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-sm">
                <td className="py-3 px-4 text-slate-900">Total del curso</td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                  {summary.totalConfiguredWeight}%
                </td>
                <td className="py-3 px-3 text-xs font-mono text-slate-600">
                  {summary.gradedCount}/{summary.activitiesCount} evaluadas
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                  {summary.projectedGrade !== null
                    ? `${summary.projectedGrade.toFixed(2)} proy.`
                    : '—'}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-[#002D56]">
                  {summary.accumulatedGrade.toFixed(2)} / {course.grading_scale_max.toFixed(1)}
                </td>
                <td className="py-3 px-4 text-xs text-slate-600">
                  {summary.projectedGrade !== null
                    ? summary.isPassing
                      ? 'Rendimiento aprobatorio'
                      : 'Por debajo de la nota mínima'
                    : 'Aún sin actividades calificadas'}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
