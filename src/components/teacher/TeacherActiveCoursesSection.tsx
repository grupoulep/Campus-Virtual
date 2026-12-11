import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Check,
  Edit3,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CourseFormPayload } from '../../campus/firestoreCampus';
import {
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

interface TeacherActiveCoursesSectionProps {
  activeCourses: CampusCourse[];
  actorProfile: CampusUserProfile;
  defaultInstructorName: string;
  isTestMode: boolean;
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
  isTestMode,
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
        isTestMode={isTestMode}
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
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    <CourseCoverImage
                      src={course.coverImage}
                      alt={course.title}
                      className="w-full h-full object-cover"
                    />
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
    </div>
  );
}
