import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  MessageSquarePlus,
  Save,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import type { StaffStudentEditPayload } from '../../campus/firestoreCampus';
import type {
  AccountStatus,
  CampusUserProfile,
  TeacherStudentNote,
} from '../../campus/types';
import ExpandableBox from '../ExpandableBox';

interface TeacherStudentsSectionProps {
  students: CampusUserProfile[];
  teacherNotes: TeacherStudentNote[];
  busy: boolean;
  onSaveStudent: (student: CampusUserProfile, payload: StaffStudentEditPayload) => Promise<void>;
  onAddNote: (student: CampusUserProfile, content: string) => Promise<void>;
  onDeleteNote: (note: TeacherStudentNote) => Promise<void>;
}

function formatDateTime(date: Date | null): string {
  if (!date) return 'Reciente';
  return date.toLocaleString('es-CO', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function TeacherStudentsSection({
  students,
  teacherNotes,
  busy,
  onSaveStudent,
  onAddNote,
  onDeleteNote,
}: TeacherStudentsSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [draft, setDraft] = useState<StaffStudentEditPayload | null>(null);
  const [newNoteText, setNewNoteText] = useState('');

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.cedula.toLowerCase().includes(q) ||
        s.contactEmail.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const notesByStudent = useMemo(() => {
    const map = new Map<string, TeacherStudentNote[]>();
    for (const note of teacherNotes) {
      const list = map.get(note.studentId) ?? [];
      list.push(note);
      map.set(note.studentId, list);
    }
    return map;
  }, [teacherNotes]);

  const toggleExpand = (student: CampusUserProfile) => {
    if (expandedUid === student.uid) {
      setExpandedUid(null);
      setDraft(null);
      setNewNoteText('');
      return;
    }
    setExpandedUid(student.uid);
    setDraft({
      firstName: student.firstName,
      secondName: student.secondName,
      firstLastName: student.firstLastName,
      secondLastName: student.secondLastName,
      phone: student.phone,
      birthDate: student.birthDate || '1995-01-01',
      issueDate: student.issueDate || '2013-01-01',
      contactEmail: student.contactEmail,
      program: student.program,
      bio: student.bio,
      accountStatus: student.accountStatus,
    });
    setNewNoteText('');
  };

  return (
    <section className="bg-white border-y border-slate-200">
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="w-5 h-5 text-sky-600" />
          <div>
            <h2 className="text-base font-bold text-blue-950">Estudiantes</h2>
            <p className="text-xs text-slate-500">
              Edita la información personal y agrega comentarios internos visibles únicamente para profesores.
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar estudiante, cédula o correo..."
            className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-slate-300 text-xs text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      <ExpandableBox maxHeight={420} forceExpanded={expandedUid !== null}>
        <div className="divide-y divide-slate-200">
        {filteredStudents.map((student) => {
          const isOpen = expandedUid === student.uid;
          const studentNotes = notesByStudent.get(student.uid) ?? [];

          return (
            <div key={student.uid} className="bg-white">
              {/* Row summary */}
              <button
                type="button"
                onClick={() => toggleExpand(student)}
                className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-blue-950">{student.displayName}</span>
                    <span className="text-slate-300">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        student.accountStatus === 'approved'
                          ? 'text-emerald-700'
                          : student.accountStatus === 'rejected'
                          ? 'text-red-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {student.accountStatus === 'approved'
                        ? 'Activo'
                        : student.accountStatus === 'rejected'
                        ? 'Rechazado'
                        : 'Pendiente'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    <span className="font-mono">CC {student.cedula}</span> · {student.phone || 'Sin teléfono'} ·{' '}
                    {student.contactEmail || student.email}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Lock className="w-3.5 h-3.5 text-sky-600" />
                    {studentNotes.length} comentario{studentNotes.length === 1 ? '' : 's'}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </div>
              </button>

              {/* Expanded Inline Editor & Private Teacher Notes */}
              {isOpen && draft && (
                <div className="px-4 sm:px-5 py-5 bg-slate-50/50 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left: Student Information Form */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await onSaveStudent(student, draft);
                    }}
                    className="lg:col-span-7 space-y-4 lg:pr-6 lg:border-r lg:border-slate-200"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <h3 className="text-sm font-bold text-blue-950">Información del estudiante</h3>
                      <span className="text-xs font-mono text-slate-500">CC {student.cedula}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Primer nombre *
                        </label>
                        <input
                          type="text"
                          required
                          value={draft.firstName}
                          onChange={(e) => setDraft({ ...draft, firstName: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Segundo nombre
                        </label>
                        <input
                          type="text"
                          value={draft.secondName}
                          onChange={(e) => setDraft({ ...draft, secondName: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Primer apellido *
                        </label>
                        <input
                          type="text"
                          required
                          value={draft.firstLastName}
                          onChange={(e) => setDraft({ ...draft, firstLastName: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Segundo apellido
                        </label>
                        <input
                          type="text"
                          value={draft.secondLastName}
                          onChange={(e) => setDraft({ ...draft, secondLastName: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Teléfono *
                        </label>
                        <input
                          type="text"
                          required
                          minLength={7}
                          maxLength={20}
                          value={draft.phone}
                          onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Correo electrónico *
                        </label>
                        <input
                          type="email"
                          required
                          value={draft.contactEmail}
                          onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Fecha de nacimiento
                        </label>
                        <input
                          type="date"
                          required
                          value={draft.birthDate}
                          onChange={(e) => setDraft({ ...draft, birthDate: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Fecha de expedición
                        </label>
                        <input
                          type="date"
                          required
                          value={draft.issueDate}
                          onChange={(e) => setDraft({ ...draft, issueDate: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Programa
                        </label>
                        <input
                          type="text"
                          value={draft.program}
                          onChange={(e) => setDraft({ ...draft, program: e.target.value })}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Estado en el campus
                        </label>
                        <select
                          value={draft.accountStatus}
                          onChange={(e) =>
                            setDraft({ ...draft, accountStatus: e.target.value as AccountStatus })
                          }
                          className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950"
                        >
                          <option value="approved">Activo (Aprobado)</option>
                          <option value="pending">No activo (Pendiente)</option>
                          <option value="rejected">No activo (Rechazado)</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>Guardar información</span>
                      </button>
                    </div>
                  </form>

                  {/* Right: Private Teacher-Only Comments */}
                  <div className="lg:col-span-5 flex flex-col gap-4">
                    <div className="pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-blue-950">
                        <Lock className="w-4 h-4 text-sky-600" />
                        <h3>Comentarios internos</h3>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Visibles únicamente para profesores. El estudiante nunca puede ver estas notas.
                      </p>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const trimmed = newNoteText.trim();
                        if (!trimmed) return;
                        await onAddNote(student, trimmed);
                        setNewNoteText('');
                      }}
                      className="space-y-2"
                    >
                      <textarea
                        rows={3}
                        maxLength={1500}
                        value={newNoteText}
                        onChange={(e) => setNewNoteText(e.target.value)}
                        placeholder="Escribe una observación pedagógica o administrativa sobre este estudiante..."
                        className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <button
                        type="submit"
                        disabled={busy || !newNoteText.trim()}
                        className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        <span>Agregar comentario docente</span>
                      </button>
                    </form>

                    <ExpandableBox maxHeight={220} className="border-t border-slate-200">
                      <div className="divide-y divide-slate-200">
                        {studentNotes.length === 0 ? (
                          <p className="text-xs text-slate-400 italic py-4">
                            Aún no hay comentarios internos registrados para este estudiante.
                          </p>
                        ) : (
                          studentNotes.map((note) => (
                            <div key={note.id} className="py-3 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex flex-wrap items-baseline gap-1.5">
                                  <span className="text-xs font-semibold text-blue-950">
                                    {note.authorName}
                                  </span>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-[11px] text-slate-400 font-mono">
                                    {formatDateTime(note.createdAt)}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void onDeleteNote(note)}
                                  title="Eliminar comentario"
                                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                                {note.content}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </ExpandableBox>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredStudents.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            No se encontraron estudiantes registrados.
          </div>
        )}
        </div>
      </ExpandableBox>
    </section>
  );
}
