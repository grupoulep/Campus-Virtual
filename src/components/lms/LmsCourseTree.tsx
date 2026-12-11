import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FolderOpen,
  FolderClosed,
  FileText,
  Video,
  Image as ImageIcon,
  Download,
  MessageSquare,
  ClipboardCheck,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Circle,
  Upload,
  Wrench,
  ChevronsUpDown,
  Minimize2,
  ExternalLink,
} from 'lucide-react';
import { useLms } from '../../lms/LmsContext';
import type {
  BlockType,
  Course,
  CourseBlock,
  CourseBlockNode,
  RubricCriterion,
  SubmissionType,
} from '../../lms/types';
import {
  buildCourseBlockTree,
  countNodeDescendants,
  createId,
  downloadGuideOrFile,
  formatShortDate,
  getAncestorSectionIds,
  getCourseSectionIds,
  isSafeAssetUrl,
  parseVideoEmbed,
} from '../../lms/utils';
import { withBase } from '../../security/paths';
import { LmsForumPanel } from './LmsForumPanel';

interface LmsCourseTreeProps {
  course: Course;
  canEdit: boolean;
  masterMode: boolean;
  onToggleMasterMode: (next: boolean) => void;
  focusBlockId?: string | null;
  onJumpToGradeActivity?: (activityId: string) => void;
}

const BLOCK_TYPE_META: Record<
  BlockType,
  { label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }
> = {
  section: { label: 'Sub-sección', shortLabel: 'Sub-sección', icon: FolderOpen },
  text: { label: 'Contenido de texto / lectura', shortLabel: 'Lectura', icon: FileText },
  video: { label: 'Video explicativo', shortLabel: 'Video', icon: Video },
  image: { label: 'Imagen / Infografía', shortLabel: 'Imagen', icon: ImageIcon },
  guide: { label: 'Guía descargable', shortLabel: 'Guía', icon: Download },
  forum: { label: 'Foro de discusión', shortLabel: 'Foro', icon: MessageSquare },
  activity: { label: 'Actividad evaluable', shortLabel: 'Actividad', icon: ClipboardCheck },
};

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB safe localStorage cap

function resolveDisplayImageUrl(rawUrl?: string): string | null {
  if (!rawUrl || !isSafeAssetUrl(rawUrl)) return null;
  if (rawUrl.startsWith('data:image/')) return rawUrl;
  return withBase(rawUrl);
}

interface BlockFormValues {
  type: BlockType;
  title: string;
  content_text: string;
  video_url: string;
  image_url: string;
  image_caption: string;
  guide_file_name: string;
  guide_file_type: string;
  guide_file_url: string;
  guide_download_content: string;
  forum_prompt: string;
  activity_instructions: string;
  due_date: string;
  submission_type: SubmissionType;
  max_score: string;
  weight_percent: string;
  rubric_criteria: RubricCriterion[];
}

function createInitialFormValues(
  type: BlockType,
  courseMaxScale: number,
  existing?: CourseBlock
): BlockFormValues {
  if (existing) {
    return {
      type: existing.type,
      title: existing.title,
      content_text: existing.content_text ?? '',
      video_url: existing.video_url ?? '',
      image_url: existing.image_url ?? '',
      image_caption: existing.image_caption ?? '',
      guide_file_name: existing.guide_file_name ?? '',
      guide_file_type: existing.guide_file_type ?? 'PDF',
      guide_file_url: existing.guide_file_url ?? '',
      guide_download_content: existing.guide_download_content ?? '',
      forum_prompt: existing.forum_prompt ?? '',
      activity_instructions: existing.activity_instructions ?? '',
      due_date: existing.due_date ?? '',
      submission_type: existing.submission_type ?? 'both',
      max_score: String(existing.max_score ?? courseMaxScale),
      weight_percent: String(existing.weight_percent ?? 20),
      rubric_criteria: existing.rubric_criteria ? [...existing.rubric_criteria] : [],
    };
  }
  return {
    type,
    title: '',
    content_text: '',
    video_url: '',
    image_url: '',
    image_caption: '',
    guide_file_name: type === 'guide' ? 'Guia_Estudio_Modulo.txt' : '',
    guide_file_type: 'TXT / PDF',
    guide_file_url: '',
    guide_download_content: '',
    forum_prompt: '',
    activity_instructions: '',
    due_date: '2026-12-20',
    submission_type: 'both',
    max_score: String(courseMaxScale),
    weight_percent: '20',
    rubric_criteria:
      type === 'activity'
        ? [{ id: createId('rub'), label: 'Cumplimiento de requisitos técnicos', max_points: courseMaxScale }]
        : [],
  };
}

interface BlockInlineEditorProps {
  mode: 'create' | 'edit';
  initialType: BlockType;
  courseMaxScale: number;
  existingBlock?: CourseBlock;
  onCancel: () => void;
  onSubmit: (values: BlockFormValues) => void;
}

const BlockInlineEditor: React.FC<BlockInlineEditorProps> = ({
  mode,
  initialType,
  courseMaxScale,
  existingBlock,
  onCancel,
  onSubmit,
}) => {
  const [form, setForm] = useState<BlockFormValues>(() =>
    createInitialFormValues(initialType, courseMaxScale, existingBlock)
  );
  const [uploadError, setUploadError] = useState('');
  const [newCritLabel, setNewCritLabel] = useState('');
  const [newCritPoints, setNewCritPoints] = useState('1.0');

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Selecciona un archivo de imagen válido (PNG, JPG, WEBP).');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('La imagen supera el límite de 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, image_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGuideFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('El archivo supera el límite de 2 MB para almacenamiento local.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const ext = file.name.split('.').pop()?.toUpperCase() || 'ARCHIVO';
        setForm((prev) => ({
          ...prev,
          guide_file_name: file.name,
          guide_file_type: ext,
          guide_file_url: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddCriterion = () => {
    if (!newCritLabel.trim()) return;
    const pts = Math.max(0.1, Number(newCritPoints) || 1);
    setForm((prev) => ({
      ...prev,
      rubric_criteria: [
        ...prev.rubric_criteria,
        { id: createId('rub'), label: newCritLabel.trim(), max_points: pts },
      ],
    }));
    setNewCritLabel('');
    setNewCritPoints('1.0');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    onSubmit(form);
  };

  const TypeIcon = BLOCK_TYPE_META[form.type].icon;

  return (
    <form
      onSubmit={handleSubmit}
      className="border border-[#002D56]/30 bg-slate-50/90 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#002D56] uppercase tracking-wider">
          <TypeIcon className="h-4 w-4" />
          <span>
            {mode === 'create'
              ? `Nuevo elemento: ${BLOCK_TYPE_META[form.type].label}`
              : `Editar: ${BLOCK_TYPE_META[form.type].label}`}
          </span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          Cancelar
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Título del elemento *
          </label>
          <input
            type="text"
            required
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder={
              form.type === 'section'
                ? 'Ej. Sub-bloque 1.2: Arquitectura de Componentes'
                : 'Título descriptivo del recurso o actividad'
            }
            className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
          />
        </div>

        {(form.type === 'section' || form.type === 'text' || form.type === 'video' || form.type === 'guide') && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {form.type === 'text' ? 'Contenido de lectura' : 'Descripción / notas'}
            </label>
            <textarea
              rows={form.type === 'text' ? 4 : 2}
              value={form.content_text}
              onChange={(e) => setForm((p) => ({ ...p, content_text: e.target.value }))}
              placeholder="Escribe el contenido o explicación estructurada..."
              className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
            />
          </div>
        )}

        {form.type === 'video' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              URL del video (YouTube, Vimeo o archivo .mp4) *
            </label>
            <input
              type="url"
              required
              value={form.video_url}
              onChange={(e) => setForm((p) => ({ ...p, video_url: e.target.value }))}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
            />
          </div>
        )}

        {form.type === 'image' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                URL de imagen o cargar archivo local
              </label>
              <input
                type="text"
                value={form.image_url}
                onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))}
                placeholder="/assets/media/curso-herramientas-digitales.jpg o https://..."
                className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none mb-2"
              />
              <label className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                Subir imagen (máx. 2 MB)
                <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
              </label>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pie de foto / descripción visual
              </label>
              <textarea
                rows={3}
                value={form.image_caption}
                onChange={(e) => setForm((p) => ({ ...p, image_caption: e.target.value }))}
                placeholder="Texto explicativo debajo de la infografía..."
                className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
          </div>
        )}

        {form.type === 'guide' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nombre del archivo *
                </label>
                <input
                  type="text"
                  required
                  value={form.guide_file_name}
                  onChange={(e) => setForm((p) => ({ ...p, guide_file_name: e.target.value }))}
                  placeholder="Guia_Estudio.pdf"
                  className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Formato
                </label>
                <input
                  type="text"
                  value={form.guide_file_type}
                  onChange={(e) => setForm((p) => ({ ...p, guide_file_type: e.target.value }))}
                  placeholder="PDF / DOCX / SQL"
                  className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
              </div>
              <div className="flex flex-col justify-end">
                <label className="inline-flex items-center justify-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Adjuntar archivo real (máx. 2 MB)
                  <input type="file" onChange={handleGuideFile} className="hidden" />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                URL externa (opcional) o contenido textual descargable
              </label>
              <input
                type="text"
                value={form.guide_file_url.startsWith('data:') ? '(Archivo adjunto cargado localmente)' : form.guide_file_url}
                onChange={(e) => setForm((p) => ({ ...p, guide_file_url: e.target.value }))}
                placeholder="https://... (deja vacío si adjuntaste archivo o escribes contenido abajo)"
                disabled={form.guide_file_url.startsWith('data:')}
                className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none mb-2 disabled:bg-slate-100"
              />
              {!form.guide_file_url && (
                <textarea
                  rows={2}
                  value={form.guide_download_content}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, guide_download_content: e.target.value }))
                  }
                  placeholder="Contenido de la guía que se generará y descargará automáticamente..."
                  className="w-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
              )}
            </div>
          </div>
        )}

        {form.type === 'forum' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Consigna / pregunta detonadora del debate
            </label>
            <textarea
              rows={2}
              value={form.forum_prompt}
              onChange={(e) => setForm((p) => ({ ...p, forum_prompt: e.target.value }))}
              placeholder="Indica qué deben analizar y debatir los estudiantes..."
              className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
            />
          </div>
        )}

        {form.type === 'activity' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Instrucciones de la actividad *
              </label>
              <textarea
                rows={3}
                required
                value={form.activity_instructions}
                onChange={(e) =>
                  setForm((p) => ({ ...p, activity_instructions: e.target.value }))
                }
                placeholder="Describe qué debe entregar el estudiante y qué criterios se evaluarán..."
                className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Fecha límite
                </label>
                <input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm((p) => ({ ...p, due_date: e.target.value }))}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tipo de entrega
                </label>
                <select
                  value={form.submission_type}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, submission_type: e.target.value as SubmissionType }))
                  }
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
                >
                  <option value="both">Texto y/o archivo</option>
                  <option value="text">Solo texto en línea</option>
                  <option value="file">Solo archivo adjunto</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Puntaje máximo
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="100"
                  value={form.max_score}
                  onChange={(e) => setForm((p) => ({ ...p, max_score: e.target.value }))}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Peso en nota (%)
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  value={form.weight_percent}
                  onChange={(e) => setForm((p) => ({ ...p, weight_percent: e.target.value }))}
                  className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
              </div>
            </div>

            {/* Inline Rubric Builder */}
            <div className="border border-slate-200 bg-white p-3 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                Criterios de rúbrica ({form.rubric_criteria.length})
              </div>
              {form.rubric_criteria.length > 0 && (
                <div className="divide-y divide-slate-100">
                  {form.rubric_criteria.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                      <span className="text-slate-800">{c.label}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums text-slate-600">
                          {c.max_points.toFixed(1)} pts
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              rubric_criteria: p.rubric_criteria.filter((r) => r.id !== c.id),
                            }))
                          }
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
                  placeholder="Nuevo criterio de evaluación..."
                  className="flex-1 min-w-[200px] border border-slate-300 px-2.5 py-1 text-xs text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={newCritPoints}
                  onChange={(e) => setNewCritPoints(e.target.value)}
                  className="w-20 border border-slate-300 px-2 py-1 text-xs font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddCriterion}
                  className="border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  + Agregar criterio
                </button>
              </div>
            </div>
          </div>
        )}

        {uploadError && <p className="text-xs font-medium text-rose-700">{uploadError}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="bg-[#002D56] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D] whitespace-nowrap"
          >
            {mode === 'create' ? 'Guardar bloque' : 'Actualizar cambios'}
          </button>
        </div>
      </div>
    </form>
  );
};

interface StudentActivityBoxProps {
  course: Course;
  node: CourseBlockNode;
}

const StudentActivityBox: React.FC<StudentActivityBoxProps> = ({ course, node }) => {
  const { db, currentUser, submitActivity } = useLms();
  const submission = useMemo(
    () =>
      db.submissions.find((s) => s.block_id === node.id && s.student_id === currentUser.id) ?? null,
    [db.submissions, node.id, currentUser.id]
  );
  const grade = useMemo(
    () => db.grades.find((g) => g.block_id === node.id && g.student_id === currentUser.id) ?? null,
    [db.grades, node.id, currentUser.id]
  );

  const [showForm, setShowForm] = useState(!submission);
  const [textAnswer, setTextAnswer] = useState(submission?.text_answer ?? '');
  const [fileName, setFileName] = useState(submission?.file_name ?? '');
  const [fileMime, setFileMime] = useState(submission?.file_mime ?? '');
  const [fileDataUrl, setFileDataUrl] = useState(submission?.file_data_url ?? '');
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const allowText = node.submission_type === 'text' || node.submission_type === 'both' || !node.submission_type;
  const allowFile = node.submission_type === 'file' || node.submission_type === 'both' || !node.submission_type;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('El archivo excede 2 MB. Adjunta un archivo más liviano.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFileName(file.name);
        setFileMime(file.type || 'application/octet-stream');
        setFileDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (allowText && !allowFile && !textAnswer.trim()) {
      setErrorMsg('Escribe tu respuesta antes de enviar la actividad.');
      return;
    }
    if (allowFile && !allowText && !fileName) {
      setErrorMsg('Adjunta un archivo antes de enviar la actividad.');
      return;
    }
    if (!textAnswer.trim() && !fileName) {
      setErrorMsg('Ingresa una respuesta en texto o adjunta un archivo de evidencia.');
      return;
    }

    submitActivity({
      courseId: course.id,
      blockId: node.id,
      studentId: currentUser.id,
      textAnswer,
      fileName,
      fileMime,
      fileDataUrl,
    });
    setSavedNotice(true);
    setShowForm(false);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="border-t border-slate-200 pt-3 mt-3 space-y-3">
      {/* Status & Grade Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-slate-700">Estado:</span>
          {grade ? (
            <span className="font-semibold text-emerald-700">
              Calificado ·{' '}
              <span className="font-mono tabular-nums">
                {grade.score.toFixed(1)} / {(node.max_score ?? course.grading_scale_max).toFixed(1)}
              </span>
            </span>
          ) : submission ? (
            <span className="font-semibold text-sky-700">
              Entregado el {formatShortDate(submission.updated_at)} · Pendiente de calificación
            </span>
          ) : (
            <span className="font-semibold text-amber-700">Pendiente de entrega</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="font-medium text-[#002D56] hover:underline whitespace-nowrap"
        >
          {showForm
            ? 'Ocultar formulario'
            : submission
              ? 'Ver / actualizar mi entrega'
              : 'Realizar entrega'}
        </button>
      </div>

      {savedNotice && (
        <div className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          Entrega registrada correctamente. El docente ya puede revisarla y calificarla en el Centro de Notas.
        </div>
      )}

      {grade && (
        <div className="border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-900">Retroalimentación del docente</span>
            <span className="font-mono tabular-nums text-emerald-800">
              Calificado el {formatShortDate(grade.graded_at)}
            </span>
          </div>
          <p className="text-sm text-slate-800 leading-relaxed">
            {grade.feedback || 'Sin observaciones adicionales.'}
          </p>
        </div>
      )}

      {submission && !showForm && (
        <div className="border border-slate-200 bg-slate-50/70 p-3 space-y-1.5 text-xs">
          <div className="font-semibold text-slate-700">Tu entrega enviada</div>
          {submission.text_answer && (
            <p className="text-sm text-slate-700 whitespace-pre-line">{submission.text_answer}</p>
          )}
          {submission.file_name && (
            <div className="flex items-center gap-2 pt-1">
              <span className="font-mono text-slate-600">{submission.file_name}</span>
              <button
                type="button"
                onClick={() =>
                  downloadGuideOrFile({
                    fileName: submission.file_name,
                    fileUrl: submission.file_data_url || undefined,
                    textContent: submission.text_answer || `Archivo: ${submission.file_name}`,
                    mimeType: submission.file_mime || 'text/plain;charset=utf-8',
                  })
                }
                className="font-medium text-[#002D56] hover:underline"
              >
                Descargar evidencia
              </button>
            </div>
          )}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
          {allowText && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Respuesta en texto
              </label>
              <textarea
                rows={3}
                value={textAnswer}
                onChange={(e) => setTextAnswer(e.target.value)}
                placeholder="Redacta aquí tu desarrollo, análisis o enlace a repositorio..."
                className="w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
          )}

          {allowFile && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                {fileName ? `Archivo: ${fileName}` : 'Adjuntar archivo (PDF, DOCX, ZIP, SQL — máx. 2 MB)'}
                <input type="file" onChange={handleFileChange} className="hidden" />
              </label>
              {fileName && (
                <button
                  type="button"
                  onClick={() => {
                    setFileName('');
                    setFileMime('');
                    setFileDataUrl('');
                  }}
                  className="text-xs text-rose-700 hover:underline"
                >
                  Quitar archivo
                </button>
              )}
            </div>
          )}

          {errorMsg && <p className="text-xs font-medium text-rose-700">{errorMsg}</p>}

          <div className="flex justify-end gap-2">
            {submission && (
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              className="bg-[#002D56] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D] whitespace-nowrap"
            >
              {submission ? 'Actualizar entrega' : 'Enviar actividad'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export const LmsCourseTree: React.FC<LmsCourseTreeProps> = ({
  course,
  canEdit,
  masterMode,
  onToggleMasterMode,
  focusBlockId,
  onJumpToGradeActivity,
}) => {
  const {
    db,
    activeRole,
    currentUser,
    addCourseBlock,
    updateCourseBlock,
    reorderBlock,
    deleteCourseBlock,
    toggleBlockCompleted,
  } = useLms();

  const tree = useMemo(
    () => buildCourseBlockTree(db.course_blocks, course.id),
    [db.course_blocks, course.id]
  );

  const allSectionIds = useMemo(
    () => getCourseSectionIds(db.course_blocks, course.id),
    [db.course_blocks, course.id]
  );

  const enrollment = useMemo(
    () =>
      db.enrollments.find((e) => e.course_id === course.id && e.student_id === currentUser.id) ??
      null,
    [db.enrollments, course.id, currentUser.id]
  );

  const completedSet = useMemo(
    () => new Set(enrollment?.completed_block_ids ?? []),
    [enrollment]
  );

  // Default expanded state: keep uncluttered — only first root section (or focused activity ancestors)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    if (focusBlockId) {
      return new Set(getAncestorSectionIds(db.course_blocks, focusBlockId));
    }
    const firstRoot = tree[0];
    return firstRoot ? new Set([firstRoot.id]) : new Set();
  });

  useEffect(() => {
    if (focusBlockId) {
      const ancestors = getAncestorSectionIds(db.course_blocks, focusBlockId);
      setExpandedIds((prev) => {
        const next = new Set(prev);
        for (const id of ancestors) next.add(id);
        return next;
      });
      const el = document.getElementById(`lms-block-${focusBlockId}`);
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
      }
    }
  }, [focusBlockId, db.course_blocks]);

  // Reset default accordion when switching courses (unless focusing a block)
  useEffect(() => {
    if (focusBlockId) return;
    const firstRoot = tree[0];
    setExpandedIds(firstRoot ? new Set([firstRoot.id]) : new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course.id]);

  // Inline creation/editing states (zero modals!)
  const [addingTarget, setAddingTarget] = useState<{
    parentId: string | null;
    type: BlockType;
  } | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const courseStats = useMemo(() => {
    const blocks = db.course_blocks.filter((b) => b.course_id === course.id);
    const sections = blocks.filter((b) => b.type === 'section').length;
    const activities = blocks.filter((b) => b.type === 'activity').length;
    const resources = blocks.length - sections - activities;
    return { sections, resources, activities };
  }, [db.course_blocks, course.id]);

  const toggleSection = (sectionId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  const expandAll = () => setExpandedIds(new Set(allSectionIds));
  const collapseAll = () => setExpandedIds(new Set());

  const handleCreateBlock = (parentId: string | null, values: BlockFormValues) => {
    const created = addCourseBlock({
      course_id: course.id,
      parent_id: parentId,
      type: values.type,
      title: values.title,
      content_text: values.content_text,
      video_url: values.video_url,
      image_url: values.image_url,
      image_caption: values.image_caption,
      guide_file_name: values.guide_file_name,
      guide_file_type: values.guide_file_type,
      guide_file_url: values.guide_file_url,
      guide_download_content: values.guide_download_content,
      forum_prompt: values.forum_prompt,
      activity_instructions: values.activity_instructions,
      due_date: values.due_date,
      submission_type: values.submission_type,
      max_score: values.type === 'activity' ? Number(values.max_score) || course.grading_scale_max : undefined,
      weight_percent: values.type === 'activity' ? Number(values.weight_percent) || 0 : undefined,
      rubric_criteria: values.type === 'activity' ? values.rubric_criteria : undefined,
    });
    if (parentId || created.type === 'section') {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        if (parentId) next.add(parentId);
        if (created.type === 'section') next.add(created.id);
        return next;
      });
    }
    setAddingTarget(null);
  };

  const handleUpdateBlock = (blockId: string, values: BlockFormValues) => {
    updateCourseBlock(blockId, {
      title: values.title,
      content_text: values.content_text || undefined,
      video_url: values.video_url || undefined,
      image_url: values.image_url || undefined,
      image_caption: values.image_caption || undefined,
      guide_file_name: values.guide_file_name || undefined,
      guide_file_type: values.guide_file_type || undefined,
      guide_file_url: values.guide_file_url || undefined,
      guide_download_content: values.guide_download_content || undefined,
      forum_prompt: values.forum_prompt || undefined,
      activity_instructions: values.activity_instructions || undefined,
      due_date: values.due_date || undefined,
      submission_type: values.submission_type,
      max_score: values.type === 'activity' ? Number(values.max_score) || course.grading_scale_max : undefined,
      weight_percent: values.type === 'activity' ? Number(values.weight_percent) || 0 : undefined,
      rubric_criteria: values.type === 'activity' ? values.rubric_criteria : undefined,
    });
    setEditingBlockId(null);
  };

  const isEditActive = canEdit && masterMode;

  const renderNode = (node: CourseBlockNode, siblingIndex: number, siblingCount: number) => {
    const isFocused = focusBlockId === node.id;

    // Inline Edit State for this node
    if (editingBlockId === node.id) {
      return (
        <div key={node.id} id={`lms-block-${node.id}`}>
          <BlockInlineEditor
            mode="edit"
            initialType={node.type}
            courseMaxScale={course.grading_scale_max}
            existingBlock={node}
            onCancel={() => setEditingBlockId(null)}
            onSubmit={(values) => handleUpdateBlock(node.id, values)}
          />
        </div>
      );
    }

    const renderMasterControls = () => {
      if (!isEditActive) return null;
      return (
        <div
          className="flex items-center gap-1 text-slate-400 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={siblingIndex === 0}
            onClick={() => reorderBlock(node.id, 'up')}
            className="p-1 hover:text-slate-800 disabled:opacity-25"
            title="Subir orden"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={siblingIndex === siblingCount - 1}
            onClick={() => reorderBlock(node.id, 'down')}
            className="p-1 hover:text-slate-800 disabled:opacity-25"
            title="Bajar orden"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingBlockId(node.id);
              setAddingTarget(null);
            }}
            className="p-1 hover:text-[#002D56]"
            title="Editar en línea"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {confirmDeleteId === node.id ? (
            <span className="inline-flex items-center gap-1.5 pl-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  deleteCourseBlock(node.id);
                  setConfirmDeleteId(null);
                }}
                className="font-semibold text-rose-700 hover:underline whitespace-nowrap"
              >
                Eliminar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="text-slate-500 hover:underline"
              >
                No
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(node.id)}
              className="p-1 hover:text-rose-700"
              title="Eliminar bloque"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      );
    };

    // =========================================================================
    // 1. RECURSIVE SECTION (BLOQUE / SUB-BLOQUE)
    // =========================================================================
    if (node.type === 'section') {
      const isExpanded = expandedIds.has(node.id);
      const counts = countNodeDescendants(node);

      return (
        <div
          key={node.id}
          id={`lms-block-${node.id}`}
          className={`border bg-white transition-colors ${
            node.depth === 1 ? 'border-slate-300' : 'border-slate-200'
          }`}
        >
          {/* Accordion Header */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => toggleSection(node.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleSection(node.id);
              }
            }}
            className={`flex items-center justify-between gap-3 px-4 py-3 cursor-pointer select-none transition-colors ${
              node.depth === 1
                ? 'bg-slate-50/90 hover:bg-slate-100/70'
                : 'bg-white hover:bg-slate-50/80'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {isExpanded ? (
                <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" />
              )}
              {isExpanded ? (
                <FolderOpen className="h-4 w-4 text-[#002D56] shrink-0" />
              ) : (
                <FolderClosed className="h-4 w-4 text-slate-500 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    Nivel {node.depth}
                  </span>
                  <h4
                    className={`truncate ${
                      node.depth === 1
                        ? 'text-sm font-semibold text-slate-900'
                        : 'text-sm font-medium text-slate-800'
                    }`}
                  >
                    {node.title}
                  </h4>
                </div>
                {!isExpanded && (
                  <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    {counts.totalItems === 0
                      ? 'Sección vacía'
                      : `${counts.totalItems} ${counts.totalItems === 1 ? 'elemento interno' : 'elementos internos'}${
                          counts.subSections > 0
                            ? ` · ${counts.subSections} sub-sección${counts.subSections > 1 ? 'es' : ''}`
                            : ''
                        }${
                          counts.activities > 0
                            ? ` · ${counts.activities} actividad${counts.activities > 1 ? 'es' : ''}`
                            : ''
                        }`}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {isExpanded && counts.totalItems > 0 && (
                <span className="hidden sm:inline text-xs font-mono tabular-nums text-slate-400">
                  {counts.totalItems} ítems
                </span>
              )}
              {renderMasterControls()}
            </div>
          </div>

          {/* Expanded Recursive Body */}
          {isExpanded && (
            <div className="border-t border-slate-200 px-4 py-3.5 space-y-3">
              {node.content_text && (
                <p className="text-sm text-slate-600 leading-relaxed">{node.content_text}</p>
              )}

              {/* Child nodes with subtle vertical structural guide line */}
              {node.children.length > 0 ? (
                <div className="pl-3.5 sm:pl-5 ml-1.5 border-l border-slate-200 space-y-2.5">
                  {node.children.map((child, idx) =>
                    renderNode(child, idx, node.children.length)
                  )}
                </div>
              ) : (
                <div className="pl-4 ml-1.5 border-l border-slate-200 text-xs text-slate-400 py-1">
                  Esta sección aún no tiene contenidos internos.
                </div>
              )}

              {/* Modo Maestro: Inline Quick-Add Strip inside ANY section at ANY depth */}
              {isEditActive && (
                <div className="pl-3.5 sm:pl-5 ml-1.5 border-l border-dashed border-slate-300 pt-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                      + Agregar aquí:
                    </span>
                    {(Object.keys(BLOCK_TYPE_META) as BlockType[]).map((bType) => {
                      const Icon = BLOCK_TYPE_META[bType].icon;
                      const isSelected =
                        addingTarget?.parentId === node.id && addingTarget.type === bType;
                      return (
                        <button
                          key={bType}
                          type="button"
                          onClick={() =>
                            setAddingTarget(
                              isSelected ? null : { parentId: node.id, type: bType }
                            )
                          }
                          className={`inline-flex items-center gap-1 border px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                            isSelected
                              ? 'border-[#002D56] bg-[#002D56] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          {BLOCK_TYPE_META[bType].shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {addingTarget?.parentId === node.id && (
                    <BlockInlineEditor
                      mode="create"
                      initialType={addingTarget.type}
                      courseMaxScale={course.grading_scale_max}
                      onCancel={() => setAddingTarget(null)}
                      onSubmit={(vals) => handleCreateBlock(node.id, vals)}
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    // =========================================================================
    // 2. LEAF CONTENT & ACTIVITY BLOCKS
    // =========================================================================
    const MetaIcon = BLOCK_TYPE_META[node.type].icon;
    const isCompleted = completedSet.has(node.id);

    const activityStats =
      node.type === 'activity'
        ? (() => {
            const subs = db.submissions.filter((s) => s.block_id === node.id);
            const graded = db.grades.filter((g) => g.block_id === node.id).length;
            return { submitted: subs.length, graded };
          })()
        : null;

    const videoEmbed = node.type === 'video' ? parseVideoEmbed(node.video_url) : null;
    const displayImageUrl =
      node.type === 'image' ? resolveDisplayImageUrl(node.image_url) : null;

    return (
      <div
        key={node.id}
        id={`lms-block-${node.id}`}
        className={`border bg-white p-4 transition-colors ${
          isFocused ? 'border-[#002D56] bg-sky-50/20' : 'border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <MetaIcon className="h-4 w-4 text-[#002D56] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {BLOCK_TYPE_META[node.type].shortLabel}
                </span>
                <span className="text-slate-300">·</span>
                <h5 className="text-sm font-semibold text-slate-900">{node.title}</h5>
              </div>
              {node.type === 'activity' && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  <span>Peso: {node.weight_percent ?? 0}%</span>
                  <span>·</span>
                  <span>
                    Puntaje máx: {(node.max_score ?? course.grading_scale_max).toFixed(1)}
                  </span>
                  <span>·</span>
                  <span>Límite: {formatShortDate(node.due_date)}</span>
                  <span>·</span>
                  <span>
                    Entrega:{' '}
                    {node.submission_type === 'text'
                      ? 'Solo texto'
                      : node.submission_type === 'file'
                        ? 'Solo archivo'
                        : 'Texto o archivo'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeRole === 'student' && node.type !== 'activity' && node.type !== 'forum' && (
              <button
                type="button"
                onClick={() => toggleBlockCompleted(course.id, currentUser.id, node.id)}
                className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${
                  isCompleted ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {isCompleted ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Completado
                  </>
                ) : (
                  <>
                    <Circle className="h-4 w-4" />
                    Marcar visto
                  </>
                )}
              </button>
            )}
            {renderMasterControls()}
          </div>
        </div>

        {/* TEXT BLOCK */}
        {node.type === 'text' && node.content_text && (
          <div className="mt-3 pl-6 text-sm text-slate-700 whitespace-pre-line leading-relaxed">
            {node.content_text}
          </div>
        )}

        {/* VIDEO BLOCK */}
        {node.type === 'video' && (
          <div className="mt-3 pl-6 space-y-2.5">
            {node.content_text && (
              <p className="text-sm text-slate-600 leading-relaxed">{node.content_text}</p>
            )}
            {videoEmbed && videoEmbed.kind === 'iframe' && (
              <div className="aspect-video w-full max-w-3xl border border-slate-200 bg-slate-950 overflow-hidden">
                <iframe
                  src={videoEmbed.src}
                  title={node.title}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            )}
            {videoEmbed && videoEmbed.kind === 'video' && (
              <video
                src={videoEmbed.src}
                controls
                className="w-full max-w-3xl border border-slate-200 bg-black"
              />
            )}
            {videoEmbed && videoEmbed.kind === 'invalid' && (
              <p className="text-xs text-amber-700">
                URL de video no válida. Edita este bloque en Modo Maestro para ingresar un enlace de YouTube, Vimeo o MP4.
              </p>
            )}
            {node.video_url && (
              <a
                href={node.video_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#002D56] hover:underline"
              >
                Abrir enlace original del video
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {/* IMAGE BLOCK */}
        {node.type === 'image' && (
          <div className="mt-3 pl-6 space-y-2">
            {displayImageUrl && !brokenImages[node.id] ? (
              <figure className="max-w-2xl space-y-1.5">
                <img
                  src={displayImageUrl}
                  alt={node.title}
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenImages((prev) => ({ ...prev, [node.id]: true }))}
                  className="w-full max-h-80 object-cover border border-slate-200 bg-slate-100"
                />
                {node.image_caption && (
                  <figcaption className="text-xs text-slate-500 leading-relaxed">
                    {node.image_caption}
                  </figcaption>
                )}
              </figure>
            ) : (
              <div className="border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-xs text-slate-500 max-w-2xl">
                No se pudo cargar la imagen. Verifica la URL o sube un archivo local en Modo Maestro.
              </div>
            )}
          </div>
        )}

        {/* GUIDE BLOCK */}
        {node.type === 'guide' && (
          <div className="mt-3 pl-6 space-y-2.5">
            {node.content_text && (
              <p className="text-sm text-slate-600 leading-relaxed">{node.content_text}</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 max-w-2xl">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 truncate">
                  {node.guide_file_name || 'Guia_de_estudio.txt'}
                </div>
                <div className="text-xs font-mono text-slate-500">
                  Formato: {node.guide_file_type || 'Documento'}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadGuideOrFile({
                    fileName: node.guide_file_name || 'guia-estudio.txt',
                    fileUrl: node.guide_file_url,
                    textContent: node.guide_download_content || node.content_text,
                  })
                }
                className="inline-flex items-center gap-1.5 bg-[#002D56] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar guía
              </button>
            </div>
          </div>
        )}

        {/* FORUM BLOCK */}
        {node.type === 'forum' && (
          <div className="mt-3 pl-6">
            <LmsForumPanel
              courseId={course.id}
              blockId={node.id}
              prompt={node.forum_prompt}
            />
          </div>
        )}

        {/* ACTIVITY BLOCK */}
        {node.type === 'activity' && (
          <div className="mt-3 pl-6 space-y-3">
            {node.activity_instructions && (
              <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                {node.activity_instructions}
              </p>
            )}

            {node.rubric_criteria && node.rubric_criteria.length > 0 && (
              <div className="border border-slate-200 bg-slate-50/60 p-3 space-y-1.5 max-w-2xl">
                <div className="text-xs font-semibold text-slate-700">
                  Criterios de evaluación (Rúbrica)
                </div>
                <div className="divide-y divide-slate-200/70">
                  {node.rubric_criteria.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 py-1 text-xs"
                    >
                      <span className="text-slate-700">{c.label}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {c.max_points.toFixed(1)} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeRole === 'student' ? (
              <StudentActivityBox course={course} node={node} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-xs">
                <span className="text-slate-600 font-mono tabular-nums">
                  {activityStats?.submitted ?? 0} entregas registradas ·{' '}
                  {activityStats?.graded ?? 0} calificadas
                </span>
                {onJumpToGradeActivity && (
                  <button
                    type="button"
                    onClick={() => onJumpToGradeActivity(node.id)}
                    className="inline-flex items-center gap-1.5 border border-[#002D56] bg-white px-3 py-1 font-medium text-[#002D56] hover:bg-[#002D56] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Calificar en Centro de Notas
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Flat Tree Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-4 py-3">
        <div className="text-xs text-slate-600 font-mono tabular-nums">
          <span className="font-semibold text-slate-900">{courseStats.sections}</span> secciones ·{' '}
          <span className="font-semibold text-slate-900">{courseStats.resources}</span> recursos ·{' '}
          <span className="font-semibold text-slate-900">{courseStats.activities}</span> actividades evaluables
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            Expandir todo
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Contraer todo
          </button>

          {canEdit && (
            <>
              <span className="hidden sm:inline-block h-4 w-px bg-slate-200 mx-1" />
              <button
                type="button"
                onClick={() => {
                  onToggleMasterMode(!masterMode);
                  setAddingTarget(null);
                  setEditingBlockId(null);
                }}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  masterMode
                    ? 'border-[#002D56] bg-[#002D56] text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <Wrench className="h-3.5 w-3.5" />
                Modo Maestro: {masterMode ? 'Activado' : 'Desactivado'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Master Mode Banner + Root Block Creation */}
      {isEditActive && (
        <div className="border border-sky-200 bg-sky-50/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-[#002D56]">Constructor en Modo Maestro activo:</span>{' '}
            crea bloques raíz, anida sub-secciones sin límite de profundidad, edita en línea o reordena cualquier elemento.
          </div>
          <button
            type="button"
            onClick={() =>
              setAddingTarget(
                addingTarget?.parentId === null ? null : { parentId: null, type: 'section' }
              )
            }
            className="inline-flex items-center gap-1.5 bg-[#002D56] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo bloque raíz
          </button>
        </div>
      )}

      {isEditActive && addingTarget?.parentId === null && (
        <BlockInlineEditor
          mode="create"
          initialType={addingTarget.type}
          courseMaxScale={course.grading_scale_max}
          onCancel={() => setAddingTarget(null)}
          onSubmit={(vals) => handleCreateBlock(null, vals)}
        />
      )}

      {/* Recursive Tree Output */}
      {tree.length === 0 ? (
        <div className="border border-dashed border-slate-300 bg-white py-10 text-center space-y-2">
          <p className="text-sm text-slate-600">Este curso todavía no tiene bloques de contenido.</p>
          {canEdit && !masterMode && (
            <button
              type="button"
              onClick={() => onToggleMasterMode(true)}
              className="text-xs font-semibold text-[#002D56] hover:underline"
            >
              Activar Modo Maestro para construir el temario
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {tree.map((rootNode, idx) => renderNode(rootNode, idx, tree.length))}
        </div>
      )}
    </div>
  );
};
