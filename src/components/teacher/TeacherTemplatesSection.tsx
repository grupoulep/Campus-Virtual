import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  Loader2,
  Plus,
  Rocket,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CourseFormPayload, LessonFormPayload } from '../../campus/firestoreCampus';
import {
  CAMPUS_COVER_OPTIONS,
  COURSE_CATEGORIES,
  COURSE_LEVELS,
  type AuditTargetType,
  type CampusCourse,
  type CampusLesson,
  type CampusUserProfile,
  type CourseCategory,
  type CourseLevel,
} from '../../campus/types';
import CoursePhasesWorkspace from '../CoursePhasesWorkspace';
import ExpandableBox from '../ExpandableBox';
import WordRichEditor from '../WordRichEditor';

interface TeacherTemplatesSectionProps {
  templates: CampusCourse[];
  actorProfile: CampusUserProfile;
  defaultInstructorName: string;
  isTestMode: boolean;
  busy: boolean;
  loadLessons: (courseId: string) => Promise<CampusLesson[]>;
  onCreateTemplate: (payload: CourseFormPayload, firstLesson?: LessonFormPayload) => Promise<void>;
  onUpdateTemplate: (course: CampusCourse, payload: CourseFormPayload) => Promise<void>;
  onDeleteTemplate: (course: CampusCourse) => Promise<void>;
  onAddLesson: (course: CampusCourse, payload: LessonFormPayload) => Promise<void>;
  onDeleteLesson: (course: CampusCourse, lesson: CampusLesson) => Promise<void>;
  onPublishTemplate: (params: {
    template: CampusCourse;
    startDate: string;
    endDate: string;
  }) => Promise<void>;
  onAudit: (entry: {
    action: string;
    targetType: AuditTargetType;
    targetName: string;
    details: string;
  }) => Promise<void>;
}

function defaultNewTemplate(instructorName: string): CourseFormPayload {
  return {
    title: '',
    category: 'Tecnología',
    level: 'Básico',
    duration: '20 horas',
    instructorName,
    priceLabel: 'Beca ULEP',
    summary: '',
    description: '',
    coverImage: CAMPUS_COVER_OPTIONS[0].path,
    isPublished: false,
    startDate: '',
    endDate: '',
  };
}

export default function TeacherTemplatesSection({
  templates,
  actorProfile,
  defaultInstructorName,
  isTestMode,
  busy,
  loadLessons,
  onCreateTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onAddLesson,
  onDeleteLesson,
  onPublishTemplate,
  onAudit,
}: TeacherTemplatesSectionProps) {
  const [enteredTemplateId, setEnteredTemplateId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newForm, setNewForm] = useState<CourseFormPayload>(() =>
    defaultNewTemplate(defaultInstructorName)
  );
  const [firstLessonTitle, setFirstLessonTitle] = useState('');
  const [firstLessonModule, setFirstLessonModule] = useState('Módulo 1 · Introducción');
  const [firstLessonContent, setFirstLessonContent] = useState('');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<CourseFormPayload | null>(null);
  const [lessons, setLessons] = useState<CampusLesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(false);

  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonModule, setNewLessonModule] = useState('Módulo 1');
  const [newLessonDuration, setNewLessonDuration] = useState(30);
  const [newLessonContent, setNewLessonContent] = useState('');

  const [publishStartDate, setPublishStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [publishEndDate, setPublishEndDate] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const enteredTemplate = useMemo(
    () => templates.find((t) => t.id === enteredTemplateId) ?? null,
    [templates, enteredTemplateId]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.level.toLowerCase().includes(q) ||
        t.instructorName.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q)
    );
  }, [templates, searchQuery]);

  const openTemplatePanel = async (template: CampusCourse) => {
    if (expandedId === template.id) {
      setExpandedId(null);
      setEditDraft(null);
      setLessons([]);
      return;
    }
    setExpandedId(template.id);
    setEditDraft({
      title: template.title,
      category: template.category,
      level: template.level,
      duration: template.duration,
      instructorName: template.instructorName,
      priceLabel: template.priceLabel,
      summary: template.summary,
      description: template.description,
      coverImage: template.coverImage,
      isPublished: false,
      startDate: '',
      endDate: '',
    });
    setLoadingLessons(true);
    try {
      const loaded = await loadLessons(template.id);
      setLessons(loaded);
    } finally {
      setLoadingLessons(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const initialLesson: LessonFormPayload | undefined = firstLessonTitle.trim()
      ? {
          order: 1,
          moduleTitle: firstLessonModule.trim() || 'Módulo 1 · Introducción',
          title: firstLessonTitle.trim(),
          durationMinutes: 30,
          content: firstLessonContent.trim() || 'Contenido inicial de la plantilla.',
          videoUrl: '',
          quizQuestion: '',
          quizOptions: [],
          quizCorrectIndex: -1,
        }
      : undefined;

    await onCreateTemplate({ ...newForm, isPublished: false }, initialLesson);
    setNewForm(defaultNewTemplate(defaultInstructorName));
    setFirstLessonTitle('');
    setFirstLessonContent('');
    setShowCreateForm(false);
  };

  const refreshExpandedLessons = async (courseId: string) => {
    const loaded = await loadLessons(courseId);
    setLessons(loaded);
  };

  if (enteredTemplate) {
    return (
      <CoursePhasesWorkspace
        course={enteredTemplate}
        profile={actorProfile}
        canEdit={true}
        isTestMode={isTestMode}
        onBack={() => setEnteredTemplateId(null)}
        onCourseUpdated={async (course, payload) => {
          await onUpdateTemplate(course, { ...payload, isPublished: false });
        }}
        onDeleteCourse={onDeleteTemplate}
        onAudit={onAudit}
      />
    );
  }

  const isFullScreenEdit = showCreateForm || expandedId !== null;

  return (
    <div
      className={
        isFullScreenEdit
          ? 'fixed inset-0 z-50 bg-white overflow-y-auto px-4 sm:px-8 py-5'
          : ''
      }
    >
      <div className="space-y-6 w-full">
      {/* Header + Create button */}
      <div
        className={`pb-4 border-b flex flex-wrap items-center justify-between gap-3 ${
          isFullScreenEdit ? 'sticky top-0 z-20 bg-white pt-1 border-sky-300' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <FileText className="w-5 h-5 text-sky-600" />
          <div>
            <h2 className="text-base font-bold text-blue-950">Plantillas de cursos</h2>
            <p className="text-xs text-slate-500">
              Crea estructuras reutilizables con sus lecciones y publícalas después como cursos activos.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar plantilla, categoría o docente..."
              className="w-full min-h-[40px] pl-9 pr-8 rounded-lg border border-slate-300 text-xs text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda de plantillas"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-sky-300" />
            <span>{showCreateForm ? 'Cerrar formulario' : 'Nueva plantilla'}</span>
          </button>
        </div>
      </div>

      {/* Inline Create Template Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="pb-6 border-b border-slate-200 space-y-4"
        >
          <h3 className="text-sm font-bold text-blue-950">Crear nueva plantilla de curso</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre de la plantilla *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={newForm.title}
                onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                placeholder="Ej. Plantilla · Análisis de Datos con Hojas de Cálculo"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría</label>
              <select
                value={newForm.category}
                onChange={(e) =>
                  setNewForm({ ...newForm, category: e.target.value as CourseCategory })
                }
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950"
              >
                {COURSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nivel</label>
              <select
                value={newForm.level}
                onChange={(e) => setNewForm({ ...newForm, level: e.target.value as CourseLevel })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950"
              >
                {COURSE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Duración *</label>
              <input
                type="text"
                required
                value={newForm.duration}
                onChange={(e) => setNewForm({ ...newForm, duration: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Docente responsable *
              </label>
              <input
                type="text"
                required
                value={newForm.instructorName}
                onChange={(e) => setNewForm({ ...newForm, instructorName: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Portada</label>
              <select
                value={newForm.coverImage}
                onChange={(e) => setNewForm({ ...newForm, coverImage: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950"
              >
                {CAMPUS_COVER_OPTIONS.map((opt) => (
                  <option key={opt.path} value={opt.path}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Modalidad / tarifa
              </label>
              <input
                type="text"
                required
                value={newForm.priceLabel}
                onChange={(e) => setNewForm({ ...newForm, priceLabel: e.target.value })}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Resumen corto
              </label>
              <input
                type="text"
                maxLength={320}
                value={newForm.summary}
                onChange={(e) => setNewForm({ ...newForm, summary: e.target.value })}
                placeholder="Breve descripción del objetivo de esta plantilla de curso..."
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Descripción completa
              </label>
              <WordRichEditor
                value={newForm.description}
                onChange={(html) => setNewForm({ ...newForm, description: html })}
                placeholder="Detalle de competencias, metodología y alcance de la plantilla..."
                minHeight={180}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <p className="text-xs font-bold text-blue-950">Primera lección inicial (opcional)</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={firstLessonModule}
                onChange={(e) => setFirstLessonModule(e.target.value)}
                placeholder="Nombre del módulo"
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs text-blue-950"
              />
              <input
                type="text"
                value={firstLessonTitle}
                onChange={(e) => setFirstLessonTitle(e.target.value)}
                placeholder="Título de la primera lección"
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs text-blue-950"
              />
              <div className="md:col-span-2">
                <WordRichEditor
                  value={firstLessonContent}
                  onChange={(html) => setFirstLessonContent(html)}
                  placeholder="Contenido base de la primera lección..."
                  minHeight={160}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[38px] px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Guardar plantilla</span>
            </button>
          </div>
        </form>
      )}

      {/* Templates list */}
      {filteredTemplates.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 border-b border-slate-200">
          {templates.length === 0
            ? 'No hay plantillas creadas todavía. Usa el botón «Nueva plantilla» para crear una.'
            : 'No se encontraron plantillas que coincidan con tu búsqueda.'}
        </div>
      ) : (
        <ExpandableBox
          maxHeight={460}
          forceExpanded={expandedId !== null}
          className="border-b border-slate-200"
        >
          <div className="divide-y divide-slate-200">
          {filteredTemplates.map((template) => {
            const isOpen = expandedId === template.id;
            return (
              <div key={template.id} className="bg-white">
                <div className="py-4 px-2 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void openTemplatePanel(template)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-sky-700">
                        Plantilla
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-sm font-bold text-blue-950 truncate">
                        {template.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {template.category} · {template.level} · {template.duration} ·{' '}
                      {template.lessonCount} lección{template.lessonCount === 1 ? '' : 'es'}
                    </p>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEnteredTemplateId(template.id)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-sky-300" />
                      <span>Configurar fases, paneles y exámenes</span>
                      <ArrowRight className="w-3.5 h-3.5 text-sky-300" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void openTemplatePanel(template)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-blue-950 flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{isOpen ? 'Cerrar ajustes' : 'Ajustes / Publicar'}</span>
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isOpen && editDraft && (
                  <div className="px-2 sm:px-4 pb-6 pt-4 bg-slate-50/40 border-t border-slate-200 space-y-6">
                    {/* Publish box */}
                    <div className="border-l-4 border-l-sky-600 pl-4 py-2 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-blue-950 flex items-center gap-1.5">
                          <Rocket className="w-4 h-4 text-sky-600" />
                          Publicar plantilla como curso activo
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Guarda los ajustes actuales en esta plantilla, la mantiene en Plantillas con la misma configuración y crea un nuevo curso activo con todas sus fases, paneles y exámenes.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-end gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Fecha inicio
                          </label>
                          <input
                            type="date"
                            value={publishStartDate}
                            onChange={(e) => setPublishStartDate(e.target.value)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-sky-300 bg-white text-xs text-blue-950"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Fecha cierre
                          </label>
                          <input
                            type="date"
                            value={publishEndDate}
                            onChange={(e) => setPublishEndDate(e.target.value)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-sky-300 bg-white text-xs text-blue-950"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            const updatedPayload: CourseFormPayload = {
                              ...editDraft,
                              isPublished: false,
                            };
                            await onUpdateTemplate(template, updatedPayload);
                            const syncedTemplate: CampusCourse = {
                              ...template,
                              title: updatedPayload.title,
                              category: updatedPayload.category,
                              level: updatedPayload.level,
                              duration: updatedPayload.duration,
                              instructorName: updatedPayload.instructorName,
                              priceLabel: updatedPayload.priceLabel,
                              summary: updatedPayload.summary,
                              description: updatedPayload.description,
                              coverImage: updatedPayload.coverImage,
                              isPublished: false,
                            };
                            await onPublishTemplate({
                              template: syncedTemplate,
                              startDate: publishStartDate,
                              endDate: publishEndDate,
                            });
                          }}
                          className="min-h-[36px] px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Rocket className="w-3.5 h-3.5" />
                          <span>Publicar ahora (manteniendo plantilla)</span>
                        </button>
                      </div>
                    </div>

                    {/* Edit template metadata */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await onUpdateTemplate(template, { ...editDraft, isPublished: false });
                      }}
                      className="pt-4 border-t border-slate-200 space-y-3"
                    >
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Ajustes de la plantilla (se conservan en Plantillas)
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Título
                          </label>
                          <input
                            type="text"
                            required
                            minLength={3}
                            value={editDraft.title}
                            onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Categoría
                          </label>
                          <select
                            value={editDraft.category}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                category: e.target.value as CourseCategory,
                              })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950"
                          >
                            {COURSE_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Nivel
                          </label>
                          <select
                            value={editDraft.level}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                level: e.target.value as CourseLevel,
                              })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950"
                          >
                            {COURSE_LEVELS.map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {lvl}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Duración
                          </label>
                          <input
                            type="text"
                            required
                            value={editDraft.duration}
                            onChange={(e) => setEditDraft({ ...editDraft, duration: e.target.value })}
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Docente responsable
                          </label>
                          <input
                            type="text"
                            required
                            value={editDraft.instructorName}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, instructorName: e.target.value })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Portada
                          </label>
                          <select
                            value={editDraft.coverImage}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, coverImage: e.target.value })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950"
                          >
                            {CAMPUS_COVER_OPTIONS.map((opt) => (
                              <option key={opt.path} value={opt.path}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Modalidad / tarifa
                          </label>
                          <input
                            type="text"
                            required
                            value={editDraft.priceLabel}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, priceLabel: e.target.value })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Resumen
                          </label>
                          <input
                            type="text"
                            maxLength={320}
                            value={editDraft.summary}
                            onChange={(e) => setEditDraft({ ...editDraft, summary: e.target.value })}
                            className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Descripción
                          </label>
                          <WordRichEditor
                            value={editDraft.description}
                            onChange={(html) =>
                              setEditDraft({ ...editDraft, description: html })
                            }
                            placeholder="Descripción detallada de la plantilla..."
                            minHeight={180}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        {confirmDeleteId === template.id ? (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-red-700">
                              ¿Eliminar esta plantilla?
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                await onDeleteTemplate(template);
                                setConfirmDeleteId(null);
                                setExpandedId(null);
                              }}
                              className="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              Sí, eliminar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-3 py-1 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(template.id)}
                            className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Eliminar plantilla</span>
                          </button>
                        )}

                        <button
                          type="submit"
                          disabled={busy}
                          className="min-h-[36px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Guardar cambios</span>
                        </button>
                      </div>
                    </form>

                    {/* Template lessons */}
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Lecciones base de la plantilla ({lessons.length})
                      </h4>

                      {loadingLessons ? (
                        <p className="text-xs text-slate-500 flex items-center gap-2 py-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Cargando lecciones...
                        </p>
                      ) : (
                        <ExpandableBox maxHeight={220} className="border-y border-slate-200">
                          <div className="divide-y divide-slate-200">
                            {lessons.map((lesson) => (
                              <div
                                key={lesson.id}
                                className="py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-sky-700">
                                    #{lesson.order} · {lesson.moduleTitle}
                                  </p>
                                  <p className="text-sm font-semibold text-blue-950 truncate">
                                    {lesson.title}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    await onDeleteLesson(template, lesson);
                                    await refreshExpandedLessons(template.id);
                                  }}
                                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                                  title="Eliminar lección"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </ExpandableBox>
                      )}

                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!newLessonTitle.trim()) return;
                          await onAddLesson(template, {
                            order: lessons.length + 1,
                            moduleTitle: newLessonModule.trim() || 'Módulo general',
                            title: newLessonTitle.trim(),
                            durationMinutes: Number(newLessonDuration) || 30,
                            content: newLessonContent.trim() || 'Contenido de la lección.',
                            videoUrl: '',
                            quizQuestion: '',
                            quizOptions: [],
                            quizCorrectIndex: -1,
                          });
                          setNewLessonTitle('');
                          setNewLessonContent('');
                          await refreshExpandedLessons(template.id);
                        }}
                        className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-2.5"
                      >
                        <input
                          type="text"
                          value={newLessonModule}
                          onChange={(e) => setNewLessonModule(e.target.value)}
                          placeholder="Módulo"
                          className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs text-blue-950"
                        />
                        <input
                          type="text"
                          required
                          value={newLessonTitle}
                          onChange={(e) => setNewLessonTitle(e.target.value)}
                          placeholder="Título de nueva lección *"
                          className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs text-blue-950"
                        />
                        <input
                          type="number"
                          min={5}
                          max={600}
                          value={newLessonDuration}
                          onChange={(e) => setNewLessonDuration(Number(e.target.value))}
                          placeholder="Minutos"
                          className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs text-blue-950"
                        />
                        <div className="md:col-span-3">
                          <WordRichEditor
                            value={newLessonContent}
                            onChange={(html) => setNewLessonContent(html)}
                            placeholder="Contenido de la lección..."
                            minHeight={160}
                          />
                        </div>
                        <div className="md:col-span-3 flex justify-end">
                          <button
                            type="submit"
                            disabled={busy || !newLessonTitle.trim()}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Agregar lección a plantilla</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          </div>
        </ExpandableBox>
      )}
      </div>
    </div>
  );
}
