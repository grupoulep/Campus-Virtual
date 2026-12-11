import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  Printer,
} from 'lucide-react';
import {
  listCourseLessons,
  markLessonCompleted,
} from '../campus/firestoreCampus';
import {
  listTestCourseLessons,
  markTestLessonCompleted,
} from '../campus/testMode';
import type {
  CampusCourse,
  CampusEnrollment,
  CampusLesson,
  CampusUserProfile,
} from '../campus/types';
import ExpandableBox from './ExpandableBox';

interface CampusCourseViewProps {
  course: CampusCourse;
  profile: CampusUserProfile;
  enrollment: CampusEnrollment | null;
  isTestMode?: boolean;
  onBack: () => void;
  onEnrollmentUpdated: (enrollment: CampusEnrollment) => void;
}

export default function CampusCourseView({
  course,
  profile,
  enrollment,
  isTestMode = false,
  onBack,
  onEnrollmentUpdated,
}: CampusCourseViewProps) {
  const [lessons, setLessons] = useState<CampusLesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(Boolean(enrollment));
  const [activeLessonId, setActiveLessonId] = useState<string>('');
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(null);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);

  useEffect(() => {
    if (!enrollment) {
      setLessons([]);
      setLoadingLessons(false);
      return;
    }

    let active = true;
    setLoadingLessons(true);
    if (isTestMode) {
      const loaded = listTestCourseLessons(course.id);
      setLessons(loaded);
      if (loaded.length > 0) {
        setActiveLessonId(loaded[0].id);
      }
      setLoadingLessons(false);
      return () => {
        active = false;
      };
    }

    listCourseLessons(course.id)
      .then((loaded) => {
        if (!active) return;
        setLessons(loaded);
        if (loaded.length > 0) {
          setActiveLessonId(loaded[0].id);
        }
      })
      .finally(() => {
        if (active) setLoadingLessons(false);
      });
    return () => {
      active = false;
    };
  }, [course.id, enrollment, isTestMode]);

  // Reset quiz selection when changing lesson
  useEffect(() => {
    setSelectedQuizOption(null);
    setQuizSubmitted(false);
  }, [activeLessonId]);

  const activeLessonIndex = useMemo(
    () => lessons.findIndex((l) => l.id === activeLessonId),
    [lessons, activeLessonId]
  );

  const activeLesson = activeLessonIndex >= 0 ? lessons[activeLessonIndex] : lessons[0] ?? null;

  const completedSet = useMemo(
    () => new Set(enrollment?.completedLessonIds ?? []),
    [enrollment]
  );

  const handleCompleteLesson = async (lessonId: string) => {
    if (!enrollment || completingId) return;
    setCompletingId(lessonId);
    try {
      const totalLessons = Math.max(lessons.length, course.lessonCount, 1);
      const updated = isTestMode
        ? markTestLessonCompleted({
            enrollment,
            lessonId,
            totalLessons,
          })
        : await markLessonCompleted({
            enrollment,
            lessonId,
            totalLessons,
          });
      onEnrollmentUpdated(updated);
    } finally {
      setCompletingId(null);
    }
  };

  const hasQuiz =
    Boolean(activeLesson?.quizQuestion) &&
    (activeLesson?.quizOptions.length ?? 0) >= 2 &&
    (activeLesson?.quizCorrectIndex ?? -1) >= 0;

  const isQuizCorrect =
    hasQuiz && quizSubmitted && selectedQuizOption === activeLesson?.quizCorrectIndex;

  return (
    <div className="space-y-6">
      {/* Top Return Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[40px] px-3 py-1.5 rounded-lg text-sm font-semibold text-blue-950 hover:bg-slate-200/70 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-sky-600" />
          <span>Volver a Curso</span>
        </button>

        {enrollment && (
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span>
              Avance:{' '}
              <strong className="font-mono tabular-nums text-blue-950">
                {enrollment.progressPercent}%
              </strong>
            </span>
            {enrollment.status === 'completed' && (
              <button
                type="button"
                onClick={() => setShowCertificate((prev) => !prev)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Award className="w-4 h-4" />
                <span>{showCertificate ? 'Ocultar constancia' : 'Ver constancia'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Completion Certificate Panel */}
      {enrollment?.status === 'completed' && showCertificate && (
        <div className="bg-white rounded-2xl border-2 border-sky-300 p-7 sm:p-10 text-center space-y-4">
          <p className="text-xs font-semibold text-sky-700 tracking-wide">
            Fundación ULEP · Campus Virtual
          </p>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-blue-950 tracking-tight">
            Constancia de Finalización
          </h3>
          <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
            Se hace constar que{' '}
            <strong className="font-bold text-blue-950">{profile.displayName}</strong>{' '}
            (C.C. <span className="font-mono tabular-nums">{profile.cedula}</span>) ha completado
            satisfactoriamente el 100% de las lecciones del programa:
          </p>
          <p className="text-lg sm:text-xl font-bold text-sky-700">{course.title}</p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Duración: {course.duration} · Docente: {course.instructorName} · Matrícula:{' '}
            {enrollment.paymentReference}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-sky-300" />
              <span>Imprimir o guardar PDF</span>
            </button>
          </div>
        </div>
      )}

      {/* NON-ENROLLED: Access Restricted Notice (no student self-enrollment) */}
      {!enrollment ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-xl mx-auto space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-blue-950 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-sky-600" />
          </div>
          <h2 className="text-xl font-extrabold text-blue-950 tracking-tight">
            Acceso restringido a estudiantes matriculados
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            No es posible ingresar ni inscribirse a{' '}
            <strong className="text-blue-950">{course.title}</strong> desde el panel de estudiante.
            La matrícula se asigna directamente desde el panel del profesor o la administración.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-sky-300" />
              <span>Volver a Curso</span>
            </button>
          </div>
        </div>
      ) : (
        /* ENROLLED: Two-Zone Interactive Classroom */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left / Main Stage: Active Lesson */}
          <div className="lg:col-span-8 space-y-5">
            {loadingLessons ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 flex items-center justify-center gap-3 text-sm text-slate-600">
                <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
                <span>Cargando aula virtual...</span>
              </div>
            ) : !activeLesson ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                <BookOpen className="w-8 h-8 text-sky-600 mx-auto mb-3" />
                <h3 className="text-base font-bold text-blue-950">
                  Este curso aún no tiene lecciones cargadas
                </h3>
                <p className="text-sm text-slate-600 mt-1">
                  Cuando el docente publique el contenido de los módulos aparecerá aquí.
                </p>
              </div>
            ) : (
              <article className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
                <div className="border-b border-slate-200 pb-5">
                  <p className="text-xs font-semibold text-sky-700">
                    {activeLesson.moduleTitle} · Lección{' '}
                    <span className="font-mono tabular-nums">{activeLesson.order}</span> ·{' '}
                    <span className="font-mono tabular-nums">{activeLesson.durationMinutes} min</span>
                  </p>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-blue-950 tracking-tight mt-1.5 text-balance">
                    {activeLesson.title}
                  </h2>
                </div>

                {activeLesson.videoUrl && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-blue-950">
                        Recurso multimedia complementario
                      </p>
                      <p className="text-xs text-slate-500 truncate max-w-md mt-0.5">
                        {activeLesson.videoUrl}
                      </p>
                    </div>
                    <a
                      href={activeLesson.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Abrir recurso</span>
                      <ExternalLink className="w-3.5 h-3.5 text-sky-300" />
                    </a>
                  </div>
                )}

                <ExpandableBox
                  maxHeight={300}
                  className="rounded-xl border border-slate-100 overflow-hidden"
                >
                  <div className="text-sm sm:text-[15px] text-slate-700 leading-relaxed whitespace-pre-line max-w-[72ch] p-1">
                    {activeLesson.content}
                  </div>
                </ExpandableBox>

                {/* Built-in Comprehension Check Quiz */}
                {hasQuiz && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-sky-700">
                        Autoevaluación de comprensión
                      </p>
                      <h3 className="text-sm sm:text-base font-bold text-blue-950 mt-1">
                        {activeLesson.quizQuestion}
                      </h3>
                    </div>

                    <div className="space-y-2">
                      {activeLesson.quizOptions.map((option, idx) => {
                        const isSelected = selectedQuizOption === idx;
                        const isCorrectOpt = idx === activeLesson.quizCorrectIndex;
                        let borderStyle = 'border-slate-200 bg-white hover:border-sky-300';
                        if (quizSubmitted && isSelected && isCorrectOpt) {
                          borderStyle = 'border-emerald-500 bg-emerald-50';
                        } else if (quizSubmitted && isSelected && !isCorrectOpt) {
                          borderStyle = 'border-red-400 bg-red-50';
                        } else if (isSelected) {
                          borderStyle = 'border-sky-500 bg-sky-50/70';
                        }
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setSelectedQuizOption(idx);
                              setQuizSubmitted(false);
                            }}
                            className={`w-full text-left px-4 py-3 rounded-lg border text-sm text-slate-800 transition-colors cursor-pointer ${borderStyle}`}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        disabled={selectedQuizOption === null}
                        onClick={() => setQuizSubmitted(true)}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Verificar respuesta
                      </button>

                      {quizSubmitted && (
                        <p
                          className={`text-xs font-semibold ${
                            isQuizCorrect ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {isQuizCorrect
                            ? 'Respuesta correcta. Puedes continuar con tu avance.'
                            : 'Respuesta incorrecta. Revisa la lectura e intenta nuevamente.'}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Lesson Footer Navigation & Completion */}
                <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={activeLessonIndex <= 0}
                      onClick={() => setActiveLessonId(lessons[activeLessonIndex - 1].id)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Anterior</span>
                    </button>
                    <button
                      type="button"
                      disabled={activeLessonIndex < 0 || activeLessonIndex >= lessons.length - 1}
                      onClick={() => setActiveLessonId(lessons[activeLessonIndex + 1].id)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                    >
                      <span>Siguiente</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {completedSet.has(activeLesson.id) ? (
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Lección completada</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={completingId === activeLesson.id || enrollment.status === 'completed'}
                      onClick={() => void handleCompleteLesson(activeLesson.id)}
                      className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {completingId === activeLesson.id ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Guardando avance...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Marcar como completada</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </article>
            )}
          </div>

          {/* Right Deck: Curriculum Progress & Lesson Switcher */}
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-5 lg:sticky lg:top-20">
            <div>
              <p className="text-xs font-semibold text-sky-700">{course.category}</p>
              <h3 className="text-base font-bold text-blue-950 mt-0.5 leading-snug">
                {course.title}
              </h3>
              <p className="text-xs text-slate-500 mt-1">Docente: {course.instructorName}</p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-600 font-mono tabular-nums">
                  {enrollment.completedLessonIds.length} de {lessons.length} lecciones
                </span>
                <span className="font-mono tabular-nums font-bold text-blue-950">
                  {enrollment.progressPercent}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    enrollment.status === 'completed' ? 'bg-emerald-600' : 'bg-sky-600'
                  }`}
                  style={{ width: `${enrollment.progressPercent}%` }}
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold text-slate-500 mb-2.5">Temario del curso</p>
              <ExpandableBox maxHeight={280}>
                <ul className="space-y-1.5">
                  {lessons.map((lesson) => {
                    const isCurrent = lesson.id === activeLesson?.id;
                    const isDone = completedSet.has(lesson.id);
                    return (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => setActiveLessonId(lesson.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex items-start gap-2.5 cursor-pointer ${
                            isCurrent
                              ? 'bg-sky-50 border-sky-300 text-blue-950'
                              : 'bg-white border-transparent hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold leading-snug">
                              {lesson.order}. {lesson.title}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1 font-mono tabular-nums">
                              <Clock className="w-3 h-3" />
                              {lesson.durationMinutes} min
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </ExpandableBox>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
