import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  createEmptyExamQuestion,
  parseExamAttemptContent,
  roundExamPoints,
  type CampusUserProfile,
  type CoursePanelEntry,
  type CourseStructureNode,
  type ExamAttemptQuestionGrade,
  type ExamAttemptRecord,
  type ExamConfig,
  type ExamQuestionItem,
} from '../campus/types';
import ExpandableBox from './ExpandableBox';
import { WordRichContentView } from './WordRichEditor';

interface ExamConfigEditorProps {
  config: ExamConfig;
  onChange: (next: ExamConfig) => void;
}

export function ExamConfigEditor({ config, onChange }: ExamConfigEditorProps) {
  const totalPoints = useMemo(
    () =>
      roundExamPoints(
        config.questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0)
      ),
    [config.questions]
  );

  const updateQuestion = (index: number, patch: Partial<ExamQuestionItem>) => {
    const nextQuestions = config.questions.map((q, idx) =>
      idx === index ? { ...q, ...patch } : q
    );
    onChange({ ...config, questions: nextQuestions });
  };

  const addQuestion = () => {
    const nextIdx = config.questions.length + 1;
    onChange({
      ...config,
      questions: [...config.questions, createEmptyExamQuestion(nextIdx, 1.0)],
    });
  };

  const removeQuestion = (index: number) => {
    if (config.questions.length <= 1) return;
    onChange({
      ...config,
      questions: config.questions.filter((_, idx) => idx !== index),
    });
  };

  return (
    <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-amber-200/80">
        <div>
          <p className="text-xs font-bold text-amber-950">
            Configuración del Examen (Activación, Tiempo, Intentos y Calificación por pregunta)
          </p>
          <p className="text-[11px] text-amber-900/80">
            Los estudiantes solo podrán visualizar el examen cuando esté Activo y dentro del número de intentos configurados.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold text-blue-950 bg-white px-3 py-1.5 rounded-lg border border-amber-300">
          <Trophy className="w-3.5 h-3.5 text-amber-600" />
          <span>
            {config.questions.length}{' '}
            {config.questions.length === 1 ? 'pregunta' : 'preguntas'} · Total:{' '}
            {totalPoints} pts
          </span>
        </div>
      </div>

      {/* Exam Global Settings: Active state, Allowed Attempts, Time Limit */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Estado de visibilidad para estudiantes
          </label>
          <button
            type="button"
            onClick={() => onChange({ ...config, isActive: !config.isActive })}
            className={`w-full min-h-[38px] px-3 rounded-lg border text-xs font-bold inline-flex items-center justify-between gap-2 cursor-pointer transition-colors ${
              config.isActive
                ? 'bg-emerald-600 border-emerald-700 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {config.isActive ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>
                {config.isActive
                  ? 'Activo (Visible para presentar)'
                  : 'Inactivo (Oculto al estudiante)'}
              </span>
            </span>
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Intentos permitidos *
          </label>
          <input
            type="number"
            min={1}
            max={20}
            required
            value={config.maxAttempts}
            onChange={(e) =>
              onChange({
                ...config,
                maxAttempts: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
              })
            }
            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-blue-950"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Tiempo límite del examen (minutos) *
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={240}
              required
              value={config.durationMinutes}
              onChange={(e) =>
                onChange({
                  ...config,
                  durationMinutes: Math.max(
                    1,
                    Math.min(240, Number(e.target.value) || 15)
                  ),
                })
              }
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-blue-950"
            />
            <span className="text-xs font-semibold text-slate-600 shrink-0">min</span>
          </div>
        </div>
      </div>

      {/* Questions List with Individual Points */}
      <div className="space-y-3 pt-2">
        {config.questions.map((q, qIdx) => {
          const paddedOptions = [...q.options];
          while (paddedOptions.length < 4) paddedOptions.push('');

          return (
            <div
              key={q.id || qIdx}
              className="p-3.5 rounded-xl bg-white border border-amber-200 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-blue-950">
                  Pregunta #{qIdx + 1}
                </span>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <span>Calificación (pts):</span>
                    <input
                      type="number"
                      step="0.1"
                      min={0.1}
                      max={100}
                      required
                      value={q.points}
                      onChange={(e) =>
                        updateQuestion(qIdx, {
                          points: Math.max(0.1, roundExamPoints(Number(e.target.value) || 1)),
                        })
                      }
                      className="w-20 min-h-[32px] px-2 rounded-lg border border-amber-300 bg-amber-50/50 text-xs font-bold text-blue-950 text-right"
                    />
                  </label>

                  {config.questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeQuestion(qIdx)}
                      title="Eliminar esta pregunta"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <input
                type="text"
                required
                value={q.question}
                onChange={(e) => updateQuestion(qIdx, { question: e.target.value })}
                placeholder={`Enunciado de la pregunta #${qIdx + 1} *`}
                className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {paddedOptions.slice(0, 4).map((opt, optIdx) => (
                  <input
                    key={optIdx}
                    type="text"
                    required={optIdx < 2}
                    value={opt}
                    onChange={(e) => {
                      const nextOpts = [...paddedOptions.slice(0, 4)];
                      nextOpts[optIdx] = e.target.value;
                      updateQuestion(qIdx, { options: nextOpts });
                    }}
                    placeholder={`Opción ${optIdx + 1}${optIdx < 2 ? ' *' : ''}`}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                  />
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-semibold text-slate-500">
                  Selecciona cuál es la respuesta correcta:
                </span>
                <select
                  value={q.correctIndex}
                  onChange={(e) =>
                    updateQuestion(qIdx, { correctIndex: Number(e.target.value) })
                  }
                  className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-blue-950"
                >
                  <option value={0}>Respuesta correcta: Opción 1</option>
                  <option value={1}>Respuesta correcta: Opción 2</option>
                  <option value={2}>Respuesta correcta: Opción 3</option>
                  <option value={3}>Respuesta correcta: Opción 4</option>
                </select>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={addQuestion}
          className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-amber-400 bg-white hover:bg-amber-100/60 text-blue-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-amber-700" />
          <span>Agregar otra pregunta al examen</span>
        </button>
      </div>
    </div>
  );
}

interface ExamPanelViewProps {
  panel: CourseStructureNode;
  examConfig: ExamConfig;
  profile: CampusUserProfile;
  canEdit: boolean;
  panelEntries: CoursePanelEntry[];
  saving: boolean;
  submitting: boolean;
  onToggleActive: (nextActive: boolean) => Promise<void>;
  onSubmitAttempt: (record: ExamAttemptRecord) => Promise<void>;
  onDeleteAttemptEntry: (entry: CoursePanelEntry) => Promise<void>;
}

function formatSecondsMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatIsoDate(iso: string, fallback: Date | null): string {
  const d = iso ? new Date(iso) : fallback;
  if (!d || Number.isNaN(d.getTime())) return 'Reciente';
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ExamPanelView({
  panel,
  examConfig,
  profile,
  canEdit,
  panelEntries,
  saving,
  submitting,
  onToggleActive,
  onSubmitAttempt,
  onDeleteAttemptEntry,
}: ExamPanelViewProps) {
  const [attemptActive, setAttemptActive] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(examConfig.durationMinutes * 60);
  const attemptStartRef = useRef<number | null>(null);
  const autoSubmittingRef = useRef(false);

  // Parse all exam attempts stored in panel_entries for this panel
  const parsedAttempts = useMemo(() => {
    const list: { entry: CoursePanelEntry; record: ExamAttemptRecord }[] = [];
    for (const entry of panelEntries) {
      if (entry.entryType !== 'submission') continue;
      const parsed = parseExamAttemptContent(entry.content);
      if (parsed) {
        list.push({ entry, record: parsed });
      }
    }
    return list.sort(
      (a, b) =>
        (a.entry.createdAt?.getTime() ?? 0) - (b.entry.createdAt?.getTime() ?? 0)
    );
  }, [panelEntries]);

  const ownAttempts = useMemo(
    () => parsedAttempts.filter((item) => item.entry.authorUid === profile.uid),
    [parsedAttempts, profile.uid]
  );

  const attemptsUsed = ownAttempts.length;
  const attemptsRemaining = Math.max(0, examConfig.maxAttempts - attemptsUsed);

  const maxExamPoints = useMemo(
    () =>
      roundExamPoints(
        examConfig.questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0)
      ),
    [examConfig.questions]
  );

  const bestEarnedPoints = useMemo(() => {
    if (ownAttempts.length === 0) return null;
    return Math.max(...ownAttempts.map((a) => a.record.earnedPoints));
  }, [ownAttempts]);

  // Reset in-progress attempt when switching panels
  useEffect(() => {
    setAttemptActive(false);
    setSelectedAnswers({});
    setSecondsLeft(examConfig.durationMinutes * 60);
    attemptStartRef.current = null;
    autoSubmittingRef.current = false;
  }, [panel.id, examConfig.durationMinutes]);

  const buildAndSubmitAttempt = useCallback(
    async (timedOut: boolean) => {
      if (autoSubmittingRef.current) return;
      autoSubmittingRef.current = true;

      const elapsedSeconds = attemptStartRef.current
        ? Math.max(
            1,
            Math.min(
              examConfig.durationMinutes * 60,
              Math.round((Date.now() - attemptStartRef.current) / 1000)
            )
          )
        : examConfig.durationMinutes * 60 - secondsLeft;

      const questionGrades: ExamAttemptQuestionGrade[] = examConfig.questions.map(
        (q) => {
          const pickedIdx =
            typeof selectedAnswers[q.id] === 'number' ? selectedAnswers[q.id] : -1;
          const isCorrect = pickedIdx >= 0 && pickedIdx === q.correctIndex;
          const earned = isCorrect ? roundExamPoints(q.points) : 0;
          return {
            questionId: q.id,
            questionText: q.question,
            selectedOptionIndex: pickedIdx,
            selectedOptionText:
              pickedIdx >= 0 && q.options[pickedIdx]
                ? q.options[pickedIdx]
                : 'Sin responder',
            correctOptionIndex: q.correctIndex,
            isCorrect,
            earnedPoints: earned,
            maxPoints: roundExamPoints(q.points),
          };
        }
      );

      const earnedPoints = roundExamPoints(
        questionGrades.reduce((acc, item) => acc + item.earnedPoints, 0)
      );

      const record: ExamAttemptRecord = {
        attemptNumber: attemptsUsed + 1,
        maxAttempts: examConfig.maxAttempts,
        durationMinutes: examConfig.durationMinutes,
        timeUsedSeconds: elapsedSeconds,
        timedOut,
        earnedPoints,
        maxPoints: maxExamPoints,
        questionGrades,
        submittedAtIso: new Date().toISOString(),
      };

      try {
        await onSubmitAttempt(record);
        setAttemptActive(false);
        setSelectedAnswers({});
        attemptStartRef.current = null;
      } finally {
        autoSubmittingRef.current = false;
      }
    },
    [
      attemptsUsed,
      examConfig.durationMinutes,
      examConfig.maxAttempts,
      examConfig.questions,
      maxExamPoints,
      onSubmitAttempt,
      secondsLeft,
      selectedAnswers,
    ]
  );

  // Live countdown timer when an attempt is active
  useEffect(() => {
    if (!attemptActive) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void buildAndSubmitAttempt(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [attemptActive, buildAndSubmitAttempt]);

  const handleStartAttempt = () => {
    if (!examConfig.isActive || attemptsRemaining <= 0) return;
    setSelectedAnswers({});
    setSecondsLeft(examConfig.durationMinutes * 60);
    attemptStartRef.current = Date.now();
    autoSubmittingRef.current = false;
    setAttemptActive(true);
  };

  // ============================================================================
  // 1. STUDENT LOCKED VIEW WHEN EXAM IS INACTIVE (!canEdit && !examConfig.isActive)
  // ============================================================================
  if (!canEdit && !examConfig.isActive) {
    return (
      <div className="p-6 sm:p-8 text-center space-y-3 bg-slate-50/70">
        <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-800 mx-auto flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h4 className="text-base font-bold text-blue-950">
          Este examen no está activo actualmente
        </h4>
        <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
          El contenido y las preguntas de este examen no se pueden visualizar hasta que el docente lo habilite.
        </p>
      </div>
    );
  }

  const allQuestionsAnswered =
    examConfig.questions.length > 0 &&
    examConfig.questions.every((q) => typeof selectedAnswers[q.id] === 'number');

  return (
    <div className="p-5 space-y-5">
      {/* Top Status & Parameters Bar */}
      <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 font-bold ${
              examConfig.isActive ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {examConfig.isActive ? (
              <Eye className="w-4 h-4 text-emerald-600" />
            ) : (
              <Lock className="w-4 h-4 text-amber-600" />
            )}
            <span>
              {examConfig.isActive
                ? 'Examen activo'
                : 'Examen inactivo (oculto para estudiantes)'}
            </span>
          </span>

          <span className="text-slate-300">·</span>

          <span className="inline-flex items-center gap-1 font-semibold text-blue-950">
            <Clock className="w-3.5 h-3.5 text-sky-600" />
            <span>Tiempo: {examConfig.durationMinutes} min</span>
          </span>

          <span className="text-slate-300">·</span>

          <span className="font-semibold text-blue-950">
            {canEdit
              ? `Intentos permitidos: ${examConfig.maxAttempts}`
              : `Intentos: ${attemptsUsed} de ${examConfig.maxAttempts} (${attemptsRemaining} disponible${
                  attemptsRemaining === 1 ? '' : 's'
                })`}
          </span>

          <span className="text-slate-300">·</span>

          <span className="inline-flex items-center gap-1 font-semibold text-blue-950">
            <Trophy className="w-3.5 h-3.5 text-amber-600" />
            <span>
              {examConfig.questions.length}{' '}
              {examConfig.questions.length === 1 ? 'pregunta' : 'preguntas'} ({maxExamPoints} pts)
            </span>
          </span>

          {bestEarnedPoints !== null && (
            <>
              <span className="text-slate-300">·</span>
              <span className="font-bold text-emerald-700">
                Mejor calificación: {bestEarnedPoints} / {maxExamPoints} pts
              </span>
            </>
          )}
        </div>

        {/* Teacher 1-Click Activate / Deactivate Button */}
        {canEdit && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void onToggleActive(!examConfig.isActive)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
              examConfig.isActive
                ? 'border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            {examConfig.isActive ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Desactivar examen</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Activar examen para estudiantes</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* ============================================================================
          TEACHER PREVIEW & STUDENT ATTEMPTS TABLE (canEdit === true)
         ============================================================================ */}
      {canEdit ? (
        <div className="space-y-5">
          {panel.content && (
            <ExpandableBox maxHeight={260}>
              <WordRichContentView content={panel.content} />
            </ExpandableBox>
          )}

          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Preguntas configuradas y calificación por pregunta ({examConfig.questions.length})
            </h4>

            {examConfig.questions.length === 0 ? (
              <p className="text-xs text-slate-500">
                Este examen aún no tiene preguntas configuradas. Presiona «Editar» para añadir preguntas.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {examConfig.questions.map((q, qIdx) => (
                  <div key={q.id || qIdx} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-blue-950">
                        {qIdx + 1}. {q.question}
                      </p>
                      <span className="text-xs font-mono font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded">
                        Valor: {q.points} pts
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctIndex;
                        return (
                          <div
                            key={optIdx}
                            className={`px-3 py-1.5 rounded border flex items-center justify-between gap-2 ${
                              isCorrect
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold'
                                : 'border-slate-200 bg-slate-50/60 text-slate-700'
                            }`}
                          >
                            <span>
                              {optIdx + 1}. {opt}
                            </span>
                            {isCorrect && (
                              <span className="text-[11px] font-bold text-emerald-700">
                                Correcta
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* All Student Exam Attempts (Teacher View) */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Intentos y calificaciones de estudiantes ({parsedAttempts.length})
            </h4>
            {parsedAttempts.length === 0 ? (
              <p className="text-xs text-slate-500">
                Ningún estudiante ha presentado intentos en este examen todavía.
              </p>
            ) : (
              <ExpandableBox maxHeight={340}>
                <div className="divide-y divide-slate-200 border-t border-slate-200">
                  {parsedAttempts.map(({ entry, record }) => (
                    <div key={entry.id} className="py-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs">
                          <span className="font-bold text-blue-950">{entry.authorName}</span>{' '}
                          <span className="font-mono text-slate-500">· CC {entry.authorCedula}</span>{' '}
                          <span className="text-slate-300">·</span>{' '}
                          <span className="font-semibold text-sky-700">
                            Intento #{record.attemptNumber} de {record.maxAttempts}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs">
                          {typeof record.timeUsedSeconds === 'number' && (
                            <span className="font-mono text-slate-500">
                              Tiempo: {formatSecondsMmSs(record.timeUsedSeconds)}
                              {record.timedOut ? ' (Tiempo agotado)' : ''}
                            </span>
                          )}
                          <span className="font-bold text-blue-950">
                            Calificación: {record.earnedPoints} / {record.maxPoints} pts
                          </span>
                          <button
                            type="button"
                            onClick={() => void onDeleteAttemptEntry(entry)}
                            title="Eliminar este intento para habilitarle una nueva oportunidad al estudiante"
                            className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reiniciar intento</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-[11px]">
                        {record.questionGrades.map((qg, idx) => (
                          <span
                            key={qg.questionId || idx}
                            className={`px-2 py-0.5 rounded border font-mono font-semibold ${
                              qg.isCorrect
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-red-300 bg-red-50 text-red-900'
                            }`}
                          >
                            P{idx + 1}: {qg.earnedPoints}/{qg.maxPoints} pts
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </ExpandableBox>
            )}
          </div>
        </div>
      ) : (
        /* ============================================================================
            STUDENT VIEW WHEN EXAM IS ACTIVE (!canEdit && examConfig.isActive)
           ============================================================================ */
        <div className="space-y-5">
          {!attemptActive ? (
            /* Gate before starting an attempt: questions remain hidden unless an attempt is started */
            attemptsRemaining > 0 ? (
              <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-4">
                {panel.content && (
                  <div className="pb-3 border-b border-slate-200">
                    <WordRichContentView content={panel.content} />
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-blue-950">
                      Listo para presentar el Intento #{attemptsUsed + 1} de{' '}
                      {examConfig.maxAttempts}
                    </p>
                    <p className="text-xs text-slate-600">
                      Las preguntas se visualizarán al iniciar el intento. Contarás con{' '}
                      <strong className="text-blue-950">
                        {examConfig.durationMinutes} minutos
                      </strong>{' '}
                      y cada pregunta mostrará su calificación individual.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartAttempt}
                    className="min-h-[42px] px-5 py-2.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-colors"
                  >
                    <Play className="w-4 h-4 text-sky-300" />
                    <span>
                      Iniciar intento #{attemptsUsed + 1} ({examConfig.durationMinutes} min)
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-5 rounded-xl border border-amber-200 bg-amber-50/60 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-amber-950">
                    Has utilizado todos tus intentos permitidos ({attemptsUsed} de{' '}
                    {examConfig.maxAttempts})
                  </p>
                  <p className="text-xs text-amber-900/90">
                    Ya no puedes abrir un nuevo intento en este examen. A continuación puedes consultar la calificación obtenida por cada pregunta en tus intentos realizados.
                  </p>
                </div>
              </div>
            )
          ) : (
            /* ACTIVE TIMED ATTEMPT IN PROGRESS */
            <div className="space-y-5">
              {/* Sticky Countdown Timer Header */}
              <div
                className={`sticky top-2 z-10 p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                  secondsLeft <= 60
                    ? 'bg-red-950 text-white border-red-700'
                    : secondsLeft <= 180
                    ? 'bg-amber-950 text-white border-amber-700'
                    : 'bg-blue-950 text-white border-blue-800'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Clock
                    className={`w-4 h-4 ${
                      secondsLeft <= 60 ? 'text-red-300 animate-pulse' : 'text-sky-300'
                    }`}
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-blue-200">
                      Intento #{attemptsUsed + 1} de {examConfig.maxAttempts} · Tiempo restante:
                    </span>{' '}
                    <span className="font-mono text-base font-extrabold tracking-wider">
                      {formatSecondsMmSs(secondsLeft)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void buildAndSubmitAttempt(false)}
                  className="min-h-[36px] px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-blue-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Finalizar y calificar intento</span>
                </button>
              </div>

              {panel.content && (
                <div className="pb-3 border-b border-slate-200">
                  <WordRichContentView content={panel.content} />
                </div>
              )}

              {/* Exam Questions with Individual Points */}
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {examConfig.questions.map((q, qIdx) => {
                  const pickedOption = selectedAnswers[q.id];
                  return (
                    <div key={q.id || qIdx} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-sm sm:text-base font-bold text-blue-950">
                          Pregunta {qIdx + 1}. {q.question}
                        </p>
                        <span className="text-xs font-mono font-bold text-blue-950 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded shrink-0">
                          Calificación: {q.points} pts
                        </span>
                      </div>

                      <div className="space-y-2">
                        {q.options.map((option, optIdx) => {
                          const isSelected = pickedOption === optIdx;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() =>
                                setSelectedAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: optIdx,
                                }))
                              }
                              className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'border-blue-950 bg-blue-950 text-white font-semibold'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400'
                              }`}
                            >
                              <span>
                                {optIdx + 1}. {option}
                              </span>
                              {isSelected && (
                                <span className="text-[11px] font-bold text-sky-300">
                                  Seleccionada
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-500">
                  {allQuestionsAnswered
                    ? 'Todas las preguntas han sido respondidas.'
                    : 'Responde todas las preguntas antes de que finalice el tiempo.'}
                </span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void buildAndSubmitAttempt(false)}
                  className="min-h-[40px] px-5 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 text-sky-300" />
                  )}
                  <span>Enviar examen y ver calificación por pregunta</span>
                </button>
              </div>
            </div>
          )}

          {/* Student Attempt History with Per-Question Grade Breakdown */}
          {ownAttempts.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Resultados de tus intentos y calificación por pregunta ({ownAttempts.length} de{' '}
                {examConfig.maxAttempts})
              </h4>

              <div className="space-y-4">
                {ownAttempts.map(({ entry, record }) => (
                  <div
                    key={entry.id}
                    className="border border-slate-200 rounded-xl overflow-hidden bg-white"
                  >
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-blue-950">
                          Intento #{record.attemptNumber} de {examConfig.maxAttempts}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500">
                          {formatIsoDate(record.submittedAtIso, entry.createdAt)}
                        </span>
                        {typeof record.timeUsedSeconds === 'number' && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-slate-600">
                              Tiempo empleado: {formatSecondsMmSs(record.timeUsedSeconds)}
                              {record.timedOut ? ' (Enviado por límite de tiempo)' : ''}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="text-xs font-extrabold text-blue-950 bg-white px-3 py-1 rounded border border-slate-200">
                        Calificación total: {record.earnedPoints} / {record.maxPoints} pts
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 px-4">
                      {record.questionGrades.map((qg, qIdx) => (
                        <div
                          key={qg.questionId || qIdx}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-blue-950">
                              Pregunta {qIdx + 1}: {qg.questionText}
                            </p>
                            <p className="text-xs text-slate-600">
                              Tu respuesta:{' '}
                              <span className="font-semibold text-slate-800">
                                {qg.selectedOptionText}
                              </span>
                            </p>
                          </div>

                          <div className="shrink-0 flex items-center gap-1.5">
                            {qg.isCorrect ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold font-mono">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>
                                  +{qg.earnedPoints} / {qg.maxPoints} pts
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-50 border border-red-200 text-red-800 text-xs font-bold font-mono">
                                <XCircle className="w-3.5 h-3.5 text-red-600" />
                                <span>
                                  0 / {qg.maxPoints} pts
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
