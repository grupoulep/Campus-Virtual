import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Eye,
  EyeOff,
  LayoutGrid,
  Loader2,
  Pencil,
  Save,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { evaluatePasswordPolicy } from '../../campus/firebase';
import type { CreateTeacherPayload, TeacherAccessPayload } from '../../campus/firestoreCampus';
import {
  ASSIGNABLE_TEACHER_PANELS,
  DEFAULT_NEW_TEACHER_PANELS,
  getCourseCode,
  type CampusCourse,
  type CampusUserProfile,
  type TeacherSectionId,
} from '../../campus/types';

interface TeacherTeachersSectionProps {
  users: CampusUserProfile[];
  courses: CampusCourse[];
  currentActorUid: string;
  busy: boolean;
  onCreateTeacher: (payload: CreateTeacherPayload) => Promise<void>;
  onUpdateTeacherAccess: (
    user: CampusUserProfile,
    payload: TeacherAccessPayload
  ) => Promise<void>;
}

const PANEL_LABEL_MAP = new Map<string, string>(
  ASSIGNABLE_TEACHER_PANELS.map((p) => [p.id, p.label])
);

export default function TeacherTeachersSection({
  users,
  courses,
  currentActorUid,
  busy,
  onCreateTeacher,
  onUpdateTeacherAccess,
}: TeacherTeachersSectionProps) {
  const [formMode, setFormMode] = useState<'new' | 'promote'>('new');

  // New teacher form state
  const [firstName, setFirstName] = useState('');
  const [secondName, setSecondName] = useState('');
  const [firstLastName, setFirstLastName] = useState('');
  const [secondLastName, setSecondLastName] = useState('');
  const [cedula, setCedula] = useState('');
  const [phone, setPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Promote existing user state
  const [promoteUserUid, setPromoteUserUid] = useState('');

  // Shared course & panel selection for creation/promotion
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [selectedPanels, setSelectedPanels] = useState<TeacherSectionId[]>(
    DEFAULT_NEW_TEACHER_PANELS
  );
  const [formError, setFormError] = useState('');

  // Inline edit state for existing teachers
  const [editingTeacherUid, setEditingTeacherUid] = useState<string | null>(null);
  const [editCourseIds, setEditCourseIds] = useState<string[]>([]);
  const [editPanels, setEditPanels] = useState<TeacherSectionId[]>([]);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.isPublished).sort((a, b) => a.title.localeCompare(b.title, 'es')),
    [courses]
  );

  const courseById = useMemo(() => {
    const map = new Map<string, CampusCourse>();
    for (const c of courses) {
      map.set(c.id, c);
    }
    return map;
  }, [courses]);

  const teachers = useMemo(
    () =>
      users
        .filter((u) => u.role === 'teacher')
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es')),
    [users]
  );

  const promotableStudents = useMemo(
    () =>
      users
        .filter((u) => u.role === 'student')
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es')),
    [users]
  );

  const passwordChecks = useMemo(() => evaluatePasswordPolicy(password), [password]);

  const toggleCourse = (
    courseId: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter(list.includes(courseId) ? list.filter((id) => id !== courseId) : [...list, courseId]);
  };

  const togglePanel = (
    panelId: TeacherSectionId,
    list: TeacherSectionId[],
    setter: React.Dispatch<React.SetStateAction<TeacherSectionId[]>>
  ) => {
    setter(list.includes(panelId) ? list.filter((id) => id !== panelId) : [...list, panelId]);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (selectedPanels.length === 0) {
      setFormError('Selecciona al menos un panel al que tendrá acceso el profesor.');
      return;
    }

    if (formMode === 'new') {
      if (!firstName.trim() || !firstLastName.trim()) {
        setFormError('Ingresa el primer nombre y primer apellido del profesor.');
        return;
      }
      if (!passwordChecks.isValid) {
        setFormError(
          'La contraseña debe tener al menos 8 caracteres, mayúscula, minúscula, número y símbolo.'
        );
        return;
      }
      await onCreateTeacher({
        firstName,
        secondName,
        firstLastName,
        secondLastName,
        cedula,
        phone,
        contactEmail,
        password,
        assignedCourseIds: selectedCourseIds,
        allowedPanels: selectedPanels,
      });
      setFirstName('');
      setSecondName('');
      setFirstLastName('');
      setSecondLastName('');
      setCedula('');
      setPhone('');
      setContactEmail('');
      setPassword('');
      setSelectedCourseIds([]);
      setSelectedPanels(DEFAULT_NEW_TEACHER_PANELS);
    } else {
      const target = promotableStudents.find((u) => u.uid === promoteUserUid);
      if (!target) {
        setFormError('Selecciona un usuario existente para convertirlo en profesor.');
        return;
      }
      await onUpdateTeacherAccess(target, {
        role: 'teacher',
        assignedCourseIds: selectedCourseIds,
        allowedPanels: selectedPanels,
      });
      setPromoteUserUid('');
      setSelectedCourseIds([]);
      setSelectedPanels(DEFAULT_NEW_TEACHER_PANELS);
    }
  };

  const startEditingTeacher = (teacher: CampusUserProfile) => {
    setEditingTeacherUid(teacher.uid);
    setEditCourseIds(teacher.assignedCourseIds ?? []);
    setEditPanels(
      teacher.allowedPanels && teacher.allowedPanels.length > 0
        ? teacher.allowedPanels
        : DEFAULT_NEW_TEACHER_PANELS
    );
    setFormError('');
  };

  const handleSaveEdit = async (teacher: CampusUserProfile) => {
    if (editPanels.length === 0) {
      setFormError('El profesor debe tener acceso a al menos un panel.');
      return;
    }
    await onUpdateTeacherAccess(teacher, {
      role: 'teacher',
      assignedCourseIds: editCourseIds,
      allowedPanels: editPanels,
    });
    setEditingTeacherUid(null);
  };

  const handleRevokeTeacher = async (teacher: CampusUserProfile) => {
    if (teacher.uid === currentActorUid) return;
    await onUpdateTeacherAccess(teacher, {
      role: 'student',
      assignedCourseIds: [],
      allowedPanels: [],
    });
    if (editingTeacherUid === teacher.uid) {
      setEditingTeacherUid(null);
    }
  };

  return (
    <div className="space-y-6 campus-fade-in">
      {/* ================= FORMULARIO: AGREGAR PROFESOR ================= */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-950 text-sky-300 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-blue-950">
                Agregar profesores
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Crea cuentas docentes o convierte usuarios existentes, asígnales cursos y elige a qué paneles pueden ingresar.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg self-start">
            <button
              type="button"
              onClick={() => {
                setFormMode('new');
                setFormError('');
              }}
              className={`min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                formMode === 'new'
                  ? 'bg-blue-950 text-white shadow-xs'
                  : 'text-slate-600 hover:text-blue-950'
              }`}
            >
              Crear nuevo
            </button>
            <button
              type="button"
              onClick={() => {
                setFormMode('promote');
                setFormError('');
              }}
              className={`min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                formMode === 'promote'
                  ? 'bg-blue-950 text-white shadow-xs'
                  : 'text-slate-600 hover:text-blue-950'
              }`}
            >
              Usuario existente
            </button>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmitForm(e)} className="p-5 sm:p-6 space-y-6">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-900 font-medium flex items-center justify-between gap-2"
            >
              <span>{formError}</span>
              <button
                type="button"
                onClick={() => setFormError('')}
                className="text-red-500 hover:text-red-800 cursor-pointer"
                aria-label="Cerrar error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {formMode === 'new' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primer nombre *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Ej. Carlos"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Segundo nombre
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={secondName}
                  onChange={(e) => setSecondName(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primer apellido *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={firstLastName}
                  onChange={(e) => setFirstLastName(e.target.value)}
                  placeholder="Ej. Ramírez"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Segundo apellido
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={secondLastName}
                  onChange={(e) => setSecondLastName(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cédula (acceso) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={15}
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value.replace(/\D+/g, ''))}
                  placeholder="Ej. 1061700001"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-mono text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Teléfono *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ej. 3104567890"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm font-mono text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  maxLength={160}
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="profesor@correo.com"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contraseña de acceso *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mín. 8 caracteres seguros"
                    className="w-full min-h-[40px] pl-3 pr-9 rounded-lg border border-slate-300 text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-950 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {password.length > 0 && (
                  <p
                    className={`text-[11px] mt-1 font-medium ${
                      passwordChecks.isValid ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {passwordChecks.isValid
                      ? 'Contraseña segura lista'
                      : 'Requiere 8+ caracteres, mayúscula, minúscula, número y símbolo.'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="max-w-xl">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Selecciona un usuario registrado *
              </label>
              <select
                required
                value={promoteUserUid}
                onChange={(e) => setPromoteUserUid(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="">-- Seleccionar usuario --</option>
                {promotableStudents.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} · C.C. {u.cedula}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Cursos asignados & Acceso a paneles */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
            {/* 1. Cursos asignados */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-sky-600" />
                  <span>Cursos asignados ({selectedCourseIds.length})</span>
                </h3>
                {activeCourses.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCourseIds(
                        selectedCourseIds.length === activeCourses.length
                          ? []
                          : activeCourses.map((c) => c.id)
                      )
                    }
                    className="text-xs font-semibold text-sky-700 hover:text-blue-950 cursor-pointer"
                  >
                    {selectedCourseIds.length === activeCourses.length
                      ? 'Quitar todos'
                      : 'Seleccionar todos'}
                  </button>
                )}
              </div>

              {activeCourses.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  Aún no hay cursos activos publicados para asignar.
                </p>
              ) : (
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {activeCourses.map((course) => {
                    const checked = selectedCourseIds.includes(course.id);
                    return (
                      <label
                        key={course.id}
                        className={`px-3.5 py-2.5 flex items-center gap-3 cursor-pointer transition-colors ${
                          checked ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleCourse(course.id, selectedCourseIds, setSelectedCourseIds)
                          }
                          className="w-4 h-4 rounded border-slate-300 text-blue-950 focus:ring-sky-500"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-blue-950 truncate">
                            {course.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {getCourseCode(course)} · {course.category}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Acceso a paneles */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-sky-600" />
                  <span>Acceso a paneles ({selectedPanels.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPanels(
                      selectedPanels.length === ASSIGNABLE_TEACHER_PANELS.length
                        ? DEFAULT_NEW_TEACHER_PANELS
                        : ASSIGNABLE_TEACHER_PANELS.map((p) => p.id)
                    )
                  }
                  className="text-xs font-semibold text-sky-700 hover:text-blue-950 cursor-pointer"
                >
                  {selectedPanels.length === ASSIGNABLE_TEACHER_PANELS.length
                    ? 'Selección básica'
                    : 'Seleccionar todos'}
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {ASSIGNABLE_TEACHER_PANELS.map((panel) => {
                  const checked = selectedPanels.includes(panel.id);
                  return (
                    <label
                      key={panel.id}
                      className={`px-3.5 py-2.5 flex items-start gap-3 cursor-pointer transition-colors ${
                        checked ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          togglePanel(panel.id, selectedPanels, setSelectedPanels)
                        }
                        className="w-4 h-4 mt-0.5 rounded border-slate-300 text-blue-950 focus:ring-sky-500"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-semibold text-blue-950">
                          {panel.label}
                        </p>
                        <p className="text-[11px] text-slate-500">{panel.description}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
              ) : (
                <UserPlus className="w-4 h-4 text-sky-300" />
              )}
              <span>
                {formMode === 'new' ? 'Agregar profesor' : 'Asignar rol de profesor'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* ================= PROFESORES REGISTRADOS ================= */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-600" />
            <div>
              <h3 className="text-base font-bold text-blue-950">
                Profesores registrados ({teachers.length})
              </h3>
              <p className="text-xs text-slate-500">
                Edita los cursos asignados o los paneles habilitados para cada profesor en cualquier momento.
              </p>
            </div>
          </div>
        </div>

        {teachers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Aún no hay profesores adicionales registrados. Usa el formulario superior para agregar uno.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {teachers.map((teacher) => {
              const isEditing = editingTeacherUid === teacher.uid;
              const assignedCourses = (teacher.assignedCourseIds ?? [])
                .map((id) => courseById.get(id))
                .filter((c): c is CampusCourse => Boolean(c));
              const panels = teacher.allowedPanels ?? [];

              return (
                <article key={teacher.uid} className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm sm:text-base font-bold text-blue-950">
                          {teacher.displayName}
                        </h4>
                        <span className="text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                          <Shield className="w-3 h-3" />
                          <span>Profesor</span>
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 font-mono">
                        C.C. {teacher.cedula}
                        {teacher.contactEmail ? ` · ${teacher.contactEmail}` : ''}
                        {teacher.phone ? ` · ${teacher.phone}` : ''}
                      </p>
                    </div>

                    {!isEditing && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => startEditingTeacher(teacher)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-sky-300" />
                          <span>Editar cursos y paneles</span>
                        </button>
                        {teacher.uid !== currentActorUid && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRevokeTeacher(teacher)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>Quitar rol</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {!isEditing ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 text-xs">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                        <p className="font-bold text-blue-950 flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                          <span>Cursos asignados ({assignedCourses.length})</span>
                        </p>
                        {assignedCourses.length === 0 ? (
                          <p className="text-slate-400 italic">
                            {teacher.assignedCourseIds === undefined
                              ? 'Acceso a todos los cursos activos'
                              : 'Sin cursos asignados'}
                          </p>
                        ) : (
                          <ul className="space-y-1 text-slate-700">
                            {assignedCourses.map((c) => (
                              <li key={c.id} className="flex items-center gap-1.5">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span className="truncate">{c.title}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                        <p className="font-bold text-blue-950 flex items-center gap-1.5">
                          <LayoutGrid className="w-3.5 h-3.5 text-sky-600" />
                          <span>Paneles habilitados ({panels.length})</span>
                        </p>
                        {panels.length === 0 ? (
                          <p className="text-slate-400 italic">
                            {teacher.allowedPanels === undefined
                              ? 'Acceso estándar docente'
                              : 'Sin paneles asignados'}
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {panels.map((pId) => (
                              <span
                                key={pId}
                                className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-blue-950 font-semibold text-[11px]"
                              >
                                {PANEL_LABEL_MAP.get(pId) ?? pId}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-sky-200 bg-sky-50/30 p-4 space-y-4">
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-blue-950">
                            Cursos asignados ({editCourseIds.length})
                          </p>
                          <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 max-h-52 overflow-y-auto">
                            {activeCourses.map((course) => {
                              const checked = editCourseIds.includes(course.id);
                              return (
                                <label
                                  key={course.id}
                                  className="px-3 py-2 flex items-center gap-2.5 text-xs cursor-pointer hover:bg-slate-50"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      toggleCourse(course.id, editCourseIds, setEditCourseIds)
                                    }
                                    className="w-4 h-4 rounded border-slate-300 text-blue-950"
                                  />
                                  <span className="font-medium text-blue-950 truncate">
                                    {course.title}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-bold text-blue-950">
                            Acceso a paneles ({editPanels.length})
                          </p>
                          <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 max-h-52 overflow-y-auto">
                            {ASSIGNABLE_TEACHER_PANELS.map((panel) => {
                              const checked = editPanels.includes(panel.id);
                              return (
                                <label
                                  key={panel.id}
                                  className="px-3 py-2 flex items-center gap-2.5 text-xs cursor-pointer hover:bg-slate-50"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      togglePanel(panel.id, editPanels, setEditPanels)
                                    }
                                    className="w-4 h-4 rounded border-slate-300 text-blue-950"
                                  />
                                  <span className="font-medium text-blue-950">{panel.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setEditingTeacherUid(null)}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveEdit(teacher)}
                          className="min-h-[36px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                          ) : (
                            <Save className="w-3.5 h-3.5 text-sky-300" />
                          )}
                          <span>Guardar permisos</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
