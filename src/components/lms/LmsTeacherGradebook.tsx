import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  SlidersHorizontal,
  Trash2,
  Plus,
  Save,
} from 'lucide-react';
import { useLms } from '../../lms/LmsContext';
import type { CourseBlock, RubricCriterion, SubmissionType } from '../../lms/types';
import {
  calculateStudentCourseGrades,
  createId,
  downloadGuideOrFile,
  formatShortDate,
} from '../../lms/utils';

interface LmsTeacherGradebookProps {
  courseId: string;
  initialActivityId?: string | null;
  showCourseSelector?: boolean;
  onSelectCourse?: (courseId: string) => void;
}

interface DraftRow {
  score: string;
  feedback: string;
}

export const LmsTeacherGradebook: React.FC<LmsTeacherGradebookProps> = ({
  courseId,
  initialActivityId,
  showCourseSelector = false,
  onSelectCourse,
}) => {
  const { db, currentUser, saveGrade, updateCourseBlock } = useLms();

  const course = useMemo(
    () => db.courses.find((c) => c.id === courseId) ?? db.courses[0] ?? null,
    [db.courses, courseId]
  );

  const activities = useMemo(() => {
    if (!course) return [];
    return db.course_blocks
      .filter((b) => b.course_id === course.id && b.type === 'activity')
      .sort((a, b) => a.order_index - b.order_index);
  }, [db.course_blocks, course]);

  const [selectedActivityId, setSelectedActivityId] = useState<string>(
    initialActivityId || activities[0]?.id || ''
  );
  const [viewMode, setViewMode] = useState<'activity' | 'matrix'>('activity');
  const [showEvalConfig, setShowEvalConfig] = useState(false);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [savedFlash, setSavedFlash] = useState<Record<string, boolean>>({});

  // Sync activity selection when initialActivityId or course changes
  useEffect(() => {
    if (initialActivityId && activities.some((a) => a.id === initialActivityId)) {
      setSelectedActivityId(initialActivityId);
      setViewMode('activity');
      return;
    }
    if (!activities.some((a) => a.id === selectedActivityId)) {
      setSelectedActivityId(activities[0]?.id || '');
    }
  }, [initialActivityId, activities, selectedActivityId]);

  const selectedActivity: CourseBlock | null = useMemo(
    () => activities.find((a) => a.id === selectedActivityId) ?? null,
    [activities, selectedActivityId]
  );

  // Activity Evaluation Config Inline State
  const [cfgMaxScore, setCfgMaxScore] = useState('5.0');
  const [cfgWeight, setCfgWeight] = useState('40');
  const [cfgDueDate, setCfgDueDate] = useState('');
  const [cfgSubType, setCfgSubType] = useState<SubmissionType>('both');
  const [cfgRubric, setCfgRubric] = useState<RubricCriterion[]>([]);
  const [newCritLabel, setNewCritLabel] = useState('');
  const [newCritPts, setNewCritPts] = useState('1.0');
  const [configSaved, setConfigSaved] = useState(false);

  useEffect(() => {
    if (!selectedActivity || !course) return;
    setCfgMaxScore(String(selectedActivity.max_score ?? course.grading_scale_max));
    setCfgWeight(String(selectedActivity.weight_percent ?? 0));
    setCfgDueDate(selectedActivity.due_date ?? '');
    setCfgSubType(selectedActivity.submission_type ?? 'both');
    setCfgRubric(selectedActivity.rubric_criteria ? [...selectedActivity.rubric_criteria] : []);
  }, [selectedActivity, course]);

  const enrolledStudents = useMemo(() => {
    if (!course) return [];
    const enrolledIds = new Set(
      db.enrollments.filter((e) => e.course_id === course.id).map((e) => e.student_id)
    );
    return db.users
      .filter((u) => u.role === 'student' && u.account_status === 'approved' && enrolledIds.has(u.id))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }, [db.enrollments, db.users, course]);

  const totalWeight = useMemo(
    () => activities.reduce((sum, a) => sum + (Number(a.weight_percent) || 0), 0),
    [activities]
  );

  // Seed drafts when switching selected activity
  useEffect(() => {
    if (!selectedActivity) return;
    const nextDrafts: Record<string, DraftRow> = {};
    for (const st of enrolledStudents) {
      const existingGrade = db.grades.find(
        (g) => g.block_id === selectedActivity.id && g.student_id === st.id
      );
      nextDrafts[st.id] = {
        score: existingGrade ? String(existingGrade.score) : '',
        feedback: existingGrade ? existingGrade.feedback : '',
      };
    }
    setDrafts(nextDrafts);
  }, [selectedActivity, enrolledStudents, db.grades]);

  if (!course) {
    return (
      <div className="border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
        No hay cursos disponibles para calificar.
      </div>
    );
  }

  const handleSaveEvaluationConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedActivity) return;
    updateCourseBlock(selectedActivity.id, {
      max_score: Math.max(0.5, Number(cfgMaxScore) || course.grading_scale_max),
      weight_percent: Math.max(0, Math.min(100, Number(cfgWeight) || 0)),
      due_date: cfgDueDate || undefined,
      submission_type: cfgSubType,
      rubric_criteria: cfgRubric,
    });
    setConfigSaved(true);
    setTimeout(() => setConfigSaved(false), 2500);
  };

  const handleSaveStudentGrade = (studentId: string) => {
    if (!selectedActivity) return;
    const draft = drafts[studentId];
    if (!draft || draft.score.trim() === '') return;
    const maxScore = selectedActivity.max_score ?? course.grading_scale_max;
    const numericScore = Number(draft.score);
    if (Number.isNaN(numericScore)) return;

    saveGrade({
      courseId: course.id,
      blockId: selectedActivity.id,
      studentId,
      teacherId: currentUser.id,
      score: numericScore,
      maxScore,
      feedback: draft.feedback,
    });

    setSavedFlash((prev) => ({ ...prev, [studentId]: true }));
    setTimeout(() => {
      setSavedFlash((prev) => ({ ...prev, [studentId]: false }));
    }, 2200);
  };

  return (
    <div className="space-y-4">
      {/* Top Controls Bar */}
      <div className="border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {showCourseSelector && onSelectCourse && (
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
                  Curso
                </label>
                <select
                  value={course.id}
                  onChange={(e) => onSelectCourse(e.target.value)}
                  className="border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:border-[#002D56] focus:outline-none"
                >
                  {db.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activities.length > 0 && viewMode === 'activity' && (
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1">
                  Actividad evaluable
                </label>
                <select
                  value={selectedActivityId}
                  onChange={(e) => {
                    setSelectedActivityId(e.target.value);
                    setExpandedStudentId(null);
                  }}
                  className="border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:border-[#002D56] focus:outline-none max-w-md"
                >
                  {activities.map((act) => (
                    <option key={act.id} value={act.id}>
                      {act.title} ({act.weight_percent ?? 0}%)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('activity')}
                className={`px-3 py-1.5 font-medium whitespace-nowrap ${
                  viewMode === 'activity'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Calificar por actividad
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                className={`px-3 py-1.5 font-medium whitespace-nowrap ${
                  viewMode === 'matrix'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Consolidado de notas
              </button>
            </div>

            {selectedActivity && viewMode === 'activity' && (
              <button
                type="button"
                onClick={() => setShowEvalConfig((v) => !v)}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  showEvalConfig
                    ? 'border-[#002D56] bg-[#002D56] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Configurar evaluación
              </button>
            )}
          </div>
        </div>

        {/* Weight balance metadata line */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono tabular-nums">
            <span>
              Escala del curso: <strong className="text-slate-900">0.0 – {course.grading_scale_max.toFixed(1)}</strong>
            </span>
            <span className="text-slate-300">·</span>
            <span>
              Aprobatoria: <strong className="text-slate-900">{course.passing_grade.toFixed(1)}</strong>
            </span>
            <span className="text-slate-300">·</span>
            <span className={totalWeight === 100 ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
              Suma de pesos configurados: {totalWeight}%
              {totalWeight !== 100 ? ' (ajusta los pesos para sumar 100%)' : ' (completo)'}
            </span>
          </div>
          <span className="font-mono tabular-nums text-slate-500">
            {enrolledStudents.length} estudiantes inscritos
          </span>
        </div>
      </div>

      {/* Collapsible Inline Evaluation Settings Panel */}
      {showEvalConfig && selectedActivity && viewMode === 'activity' && (
        <form
          onSubmit={handleSaveEvaluationConfig}
          className="border border-[#002D56]/30 bg-slate-50/90 p-4 space-y-3"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#002D56]">
              Configuración de evaluación — {selectedActivity.title}
            </h4>
            {configSaved && (
              <span className="text-xs font-semibold text-emerald-700">
                Configuración guardada
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Peso porcentual (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={cfgWeight}
                onChange={(e) => setCfgWeight(e.target.value)}
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Puntaje máximo
              </label>
              <input
                type="number"
                min="0.5"
                max="100"
                step="0.1"
                value={cfgMaxScore}
                onChange={(e) => setCfgMaxScore(e.target.value)}
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fecha límite
              </label>
              <input
                type="date"
                value={cfgDueDate}
                onChange={(e) => setCfgDueDate(e.target.value)}
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Modalidad de entrega
              </label>
              <select
                value={cfgSubType}
                onChange={(e) => setCfgSubType(e.target.value as SubmissionType)}
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              >
                <option value="both">Texto y/o archivo</option>
                <option value="text">Solo texto</option>
                <option value="file">Solo archivo</option>
              </select>
            </div>
          </div>

          {/* Rubric Criteria Inline Editor */}
          <div className="border border-slate-200 bg-white p-3 space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              Rúbrica de calificación ({cfgRubric.length} criterios)
            </div>
            {cfgRubric.length > 0 && (
              <div className="divide-y divide-slate-100">
                {cfgRubric.map((crit) => (
                  <div key={crit.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <span className="text-slate-800">{crit.label}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-slate-600">
                        {crit.max_points.toFixed(1)} pts
                      </span>
                      <button
                        type="button"
                        onClick={() => setCfgRubric((prev) => prev.filter((c) => c.id !== crit.id))}
                        className="text-slate-400 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                value={newCritLabel}
                onChange={(e) => setNewCritLabel(e.target.value)}
                placeholder="Descripción del criterio..."
                className="flex-1 min-w-[200px] border border-slate-300 px-2.5 py-1 text-xs text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={newCritPts}
                onChange={(e) => setNewCritPts(e.target.value)}
                className="w-20 border border-slate-300 px-2 py-1 text-xs font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCritLabel.trim()) return;
                  setCfgRubric((prev) => [
                    ...prev,
                    {
                      id: createId('rub'),
                      label: newCritLabel.trim(),
                      max_points: Math.max(0.1, Number(newCritPts) || 1),
                    },
                  ]);
                  setNewCritLabel('');
                }}
                className="inline-flex items-center gap-1 border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <Plus className="h-3 w-3" />
                Agregar criterio
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEvalConfig(false)}
              className="border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cerrar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 bg-[#002D56] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D] whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              Guardar configuración
            </button>
          </div>
        </form>
      )}

      {/* VIEW 1: INLINE GRADING DATA-GRID PER ACTIVITY */}
      {viewMode === 'activity' && (
        !selectedActivity ? (
          <div className="border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Este curso aún no tiene actividades evaluables. Agrégalas activando el Modo Maestro en la pestaña de Contenido.
          </div>
        ) : (
          <div className="border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Estudiante</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-3">Entrega</th>
                  <th className="py-2.5 px-3">
                    Nota (máx. {(selectedActivity.max_score ?? course.grading_scale_max).toFixed(1)})
                  </th>
                  <th className="py-2.5 px-3">Retroalimentación escrita</th>
                  <th className="py-2.5 px-3 text-right">Acumulada</th>
                  <th className="py-2.5 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {enrolledStudents.map((student) => {
                  const submission =
                    db.submissions.find(
                      (s) => s.block_id === selectedActivity.id && s.student_id === student.id
                    ) ?? null;
                  const grade =
                    db.grades.find(
                      (g) => g.block_id === selectedActivity.id && g.student_id === student.id
                    ) ?? null;

                  const enrollment =
                    db.enrollments.find(
                      (e) => e.course_id === course.id && e.student_id === student.id
                    ) ?? null;

                  const summary = calculateStudentCourseGrades({
                    course,
                    studentId: student.id,
                    blocks: db.course_blocks,
                    enrollment,
                    submissions: db.submissions,
                    grades: db.grades,
                  });

                  const statusLabel = grade
                    ? 'Calificado'
                    : submission
                      ? 'Entregado'
                      : 'Pendiente';

                  const statusClass = grade
                    ? 'text-emerald-700 font-semibold'
                    : submission
                      ? 'text-sky-700 font-semibold'
                      : 'text-amber-700 font-medium';

                  const draft = drafts[student.id] ?? { score: '', feedback: '' };
                  const isExpanded = expandedStudentId === student.id;
                  const maxScore = selectedActivity.max_score ?? course.grading_scale_max;
                  const hasEvidence = Boolean(
                    submission && (submission.text_answer || submission.file_name)
                  );

                  return (
                    <React.Fragment key={student.id}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 align-middle">
                          <div className="font-medium text-slate-900">{student.full_name}</div>
                          <div className="text-xs font-mono text-slate-500">
                            C.C. {student.cedula}
                          </div>
                        </td>
                        <td className="py-3 px-3 align-middle text-xs whitespace-nowrap">
                          <span className={statusClass}>{statusLabel}</span>
                          {submission && (
                            <div className="font-mono text-[11px] text-slate-400">
                              {formatShortDate(submission.updated_at)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-middle text-xs whitespace-nowrap">
                          {hasEvidence ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStudentId(isExpanded ? null : student.id)
                              }
                              className="inline-flex items-center gap-1 font-medium text-[#002D56] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              {isExpanded ? 'Ocultar' : 'Ver entrega'}
                              {isExpanded ? (
                                <ChevronUp className="h-3 w-3" />
                              ) : (
                                <ChevronDown className="h-3 w-3" />
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-400">Sin envío</span>
                          )}
                        </td>
                        <td className="py-3 px-3 align-middle">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max={maxScore}
                              value={draft.score}
                              onChange={(e) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [student.id]: { ...draft, score: e.target.value },
                                }))
                              }
                              placeholder="0.0"
                              className="w-20 border border-slate-300 bg-white px-2 py-1 text-sm font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
                            />
                            <span className="text-xs font-mono text-slate-400">
                              / {maxScore.toFixed(1)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 align-middle">
                          <input
                            type="text"
                            value={draft.feedback}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [student.id]: { ...draft, feedback: e.target.value },
                              }))
                            }
                            placeholder="Observaciones para el estudiante..."
                            className="w-full min-w-[210px] border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-[#002D56] focus:outline-none"
                          />
                        </td>
                        <td className="py-3 px-3 align-middle text-right font-mono tabular-nums">
                          <div className="text-sm font-semibold text-slate-900">
                            {summary.accumulatedGrade.toFixed(2)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {summary.projectedGrade !== null
                              ? `Proy: ${summary.projectedGrade.toFixed(2)}`
                              : 'Sin notas'}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={draft.score.trim() === ''}
                            onClick={() => handleSaveStudentGrade(student.id)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                              savedFlash[student.id]
                                ? 'bg-emerald-700 text-white'
                                : 'bg-[#002D56] text-white hover:bg-[#001F3D] disabled:opacity-35'
                            }`}
                          >
                            {savedFlash[student.id] ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Guardado
                              </>
                            ) : (
                              'Guardar'
                            )}
                          </button>
                        </td>
                      </tr>

                      {/* Flat Inline Expanded Submission Viewer (Zero Modals) */}
                      {isExpanded && submission && (
                        <tr className="bg-slate-50/90">
                          <td colSpan={7} className="px-4 py-3.5 border-t border-slate-100">
                            <div className="space-y-2.5 max-w-4xl">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-slate-800">
                                  Evidencia enviada por {student.full_name}
                                </span>
                                <span className="font-mono text-slate-500">
                                  Enviado: {formatShortDate(submission.updated_at)}
                                </span>
                              </div>
                              {submission.text_answer && (
                                <div className="border border-slate-200 bg-white p-3 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                                  {submission.text_answer}
                                </div>
                              )}
                              {submission.file_name && (
                                <div className="flex items-center justify-between gap-3 border border-slate-200 bg-white px-3 py-2 text-xs">
                                  <span className="font-mono text-slate-700">
                                    Adjunto: {submission.file_name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      downloadGuideOrFile({
                                        fileName: submission.file_name,
                                        fileUrl: submission.file_data_url || undefined,
                                        textContent:
                                          submission.text_answer ||
                                          `Evidencia de ${student.full_name}`,
                                        mimeType: submission.file_mime || 'text/plain;charset=utf-8',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 font-semibold text-[#002D56] hover:underline"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    Descargar archivo
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* VIEW 2: CONSOLIDATED COURSE GRADE MATRIX */}
      {viewMode === 'matrix' && (
        <div className="border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Estudiante</th>
                {activities.map((act, idx) => (
                  <th key={act.id} className="py-2.5 px-3 text-right">
                    <div>Act. {idx + 1}</div>
                    <div className="font-mono font-normal text-slate-400">
                      {act.weight_percent ?? 0}%
                    </div>
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right">Acumulada</th>
                <th className="py-2.5 px-4 text-right">Definitiva / Proy.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {enrolledStudents.map((student) => {
                const enrollment =
                  db.enrollments.find(
                    (e) => e.course_id === course.id && e.student_id === student.id
                  ) ?? null;
                const summary = calculateStudentCourseGrades({
                  course,
                  studentId: student.id,
                  blocks: db.course_blocks,
                  enrollment,
                  submissions: db.submissions,
                  grades: db.grades,
                });

                return (
                  <tr key={student.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{student.full_name}</div>
                      <div className="text-xs font-mono text-slate-500">C.C. {student.cedula}</div>
                    </td>
                    {summary.breakdown.map((item) => (
                      <td
                        key={item.activity.id}
                        className="py-3 px-3 text-right font-mono tabular-nums text-xs"
                      >
                        {item.grade ? (
                          <span className="font-semibold text-slate-900">
                            {item.grade.score.toFixed(1)}
                          </span>
                        ) : item.status === 'submitted' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedActivityId(item.activity.id);
                              setViewMode('activity');
                            }}
                            className="text-sky-700 font-medium hover:underline"
                          >
                            Por calificar
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    ))}
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-800">
                      {summary.accumulatedGrade.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {summary.projectedGrade !== null ? (
                        <span
                          className={`font-semibold ${
                            summary.isPassing ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {summary.projectedGrade.toFixed(2)} / {course.grading_scale_max.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Sin evaluar</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
