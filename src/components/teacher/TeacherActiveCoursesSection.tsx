import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Camera,
  Check,
  Edit3,
  Image as ImageIcon,
  Link2,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CourseFormPayload } from '../../campus/firestoreCampus';
import { uploadCourseCoverImage } from '../../campus/sqlSync';
import {
  BLUEPRINT_LIMITS,
  CAMPUS_COVER_OPTIONS,
  COURSE_CATEGORIES,
  getCourseCode,
  type AuditTargetType,
  type CampusCourse,
  type CampusUserProfile,
  type CourseCategory,
} from '../../campus/types';
import CourseCoverImage from '../CourseCoverImage';
import CoursePhasesWorkspace from '../CoursePhasesWorkspace';
import ExpandableBox from '../ExpandableBox';
import WordRichEditor from '../WordRichEditor';

const SAFE_COVER_PATTERN = /^(\/assets\/|https:\/\/).+/;

async function compressCoverFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
      img.onload = () => {
        const maxWidth = 960;
        const maxHeight = 600;
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface TeacherActiveCoursesSectionProps {
  activeCourses: CampusCourse[];
  actorProfile: CampusUserProfile;
  defaultInstructorName: string;
  busy: boolean;
  onCreateActiveCourse: (payload: CourseFormPayload) => Promise<void>;
  onUpdateCourse: (course: CampusCourse, payload: CourseFormPayload) => Promise<void>;
  onMoveCourseToTemplates: (course: CampusCourse) => Promise<void>;
  onDeleteCourse: (course: CampusCourse) => Promise<void>;
  onAudit: (entry: {
    action: string;
    targetType: AuditTargetType;
    targetName: string;
    details: string;
  }) => Promise<void>;
}

export default function TeacherActiveCoursesSection({
  activeCourses,
  actorProfile,
  defaultInstructorName,
  busy,
  onCreateActiveCourse,
  onUpdateCourse,
  onMoveCourseToTemplates,
  onDeleteCourse,
  onAudit,
}: TeacherActiveCoursesSectionProps) {
  const [enteredCourseId, setEnteredCourseId] = useState<string | null>(null);
  const [listEditMode, setListEditMode] = useState(false);
  const [showNewCourse, setShowNewCourse] = useState(false);
  const [confirmDeleteCourseId, setConfirmDeleteCourseId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingCoverCourse, setEditingCoverCourse] = useState<CampusCourse | null>(null);
  const [coverDraft, setCoverDraft] = useState('');
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [coverError, setCoverError] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [savingCover, setSavingCover] = useState(false);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  const openCoverEditor = (course: CampusCourse) => {
    setEditingCoverCourse(course);
    setCoverDraft(course.coverImage);
    setCustomUrlInput(course.coverImage.startsWith('https://') ? course.coverImage : '');
    setCoverError('');
  };

  const closeCoverEditor = () => {
    if (savingCover || uploadingCover) return;
    setEditingCoverCourse(null);
    setCoverDraft('');
    setCustomUrlInput('');
    setCoverError('');
  };

  const handleCoverFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setCoverError('Selecciona una imagen en formato JPG, PNG o WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCoverError('La imagen debe pesar menos de 5 MB.');
      return;
    }
    setUploadingCover(true);
    setCoverError('');
    try {
      const compressedDataUrl = await compressCoverFile(file);
      const result = await uploadCourseCoverImage(compressedDataUrl);
      if (result.error || !result.url) {
        setCoverError(result.error || 'No se pudo subir la imagen.');
      } else {
        setCoverDraft(result.url);
        setCustomUrlInput('');
      }
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleApplyCustomUrl = () => {
    const trimmed = customUrlInput.trim();
    if (!trimmed) {
      setCoverError('Ingresa un enlace HTTPS válido.');
      return;
    }
    if (!/^https:\/\/[^\s"'<>]+$/.test(trimmed)) {
      setCoverError('El enlace debe comenzar por https:// y no contener espacios.');
      return;
    }
    if (trimmed.length > BLUEPRINT_LIMITS.coverImageMax) {
      setCoverError(`El enlace no puede superar los ${BLUEPRINT_LIMITS.coverImageMax} caracteres.`);
      return;
    }
    setCoverError('');
    setCoverDraft(trimmed);
  };

  const handleSaveCoverImage = async () => {
    if (!editingCoverCourse) return;
    const typedUrl = customUrlInput.trim();
    if (typedUrl && typedUrl !== coverDraft) {
      if (!/^https:\/\/[^\s"'<>]+$/.test(typedUrl)) {
        setCoverError('El enlace debe comenzar por https:// y no contener espacios.');
        return;
      }
      if (typedUrl.length > BLUEPRINT_LIMITS.coverImageMax) {
        setCoverError(`El enlace no puede superar los ${BLUEPRINT_LIMITS.coverImageMax} caracteres.`);
        return;
      }
    }

    const nextCover = (typedUrl || coverDraft).trim();
    const isValidRemoteOrAsset =
      SAFE_COVER_PATTERN.test(nextCover) && nextCover.length <= BLUEPRINT_LIMITS.coverImageMax;

    if (!isValidRemoteOrAsset) {
      setCoverError(
        'Selecciona una portada de la galería, sube una imagen o ingresa un enlace HTTPS válido.'
      );
      return;
    }

    setSavingCover(true);
    setCoverError('');
    try {
      await onUpdateCourse(editingCoverCourse, {
        title: editingCoverCourse.title,
        category: editingCoverCourse.category,
        level: editingCoverCourse.level,
        duration: editingCoverCourse.duration,
        instructorName: editingCoverCourse.instructorName,
        priceLabel: editingCoverCourse.priceLabel,
        summary: editingCoverCourse.summary,
        description: editingCoverCourse.description,
        coverImage: nextCover,
        isPublished: true,
        startDate: editingCoverCourse.startDate ?? '',
        endDate: editingCoverCourse.endDate ?? '',
      });
      setEditingCoverCourse(null);
      setCoverDraft('');
      setCustomUrlInput('');
    } finally {
      setSavingCover(false);
    }
  };

  const [newCourseForm, setNewCourseForm] = useState<CourseFormPayload>({
    title: '',
    category: 'Tecnología',
    level: 'Básico',
    duration: '24 horas',
    instructorName: defaultInstructorName,
    priceLabel: 'Beca ULEP',
    summary: '',
    description: '',
    coverImage: CAMPUS_COVER_OPTIONS[0].path,
    isPublished: true,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
  });

  const enteredCourse = useMemo(
    () => activeCourses.find((c) => c.id === enteredCourseId) ?? null,
    [activeCourses, enteredCourseId]
  );

  const filteredActiveCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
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
  }, [activeCourses, searchQuery]);

  // Inside a course: identical Fases -> Actividades -> Paneles experience as Student,
  // with the teacher-only top-right "Editar" toggle enabled.
  if (enteredCourse) {
    return (
      <CoursePhasesWorkspace
        course={enteredCourse}
        profile={actorProfile}
        canEdit={true}
        onBack={() => setEnteredCourseId(null)}
        onCourseUpdated={onUpdateCourse}
        onMoveCourseToTemplates={onMoveCourseToTemplates}
        onDeleteCourse={onDeleteCourse}
        onAudit={onAudit}
      />
    );
  }

  return (
    <div
      className={
        listEditMode
          ? 'fixed inset-0 z-50 bg-white overflow-y-auto px-4 sm:px-8 py-5'
          : ''
      }
    >
      <div className="space-y-6 w-full">
      {/* Flat Top Toolbar */}
      <div
        className={`pb-4 border-b border-slate-200 flex flex-wrap items-center justify-end gap-3 ${
          listEditMode ? 'sticky top-0 z-20 bg-white pt-1' : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          {listEditMode && (
            <button
              type="button"
              onClick={() => setShowNewCourse((v) => !v)}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-sky-700" />
              <span>{showNewCourse ? 'Cerrar formulario' : 'Agregar curso'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setListEditMode((prev) => {
                const next = !prev;
                if (!next) {
                  setShowNewCourse(false);
                  setConfirmDeleteCourseId(null);
                }
                return next;
              });
            }}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              listEditMode
                ? 'bg-sky-600 hover:bg-sky-700 text-white'
                : 'bg-blue-950 hover:bg-blue-900 text-white'
            }`}
          >
            {listEditMode ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Finalizar edición</span>
              </>
            ) : (
              <>
                <Edit3 className="w-3.5 h-3.5 text-sky-300" />
                <span>Editar</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline New Active Course Form (only in Edit Mode) */}
      {listEditMode && showNewCourse && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onCreateActiveCourse({ ...newCourseForm, isPublished: true });
            setShowNewCourse(false);
            setNewCourseForm({
              ...newCourseForm,
              title: '',
              summary: '',
              description: '',
            });
          }}
          className="bg-white rounded-2xl border border-sky-200 p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-blue-950">Crear curso activo</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre del curso *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={newCourseForm.title}
                onChange={(e) => setNewCourseForm({ ...newCourseForm, title: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fecha inicio
              </label>
              <input
                type="date"
                value={newCourseForm.startDate ?? ''}
                onChange={(e) => setNewCourseForm({ ...newCourseForm, startDate: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fecha cierre
              </label>
              <input
                type="date"
                value={newCourseForm.endDate ?? ''}
                onChange={(e) => setNewCourseForm({ ...newCourseForm, endDate: e.target.value })}
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Categoría</label>
              <select
                value={newCourseForm.category}
                onChange={(e) =>
                  setNewCourseForm({ ...newCourseForm, category: e.target.value as CourseCategory })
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Portada</label>
              <select
                value={newCourseForm.coverImage}
                onChange={(e) =>
                  setNewCourseForm({ ...newCourseForm, coverImage: e.target.value })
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
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Resumen
              </label>
              <input
                type="text"
                maxLength={320}
                value={newCourseForm.summary}
                onChange={(e) => setNewCourseForm({ ...newCourseForm, summary: e.target.value })}
                placeholder="Breve resumen del curso (opcional)"
                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Descripción
              </label>
              <WordRichEditor
                value={newCourseForm.description}
                onChange={(html) =>
                  setNewCourseForm({ ...newCourseForm, description: html })
                }
                placeholder="Redacta la descripción del curso con formato tipo Word, colores, tablas o imágenes..."
                minHeight={180}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewCourse(false)}
              className="min-h-[36px] px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[36px] px-4 py-1.5 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Crear curso activo</span>
            </button>
          </div>
        </form>
      )}

      {/* Course Entry Cards — Identical visual presentation to Student view */}
      {filteredActiveCourses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          {activeCourses.length === 0
            ? 'No hay cursos activos actualmente. Presiona "Editar" arriba a la derecha para agregar un curso o publica una plantilla.'
            : 'No se encontraron cursos activos con ese criterio de búsqueda.'}
        </div>
      ) : (
        <ExpandableBox maxHeight={640} fadeTone="slate" className="rounded-xl overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredActiveCourses.map((course) => (
              <article
                key={course.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between hover:border-sky-300 transition-colors"
              >
                <div>
                  <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden group">
                    <CourseCoverImage
                      src={course.coverImage}
                      alt={course.title}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openCoverEditor(course)}
                      aria-label={`Cambiar imagen de ${course.title}`}
                      className="absolute top-2.5 right-2.5 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-blue-950/85 hover:bg-blue-950 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm backdrop-blur-xs transition-colors cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span>Cambiar imagen</span>
                    </button>
                  </div>
                  <div className="px-4 pt-4 pb-2">
                    <h3 className="text-sm sm:text-base font-bold text-blue-950 leading-snug">
                      {course.title}
                    </h3>
                  </div>
                </div>

                <div className="p-4 pt-2 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setEnteredCourseId(course.id)}
                    className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Ingresar</span>
                    <ArrowRight className="w-4 h-4 text-sky-300" />
                  </button>

                  {listEditMode && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onMoveCourseToTemplates(course)}
                        className="text-xs font-semibold text-amber-700 hover:text-amber-900 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>A plantillas</span>
                      </button>

                      {confirmDeleteCourseId === course.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              await onDeleteCourse(course);
                              setConfirmDeleteCourseId(null);
                            }}
                            className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCourseId(null)}
                            className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCourseId(course.id)}
                          className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </ExpandableBox>
      )}
      </div>

      {/* Course Cover Image Editor Modal */}
      {editingCoverCourse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-course-cover-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-blue-950/60 backdrop-blur-xs"
          onClick={closeCoverEditor}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="edit-course-cover-title"
                    className="text-base font-bold text-blue-950 truncate"
                  >
                    Modificar imagen del curso
                  </h3>
                  <p className="text-xs text-slate-500 truncate">{editingCoverCourse.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCoverEditor}
                disabled={savingCover || uploadingCover}
                aria-label="Cerrar editor de imagen"
                className="min-w-[34px] min-h-[34px] rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-950 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Preview */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">Vista previa</p>
              <div className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <CourseCoverImage
                  src={coverDraft}
                  alt={editingCoverCourse.title}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {coverError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                {coverError}
              </div>
            )}

            {/* Upload from Device */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Subir desde tu equipo</p>
              <input
                ref={coverFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleCoverFileSelected(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingCover || savingCover}
                onClick={() => coverFileInputRef.current?.click()}
                className="w-full min-h-[42px] px-4 py-2 rounded-lg border border-dashed border-sky-400 bg-sky-50/60 hover:bg-sky-50 disabled:opacity-60 text-blue-950 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {uploadingCover ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-sky-700" />
                    <span>Procesando imagen...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 text-sky-700" />
                    <span>Seleccionar archivo JPG, PNG o WebP</span>
                  </>
                )}
              </button>
            </div>

            {/* External HTTPS URL */}
            <div className="space-y-1.5">
              <label
                htmlFor="course-cover-url-input"
                className="block text-xs font-semibold text-slate-700"
              >
                O pegar enlace de imagen (HTTPS)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="course-cover-url-input"
                    type="url"
                    maxLength={BLUEPRINT_LIMITS.coverImageMax}
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    placeholder="https://ejemplo.com/portada-curso.jpg"
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCustomUrl}
                  disabled={uploadingCover || savingCover}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-blue-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Vista previa
                </button>
              </div>
            </div>

            {/* Institutional Gallery */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Portadas institucionales</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {CAMPUS_COVER_OPTIONS.map((opt) => {
                  const selected = coverDraft === opt.path;
                  return (
                    <button
                      key={opt.path}
                      type="button"
                      onClick={() => {
                        setCoverDraft(opt.path);
                        setCustomUrlInput('');
                        setCoverError('');
                      }}
                      className={`group relative rounded-lg overflow-hidden border-2 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-sky-600 ring-2 ring-sky-200'
                          : 'border-slate-200 hover:border-sky-300'
                      }`}
                    >
                      <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                        <CourseCoverImage
                          src={opt.path}
                          alt={opt.label}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="px-2 py-1.5 bg-white">
                        <p className="text-[11px] font-semibold text-blue-950 truncate">
                          {opt.label}
                        </p>
                      </div>
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center shadow">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={closeCoverEditor}
                disabled={savingCover || uploadingCover}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingCover || uploadingCover || busy}
                onClick={() => void handleSaveCoverImage()}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                {savingCover ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 text-sky-300" />
                    <span>Guardar imagen</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
