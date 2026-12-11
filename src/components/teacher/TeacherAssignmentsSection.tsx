import React, { useMemo, useState } from 'react';
import {
  BookPlus,
  CheckSquare,
  Loader2,
  Search,
  Square,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  getCourseCode,
  type CampusCourse,
  type CampusEnrollment,
  type CampusUserProfile,
} from '../../campus/types';
import ExpandableBox from '../ExpandableBox';

interface TeacherAssignmentsSectionProps {
  students: CampusUserProfile[];
  activeCourses: CampusCourse[];
  enrollments: CampusEnrollment[];
  busy: boolean;
  onAssignCourses: (params: {
    student: CampusUserProfile;
    courses: CampusCourse[];
    reference: string;
  }) => Promise<void>;
  onRemoveEnrollment: (enrollment: CampusEnrollment) => Promise<void>;
}

export default function TeacherAssignmentsSection({
  students,
  activeCourses,
  enrollments,
  busy,
  onAssignCourses,
  onRemoveEnrollment,
}: TeacherAssignmentsSectionProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [reference, setReference] = useState('');
  const [studentSelectSearch, setStudentSelectSearch] = useState('');
  const [courseSearch, setCourseSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const selectableStudents = useMemo(() => {
    const q = studentSelectSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.uid === selectedStudentId ||
        s.displayName.toLowerCase().includes(q) ||
        s.cedula.toLowerCase().includes(q)
    );
  }, [students, studentSelectSearch, selectedStudentId]);

  const filteredActiveCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return activeCourses;
    return activeCourses.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        getCourseCode(c).toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    );
  }, [activeCourses, courseSearch]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.uid === selectedStudentId) ?? null,
    [students, selectedStudentId]
  );

  const assignedCourseIdsForSelected = useMemo(() => {
    if (!selectedStudentId) return new Set<string>();
    return new Set(
      enrollments
        .filter((e) => e.userId === selectedStudentId)
        .map((e) => e.courseId)
    );
  }, [enrollments, selectedStudentId]);

  const toggleCourseSelection = (courseId: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  };

  const handleSelectStudent = (uid: string) => {
    setSelectedStudentId(uid);
    setSelectedCourseIds([]);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || selectedCourseIds.length === 0) return;
    const coursesToAssign = activeCourses.filter(
      (c) => selectedCourseIds.includes(c.id) && !assignedCourseIdsForSelected.has(c.id)
    );
    if (coursesToAssign.length === 0) return;

    await onAssignCourses({
      student: selectedStudent,
      courses: coursesToAssign,
      reference,
    });
    setSelectedCourseIds([]);
    setReference('');
  };

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.cedula.toLowerCase().includes(q) ||
        s.contactEmail.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const enrollmentsByStudent = useMemo(() => {
    const map = new Map<string, CampusEnrollment[]>();
    for (const enr of enrollments) {
      const list = map.get(enr.userId) ?? [];
      list.push(enr);
      map.set(enr.userId, list);
    }
    return map;
  }, [enrollments]);

  return (
    <div className="space-y-8">
      {/* Multi-course assignment panel */}
      <section className="pb-6 border-b border-slate-200">
        <div className="flex items-center gap-2.5 mb-5">
          <BookPlus className="w-5 h-5 text-sky-600" />
          <div>
            <h2 className="text-base font-bold text-blue-950">Asignación de curso</h2>
            <p className="text-xs text-slate-500">
              Selecciona un estudiante y marca uno o varios cursos activos para asignarlos de inmediato.
            </p>
          </div>
        </div>

        <form onSubmit={handleAssignSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="assign-student-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Estudiante
                </label>
                <div className="relative w-48">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentSelectSearch}
                    onChange={(e) => setStudentSelectSearch(e.target.value)}
                    placeholder="Filtrar nombre o cédula..."
                    className="w-full min-h-[30px] pl-7 pr-6 rounded-md border border-slate-300 text-[11px] text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  {studentSelectSearch && (
                    <button
                      type="button"
                      onClick={() => setStudentSelectSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <select
                id="assign-student-select"
                value={selectedStudentId}
                onChange={(e) => handleSelectStudent(e.target.value)}
                required
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="">Selecciona un estudiante ({selectableStudents.length})...</option>
                {selectableStudents.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.displayName} · CC {s.cedula}
                    {s.accountStatus !== 'approved' ? ' (No activo)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="assign-ref-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Referencia / acta de matrícula (opcional)
              </label>
              <input
                id="assign-ref-input"
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ej. COHORTE-2026-01 o BECA-ULEP"
                maxLength={80}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-700">
                Cursos activos disponibles ({filteredActiveCourses.length} de {activeCourses.length})
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={courseSearch}
                    onChange={(e) => setCourseSearch(e.target.value)}
                    placeholder="Buscar curso o código..."
                    className="w-full min-h-[32px] pl-8 pr-7 rounded-md border border-slate-300 text-xs text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  {courseSearch && (
                    <button
                      type="button"
                      onClick={() => setCourseSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {selectedStudent && filteredActiveCourses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const availableIds = filteredActiveCourses
                        .filter((c) => !assignedCourseIdsForSelected.has(c.id))
                        .map((c) => c.id);
                      setSelectedCourseIds((prev) =>
                        prev.length === availableIds.length ? [] : availableIds
                      );
                    }}
                    className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                  >
                    Seleccionar todos los disponibles
                  </button>
                )}
              </div>
            </div>

            {filteredActiveCourses.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                {activeCourses.length === 0
                  ? 'No hay cursos activos publicados. Publica una plantilla o activa un curso primero.'
                  : 'No hay cursos que coincidan con la búsqueda.'}
              </p>
            ) : (
              <ExpandableBox
                maxHeight={240}
                className="border-y border-slate-200"
              >
                <div className="divide-y divide-slate-200">
                  {filteredActiveCourses.map((course) => {
                    const alreadyAssigned = assignedCourseIdsForSelected.has(course.id);
                    const checked = selectedCourseIds.includes(course.id);
                    return (
                      <button
                        key={course.id}
                        type="button"
                        disabled={!selectedStudent || alreadyAssigned}
                        onClick={() => toggleCourseSelection(course.id)}
                        className={`w-full py-3 px-2 text-left flex items-start gap-3 transition-colors ${
                          alreadyAssigned
                            ? 'bg-emerald-50/40 opacity-80 cursor-not-allowed'
                            : checked
                            ? 'bg-sky-50/70 cursor-pointer'
                            : 'bg-white hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
                        }`}
                      >
                        <span className="mt-0.5 shrink-0">
                          {alreadyAssigned ? (
                            <UserCheck className="w-4 h-4 text-emerald-600" />
                          ) : checked ? (
                            <CheckSquare className="w-4 h-4 text-sky-600" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-mono font-semibold text-sky-700">
                            {getCourseCode(course)}
                          </span>
                          <span className="block text-sm font-semibold text-blue-950 truncate">
                            {course.title}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {alreadyAssigned
                              ? 'Ya asignado a este estudiante'
                              : `${course.duration} · ${course.startDate || 'Sin fecha inicio'} → ${course.endDate || 'Sin fecha fin'}`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </ExpandableBox>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={busy || !selectedStudent || selectedCourseIds.length === 0}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BookPlus className="w-4 h-4 text-sky-300" />
              )}
              <span>
                Asignar{' '}
                {selectedCourseIds.length > 0
                  ? `${selectedCourseIds.length} curso${selectedCourseIds.length === 1 ? '' : 's'}`
                  : 'cursos seleccionados'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Current assignments grouped by student */}
      <section className="border-b border-slate-200">
        <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-blue-950">Cursos asignados por estudiante</h3>
            <p className="text-xs text-slate-500">
              Consulta y administra las matrículas actuales de cada estudiante
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar nombre o cédula..."
              className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-slate-300 text-xs text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        <ExpandableBox maxHeight={340}>
          <div className="divide-y divide-slate-100">
            {filteredStudents.map((student) => {
              const studentEnrollments = enrollmentsByStudent.get(student.uid) ?? [];
              return (
                <div key={student.uid} className="p-4 sm:px-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-blue-950">{student.displayName}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        CC {student.cedula} · {student.program || 'Formación Continua'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectStudent(student.uid)}
                      className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                    >
                      + Asignar cursos
                    </button>
                  </div>

                  {studentEnrollments.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">Sin cursos asignados aún.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {studentEnrollments.map((enr) => {
                        const isConfirming = confirmRemoveId === enr.id;
                        return (
                          <div
                            key={enr.id}
                            className="py-2 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-semibold text-blue-950 truncate">{enr.courseTitle}</span>
                              <span className="text-slate-300">·</span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {enr.progressPercent}%
                              </span>
                            </div>
                            {isConfirming ? (
                              <span className="inline-flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    await onRemoveEnrollment(enr);
                                    setConfirmRemoveId(null);
                                  }}
                                  className="px-2 py-0.5 rounded bg-red-600 text-white font-semibold hover:bg-red-700 cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveId(null)}
                                  className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold hover:bg-slate-300 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(enr.id)}
                                title="Retirar curso"
                                className="text-slate-400 hover:text-red-600 cursor-pointer ml-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredStudents.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-500">
                No se encontraron estudiantes con ese criterio.
              </div>
            )}
          </div>
        </ExpandableBox>
      </section>
    </div>
  );
}
