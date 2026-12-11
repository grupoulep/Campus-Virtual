import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Power, Trash2, Wrench, Check, X } from 'lucide-react';
import { useLms } from '../../lms/LmsContext';
import type { Course } from '../../lms/types';

interface LmsAdminCoursesGridProps {
  onOpenCourseMaster: (courseId: string) => void;
}

const COVER_PRESETS = [
  { label: 'Herramientas Digitales', value: '/assets/media/curso-herramientas-digitales.jpg' },
  { label: 'Gestión Administrativa', value: '/assets/media/curso-gestion-admin.jpg' },
  { label: 'Emprendimiento', value: '/assets/media/curso-emprendimiento.jpg' },
  { label: 'Servicio al Cliente', value: '/assets/media/curso-servicio-cliente.jpg' },
  { label: 'Campus Virtual', value: '/assets/media/campus-virtual.jpg' },
];

export const LmsAdminCoursesGrid: React.FC<LmsAdminCoursesGridProps> = ({
  onOpenCourseMaster,
}) => {
  const { db, createCourse, updateCourse, toggleCourseActive, deleteCourse } = useLms();

  const teachers = useMemo(
    () => db.users.filter((u) => u.role === 'teacher' || u.role === 'admin'),
    [db.users]
  );

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCover, setNewCover] = useState(COVER_PRESETS[0].value);
  const [newTeacherId, setNewTeacherId] = useState(teachers[0]?.id ?? 'u-teacher-1');
  const [newScaleMax, setNewScaleMax] = useState('5.0');
  const [newPassing, setNewPassing] = useState('3.0');

  // Inline row edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    code: string;
    title: string;
    description: string;
    cover_image: string;
    teacher_id: string;
    grading_scale_max: string;
    passing_grade: string;
  } | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const startEdit = (course: Course) => {
    setEditingId(course.id);
    setEditDraft({
      code: course.code,
      title: course.title,
      description: course.description,
      cover_image: course.cover_image,
      teacher_id: course.teacher_id,
      grading_scale_max: String(course.grading_scale_max),
      passing_grade: String(course.passing_grade),
    });
  };

  const handleSaveEdit = (courseId: string) => {
    if (!editDraft || !editDraft.title.trim() || !editDraft.code.trim()) return;
    updateCourse(courseId, {
      code: editDraft.code.trim().toUpperCase(),
      title: editDraft.title.trim(),
      description: editDraft.description.trim(),
      cover_image: editDraft.cover_image.trim() || COVER_PRESETS[0].value,
      teacher_id: editDraft.teacher_id,
      grading_scale_max: Math.max(1, Number(editDraft.grading_scale_max) || 5.0),
      passing_grade: Math.max(0.5, Number(editDraft.passing_grade) || 3.0),
    });
    setEditingId(null);
    setEditDraft(null);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newTitle.trim()) return;
    createCourse({
      code: newCode,
      title: newTitle,
      description: newDesc,
      cover_image: newCover,
      teacher_id: newTeacherId,
      grading_scale_max: Number(newScaleMax) || 5.0,
      passing_grade: Number(newPassing) || 3.0,
      is_active: true,
    });
    setNewCode('');
    setNewTitle('');
    setNewDesc('');
    setShowCreateForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Administración Académica · Catálogo de Cursos
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
            Gestión de Cursos y Modo Maestro
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-1.5 bg-[#002D56] px-4 py-2 text-xs font-medium text-white hover:bg-[#001F3D] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {showCreateForm ? 'Cerrar formulario' : 'Crear nuevo curso'}
        </button>
      </div>

      {/* Collapsible Inline Course Creation Panel (Zero Modals) */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="border border-[#002D56]/30 bg-slate-50/90 p-4 space-y-3"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-[#002D56] border-b border-slate-200 pb-2">
            Nuevo curso en el Campus Virtual
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Código *</label>
              <input
                type="text"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="Ej. ULEP-305"
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono uppercase text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Título del curso *
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ej. Fundamentos de Análisis de Datos con SQL"
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Docente asignado
              </label>
              <select
                value={newTeacherId}
                onChange={(e) => setNewTeacherId(e.target.value)}
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Descripción corta
              </label>
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Objetivo general y competencias del programa..."
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Imagen de portada
              </label>
              <select
                value={newCover}
                onChange={(e) => setNewCover(e.target.value)}
                className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              >
                {COVER_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Escala máx.</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="100"
                  value={newScaleMax}
                  onChange={(e) => setNewScaleMax(e.target.value)}
                  className="w-full border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mín. aprobar</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="100"
                  value={newPassing}
                  onChange={(e) => setNewPassing(e.target.value)}
                  className="w-full border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-[#002D56] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="bg-[#002D56] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D] whitespace-nowrap"
            >
              Guardar curso
            </button>
          </div>
        </form>
      )}

      {/* Flat Courses Data-Grid */}
      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[820px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-4">Código / Curso</th>
              <th className="py-2.5 px-3">Profesor asignado</th>
              <th className="py-2.5 px-3 text-right">Escala</th>
              <th className="py-2.5 px-3 text-right">Estructura</th>
              <th className="py-2.5 px-3">Estado</th>
              <th className="py-2.5 px-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {db.courses.map((course) => {
              const isEditing = editingId === course.id && editDraft;
              const teacher = db.users.find((u) => u.id === course.teacher_id);
              const blocksCount = db.course_blocks.filter((b) => b.course_id === course.id).length;
              const activitiesCount = db.course_blocks.filter(
                (b) => b.course_id === course.id && b.type === 'activity'
              ).length;

              if (isEditing) {
                return (
                  <tr key={course.id} className="bg-sky-50/40">
                    <td className="py-3 px-4 space-y-1.5">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editDraft.code}
                          onChange={(e) =>
                            setEditDraft((d) => (d ? { ...d, code: e.target.value } : d))
                          }
                          className="w-28 border border-slate-300 bg-white px-2 py-1 text-xs font-mono uppercase"
                        />
                        <input
                          type="text"
                          value={editDraft.title}
                          onChange={(e) =>
                            setEditDraft((d) => (d ? { ...d, title: e.target.value } : d))
                          }
                          className="flex-1 border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                        />
                      </div>
                      <input
                        type="text"
                        value={editDraft.description}
                        onChange={(e) =>
                          setEditDraft((d) => (d ? { ...d, description: e.target.value } : d))
                        }
                        placeholder="Descripción del curso"
                        className="w-full border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="py-3 px-3 align-top space-y-1.5">
                      <select
                        value={editDraft.teacher_id}
                        onChange={(e) =>
                          setEditDraft((d) => (d ? { ...d, teacher_id: e.target.value } : d))
                        }
                        className="w-full border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        {teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.full_name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editDraft.cover_image}
                        onChange={(e) =>
                          setEditDraft((d) => (d ? { ...d, cover_image: e.target.value } : d))
                        }
                        className="w-full border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        {COVER_PRESETS.map((p) => (
                          <option key={p.value} value={p.value}>
                            Portada: {p.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 align-top text-right">
                      <div className="flex flex-col items-end gap-1">
                        <input
                          type="number"
                          step="0.5"
                          value={editDraft.grading_scale_max}
                          onChange={(e) =>
                            setEditDraft((d) =>
                              d ? { ...d, grading_scale_max: e.target.value } : d
                            )
                          }
                          className="w-16 border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono text-right"
                          title="Escala máxima"
                        />
                        <input
                          type="number"
                          step="0.1"
                          value={editDraft.passing_grade}
                          onChange={(e) =>
                            setEditDraft((d) =>
                              d ? { ...d, passing_grade: e.target.value } : d
                            )
                          }
                          className="w-16 border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono text-right"
                          title="Nota aprobatoria"
                        />
                      </div>
                    </td>
                    <td className="py-3 px-3 align-top text-right font-mono text-xs text-slate-500">
                      {blocksCount} bloques
                    </td>
                    <td className="py-3 px-3 align-top text-xs text-slate-600">Editando...</td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(course.id)}
                          className="inline-flex items-center gap-1 bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft(null);
                          }}
                          className="inline-flex items-center border border-slate-300 bg-white p-1 text-slate-600 hover:text-slate-900"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={course.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4 max-w-md">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#002D56]">
                        {course.code}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-slate-900">{course.title}</span>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                      {course.description || 'Sin descripción registrada.'}
                    </p>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-700">
                    {teacher?.full_name ?? 'Sin asignar'}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                    0 – {course.grading_scale_max.toFixed(1)}
                    <div className="text-[11px] text-slate-400">
                      Mín. {course.passing_grade.toFixed(1)}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                    {blocksCount} bloques
                    <div className="text-[11px] text-slate-400">
                      {activitiesCount} actividades
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleCourseActive(course.id)}
                      className={`inline-flex items-center gap-1 font-semibold hover:underline ${
                        course.is_active ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {course.is_active ? 'Activo' : 'Inactivo'}
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenCourseMaster(course.id)}
                        className="inline-flex items-center gap-1 bg-[#002D56] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#001F3D]"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        Modo Maestro
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(course)}
                        className="p-1.5 text-slate-500 hover:text-[#002D56]"
                        title="Editar curso en línea"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {confirmDeleteId === course.id ? (
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              deleteCourse(course.id);
                              setConfirmDeleteId(null);
                            }}
                            className="font-semibold text-rose-700 hover:underline"
                          >
                            Confirmar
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
                          onClick={() => setConfirmDeleteId(course.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-700"
                          title="Eliminar curso"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
