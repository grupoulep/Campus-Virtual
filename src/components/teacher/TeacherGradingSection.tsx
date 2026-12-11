import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  Layers,
  Link2,
  Loader2,
  Pencil,
  Save,
  Search,
  User,
  Users,
  X,
} from 'lucide-react';
import { buildDefaultCourseStructure } from '../../campus/defaultStructure';
import {
  createStaffGradedPanelEntry,
  gradeCoursePanelSubmission,
  listCourseLessons,
  listCoursePanelEntries,
  listCourseStructureNodes,
} from '../../campus/firestoreCampus';
import {
  COURSE_PANEL_OPTIONS,
  getCourseCode,
  parseExamAttemptContent,
  type AuditTargetType,
  type CampusCourse,
  type CampusEnrollment,
  type CampusUserProfile,
  type CoursePanelEntry,
  type CoursePanelType,
  type CourseStructureNode,
} from '../../campus/types';
import { EditorialBanner } from '../CampusVisuals';
import CourseCoverImage from '../CourseCoverImage';
import ExpandableBox from '../ExpandableBox';

interface TeacherGradingSectionProps {
  courses: CampusCourse[];
  users: CampusUserProfile[];
  enrollments: CampusEnrollment[];
  actorProfile: CampusUserProfile;
  onAudit: (entry: {
    action: string;
    targetType: AuditTargetType;
    targetName: string;
    details: string;
  }) => Promise<void>;
}

interface StudentDirectoryItem {
  uid: string;
  displayName: string;
  cedula: string;
  contactEmail: string;
  activeCourses: {
    course: CampusCourse;
    enrollment: CampusEnrollment;
  }[];
}

const PHASE_LEFT_BARS = [
  { leftBar: 'border-l-4 border-l-sky-600', numText: 'text-sky-700' },
  { leftBar: 'border-l-4 border-l-indigo-600', numText: 'text-indigo-700' },
  { leftBar: 'border-l-4 border-l-emerald-600', numText: 'text-emerald-700' },
  { leftBar: 'border-l-4 border-l-amber-600', numText: 'text-amber-700' },
];

const ACTIVITY_LEFT_BARS = [
  { leftBar: 'border-l-4 border-l-sky-500', numText: 'text-sky-700' },
  { leftBar: 'border-l-4 border-l-blue-700', numText: 'text-blue-800' },
  { leftBar: 'border-l-4 border-l-teal-600', numText: 'text-teal-700' },
  { leftBar: 'border-l-4 border-l-indigo-500', numText: 'text-indigo-700' },
];

function getPanelTypeLabel(panelType: CoursePanelType | ''): string {
  const found = COURSE_PANEL_OPTIONS.find((opt) => opt.type === panelType);
  return found?.label ?? 'Sección';
}

function isSafeHttpsUrl(raw: string): boolean {
  return /^https:\/\/[^\s"'<>]+$/i.test(raw.trim());
}

function formatDateTime(date: Date | null): string {
  if (!date) return 'Sin fecha';
  try {
    return new Intl.DateTimeFormat('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export default function TeacherGradingSection({
  courses,
  users,
  enrollments,
  actorProfile,
  onAudit,
}: TeacherGradingSectionProps) {
  const gradableCourses = useMemo(() => {
    const published = courses.filter((c) => c.isPublished);
    return published.length > 0 ? published : courses;
  }, [courses]);

  const courseById = useMemo(() => {
    const map = new Map<string, CampusCourse>();
    for (const c of courses) {
      map.set(c.id, c);
    }
    return map;
  }, [courses]);

  // Entry mode at Level 0: 'students' (default: students filterable by course -> student's active courses -> phases -> activities -> grading)
  // or 'courses' (courses grid -> phases -> activities -> students)
  const [entryView, setEntryView] = useState<'students' | 'courses'>('students');
  const [courseFilterId, setCourseFilterId] = useState<string>('all');
  const [directorySearch, setDirectorySearch] = useState('');

  // Step-by-step navigation state
  const [enteredStudentUid, setEnteredStudentUid] = useState<string | null>(null);
  const [enteredCourseId, setEnteredCourseId] = useState<string | null>(null);
  const [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [selectedStudentUid, setSelectedStudentUid] = useState<string>('');
  const [activityStudentSearch, setActivityStudentSearch] = useState('');
  const [scopeMode, setScopeMode] = useState<'activity' | 'course'>('activity');

  const [nodes, setNodes] = useState<CourseStructureNode[]>([]);
  const [entries, setEntries] = useState<CoursePanelEntry[]>([]);
  const [loadingCourseData, setLoadingCourseData] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Inline grading state per submission entry (inside activity view)
  const [gradingEntryId, setGradingEntryId] = useState<string | null>(null);
  const [scoreDraft, setScoreDraft] = useState('5.0');
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);

  // Student-level "Calificaciones" block state (all grades of the selected course)
  const [gradesCourseId, setGradesCourseId] = useState<string>('');
  const [gradesNodes, setGradesNodes] = useState<CourseStructureNode[]>([]);
  const [gradesEntries, setGradesEntries] = useState<CoursePanelEntry[]>([]);
  const [loadingGradesBlock, setLoadingGradesBlock] = useState(false);
  const [gradesReloadTick, setGradesReloadTick] = useState(0);
  const [editingGradeBlockEntryId, setEditingGradeBlockEntryId] = useState<string | null>(null);
  const [gradeBlockScoreDraft, setGradeBlockScoreDraft] = useState('5.0');
  const [gradeBlockCommentDraft, setGradeBlockCommentDraft] = useState('');
  const [savingGradeBlock, setSavingGradeBlock] = useState(false);

  const userByUid = useMemo(() => {
    const map = new Map<string, CampusUserProfile>();
    for (const u of users) {
      map.set(u.uid, u);
    }
    return map;
  }, [users]);

  const enrollmentCountByCourseId = useMemo(() => {
    const map = new Map<string, number>();
    for (const enr of enrollments) {
      map.set(enr.courseId, (map.get(enr.courseId) ?? 0) + 1);
    }
    return map;
  }, [enrollments]);

  // Unified directory of students with their active courses
  const studentDirectory = useMemo<StudentDirectoryItem[]>(() => {
    const map = new Map<string, StudentDirectoryItem>();

    for (const u of users) {
      if (u.role !== 'student') continue;
      map.set(u.uid, {
        uid: u.uid,
        displayName: u.displayName || 'Estudiante',
        cedula: u.cedula || '',
        contactEmail: u.contactEmail || '',
        activeCourses: [],
      });
    }

    for (const enr of enrollments) {
      const course = courseById.get(enr.courseId);
      if (!course) continue;
      let item = map.get(enr.userId);
      if (!item) {
        const u = userByUid.get(enr.userId);
        item = {
          uid: enr.userId,
          displayName: u?.displayName || enr.userName || 'Estudiante',
          cedula: u?.cedula || enr.userCedula || '',
          contactEmail: u?.contactEmail || '',
          activeCourses: [],
        };
        map.set(enr.userId, item);
      }
      if (!item.activeCourses.some((ac) => ac.course.id === course.id)) {
        item.activeCourses.push({ course, enrollment: enr });
      }
    }

    const list = Array.from(map.values());
    for (const item of list) {
      item.activeCourses.sort((a, b) => a.course.title.localeCompare(b.course.title, 'es'));
    }

    return list.sort((a, b) => {
      if (b.activeCourses.length > 0 && a.activeCourses.length === 0) return 1;
      if (a.activeCourses.length > 0 && b.activeCourses.length === 0) return -1;
      return a.displayName.localeCompare(b.displayName, 'es');
    });
  }, [courseById, enrollments, userByUid, users]);

  const filteredDirectory = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return studentDirectory.filter((student) => {
      if (courseFilterId !== 'all') {
        const hasCourse = student.activeCourses.some((ac) => ac.course.id === courseFilterId);
        if (!hasCourse) return false;
      }
      if (!q) return true;
      const matchesIdentity =
        student.displayName.toLowerCase().includes(q) ||
        student.cedula.toLowerCase().includes(q) ||
        student.contactEmail.toLowerCase().includes(q);
      if (matchesIdentity) return true;
      return student.activeCourses.some(
        (ac) =>
          ac.course.title.toLowerCase().includes(q) ||
          getCourseCode(ac.course).toLowerCase().includes(q)
      );
    });
  }, [courseFilterId, directorySearch, studentDirectory]);

  const enteredStudent = useMemo(
    () => (enteredStudentUid ? studentDirectory.find((s) => s.uid === enteredStudentUid) ?? null : null),
    [enteredStudentUid, studentDirectory]
  );

  const enteredCourse = useMemo(
    () => (enteredCourseId ? courseById.get(enteredCourseId) ?? null : null),
    [courseById, enteredCourseId]
  );

  // Active student inside an activity: either the student-first choice or the student clicked in course-first mode
  const activeStudentUid = enteredStudentUid ?? selectedStudentUid;

  // Keep selected course in the student's "Calificaciones" block in sync with their active courses
  useEffect(() => {
    if (!enteredStudent || enteredStudent.activeCourses.length === 0) {
      setGradesCourseId('');
      setGradesNodes([]);
      setGradesEntries([]);
      setEditingGradeBlockEntryId(null);
      return;
    }
    const preferred =
      courseFilterId !== 'all' &&
      enteredStudent.activeCourses.some((ac) => ac.course.id === courseFilterId)
        ? courseFilterId
        : enteredStudent.activeCourses[0].course.id;
    setGradesCourseId((prev) =>
      enteredStudent.activeCourses.some((ac) => ac.course.id === prev) ? prev : preferred
    );
  }, [courseFilterId, enteredStudent]);

  // Load all structure nodes & panel entries for the selected course in the student's "Calificaciones" block
  useEffect(() => {
    if (!enteredStudent || enteredCourse || !gradesCourseId) {
      return;
    }
    const targetCourse = courseById.get(gradesCourseId);
    if (!targetCourse) return;

    let active = true;
    const load = async () => {
      setLoadingGradesBlock(true);
      setEditingGradeBlockEntryId(null);
      try {
        const [loadedNodes, loadedEntries] = await Promise.all([
          listCourseStructureNodes(targetCourse.id),
          listCoursePanelEntries(targetCourse.id, actorProfile.uid, true),
        ]);
        if (!active) return;
        if (loadedNodes.length === 0) {
          const fallbackLessons = await listCourseLessons(targetCourse.id);
          if (!active) return;
          setGradesNodes(buildDefaultCourseStructure(targetCourse, fallbackLessons));
        } else {
          setGradesNodes(loadedNodes);
        }
        setGradesEntries(loadedEntries);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No fue posible cargar las calificaciones del curso seleccionado.'
        );
      } finally {
        if (active) {
          setLoadingGradesBlock(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [
    actorProfile.uid,
    courseById,
    enteredCourse,
    enteredStudent,
    gradesCourseId,
    gradesReloadTick,
  ]);

  const studentCourseGrades = useMemo(() => {
    interface GradeTableRow {
      rowKey: string;
      panelId: string;
      title: string;
      subtitle: string;
      entry: CoursePanelEntry | null;
      parsedExam: ReturnType<typeof parseExamAttemptContent>;
      currentScore: number | null;
      comment: string;
    }

    if (!enteredStudent || !gradesCourseId) {
      return { rows: [] as GradeTableRow[], gradedCount: 0, averageScore: null as number | null };
    }

    const nodeById = new Map<string, CourseStructureNode>();
    for (const node of gradesNodes) {
      nodeById.set(node.id, node);
    }

    const studentSubs = gradesEntries.filter(
      (entry) => entry.authorUid === enteredStudent.uid && entry.entryType === 'submission'
    );
    const subsByPanelId = new Map<string, CoursePanelEntry[]>();
    for (const sub of studentSubs) {
      const list = subsByPanelId.get(sub.panelId) ?? [];
      list.push(sub);
      subsByPanelId.set(sub.panelId, list);
    }

    const gradablePanelTypes = new Set<CoursePanelType>(['entrega', 'entrega_final', 'examen']);
    const orderedPhases = gradesNodes
      .filter((n) => n.nodeType === 'phase')
      .sort((a, b) => a.order - b.order);

    const orderedPanels: {
      panel: CourseStructureNode;
      activity?: CourseStructureNode;
      phase?: CourseStructureNode;
    }[] = [];
    const includedPanelIds = new Set<string>();

    for (const phase of orderedPhases) {
      const phaseActivities = gradesNodes
        .filter((n) => n.nodeType === 'activity' && n.parentId === phase.id)
        .sort((a, b) => a.order - b.order);

      for (const activity of phaseActivities) {
        const activityPanels = gradesNodes
          .filter((n) => n.nodeType === 'panel' && n.parentId === activity.id)
          .sort((a, b) => a.order - b.order);

        const matchingPanels = activityPanels.filter(
          (p) =>
            (p.panelType && gradablePanelTypes.has(p.panelType)) ||
            subsByPanelId.has(p.id)
        );

        for (const panel of matchingPanels) {
          if (!includedPanelIds.has(panel.id)) {
            includedPanelIds.add(panel.id);
            orderedPanels.push({ panel, activity, phase });
          }
        }
      }
    }

    // Fallback: if course has no entrega/examen panels yet, list each activity so the table still shows course items
    if (orderedPanels.length === 0) {
      for (const phase of orderedPhases) {
        const phaseActivities = gradesNodes
          .filter((n) => n.nodeType === 'activity' && n.parentId === phase.id)
          .sort((a, b) => a.order - b.order);
        for (const activity of phaseActivities) {
          const firstPanel = gradesNodes
            .filter((n) => n.nodeType === 'panel' && n.parentId === activity.id)
            .sort((a, b) => a.order - b.order)[0];
          const targetNode = firstPanel ?? activity;
          if (!includedPanelIds.has(targetNode.id)) {
            includedPanelIds.add(targetNode.id);
            orderedPanels.push({ panel: targetNode, activity, phase });
          }
        }
      }
    }

    // Include any orphan student submissions whose panel was deleted or outside the hierarchy
    for (const sub of studentSubs) {
      if (!includedPanelIds.has(sub.panelId)) {
        includedPanelIds.add(sub.panelId);
        const panel = nodeById.get(sub.panelId);
        const activity = panel ? nodeById.get(panel.parentId) : undefined;
        const phase = activity ? nodeById.get(activity.parentId) : undefined;
        orderedPanels.push({
          panel:
            panel ?? {
              id: sub.panelId,
              courseId: gradesCourseId,
              nodeType: 'panel',
              parentId: '',
              panelType: 'entrega',
              title: 'Actividad entregada',
              description: '',
              content: '',
              resourceUrl: '',
              dueDate: '',
              quizQuestion: '',
              quizOptions: [],
              quizCorrectIndex: 0,
              order: 999,
              createdAt: null,
              updatedAt: null,
            },
          activity,
          phase,
        });
      }
    }

    const rows: GradeTableRow[] = [];
    for (const { panel, activity, phase } of orderedPanels) {
      const panelSubs = (subsByPanelId.get(panel.id) ?? []).sort(
        (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
      );
      const subtitleParts: string[] = [];
      if (phase?.title) subtitleParts.push(phase.title);
      if (activity?.title && activity.title !== panel.title) subtitleParts.push(activity.title);
      const subtitle = subtitleParts.join(' · ');

      if (panelSubs.length === 0) {
        rows.push({
          rowKey: `panel-${panel.id}`,
          panelId: panel.id,
          title: panel.title,
          subtitle,
          entry: null,
          parsedExam: null,
          currentScore: null,
          comment: '',
        });
      } else {
        for (const sub of panelSubs) {
          const parsedExam = parseExamAttemptContent(sub.content);
          const currentScore =
            typeof sub.gradeScore === 'number'
              ? sub.gradeScore
              : parsedExam
              ? parsedExam.earnedPoints
              : null;
          rows.push({
            rowKey: sub.id,
            panelId: panel.id,
            title: parsedExam
              ? `${panel.title} (Intento #${parsedExam.attemptNumber})`
              : panel.title,
            subtitle,
            entry: sub,
            parsedExam,
            currentScore,
            comment: sub.gradeFeedback ?? '',
          });
        }
      }
    }

    const scored = rows.filter((item) => typeof item.currentScore === 'number');
    const averageScore =
      scored.length > 0
        ? Math.round(
            (scored.reduce((acc, item) => acc + (item.currentScore ?? 0), 0) /
              scored.length) *
              100
          ) / 100
        : null;

    return {
      rows,
      gradedCount: scored.length,
      averageScore,
    };
  }, [enteredStudent, gradesCourseId, gradesEntries, gradesNodes]);

  // Load course structure (phases, activities, panels) and panel entries when entering a course
  useEffect(() => {
    if (!enteredCourse) {
      setNodes([]);
      setEntries([]);
      setSelectedPhaseId(null);
      setSelectedActivityId(null);
      setSelectedStudentUid('');
      setGradingEntryId(null);
      return;
    }

    let active = true;
    const load = async () => {
      setLoadingCourseData(true);
      setErrorMessage('');
      setSuccessMessage('');
      setSelectedPhaseId(null);
      setSelectedActivityId(null);
      setSelectedStudentUid('');
      setGradingEntryId(null);
      try {
        const [loadedNodes, loadedEntries] = await Promise.all([
          listCourseStructureNodes(enteredCourse.id),
          listCoursePanelEntries(enteredCourse.id, actorProfile.uid, true),
        ]);
        if (!active) return;
        if (loadedNodes.length === 0) {
          const fallbackLessons = await listCourseLessons(enteredCourse.id);
          if (!active) return;
          setNodes(buildDefaultCourseStructure(enteredCourse, fallbackLessons));
        } else {
          setNodes(loadedNodes);
        }
        setEntries(loadedEntries);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No fue posible cargar las fases y entregas del curso.'
        );
      } finally {
        if (active) {
          setLoadingCourseData(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [actorProfile.uid, enteredCourse]);

  const phases = useMemo(
    () =>
      nodes
        .filter((n) => n.nodeType === 'phase')
        .sort((a, b) => a.order - b.order),
    [nodes]
  );

  const selectedPhase = useMemo(
    () => phases.find((p) => p.id === selectedPhaseId) ?? null,
    [phases, selectedPhaseId]
  );

  const activitiesInPhase = useMemo(
    () =>
      selectedPhase
        ? nodes
            .filter((n) => n.nodeType === 'activity' && n.parentId === selectedPhase.id)
            .sort((a, b) => a.order - b.order)
        : [],
    [nodes, selectedPhase]
  );

  const selectedActivity = useMemo(
    () => activitiesInPhase.find((a) => a.id === selectedActivityId) ?? null,
    [activitiesInPhase, selectedActivityId]
  );

  const currentPhaseIndex = selectedPhase
    ? phases.findIndex((p) => p.id === selectedPhase.id)
    : -1;
  const prevPhase = currentPhaseIndex > 0 ? phases[currentPhaseIndex - 1] : null;
  const nextPhase =
    currentPhaseIndex >= 0 && currentPhaseIndex < phases.length - 1
      ? phases[currentPhaseIndex + 1]
      : null;

  const currentActivityIndex = selectedActivity
    ? activitiesInPhase.findIndex((a) => a.id === selectedActivity.id)
    : -1;
  const prevActivity =
    currentActivityIndex > 0 ? activitiesInPhase[currentActivityIndex - 1] : null;
  const nextActivity =
    currentActivityIndex >= 0 && currentActivityIndex < activitiesInPhase.length - 1
      ? activitiesInPhase[currentActivityIndex + 1]
      : null;

  const allPanels = useMemo(
    () => nodes.filter((n) => n.nodeType === 'panel').sort((a, b) => a.order - b.order),
    [nodes]
  );

  const panelsInSelectedActivity = useMemo(
    () =>
      selectedActivity
        ? allPanels.filter((p) => p.parentId === selectedActivity.id)
        : [],
    [allPanels, selectedActivity]
  );

  const panelById = useMemo(() => {
    const map = new Map<string, CourseStructureNode>();
    for (const p of allPanels) {
      map.set(p.id, p);
    }
    return map;
  }, [allPanels]);

  const courseEnrollments = useMemo(() => {
    if (!enteredCourse) return [];
    return enrollments
      .filter((e) => e.courseId === enteredCourse.id)
      .sort((a, b) => a.userName.localeCompare(b.userName, 'es'));
  }, [enrollments, enteredCourse]);

  const filteredCourseEnrollments = useMemo(() => {
    const q = activityStudentSearch.trim().toLowerCase();
    if (!q) return courseEnrollments;
    return courseEnrollments.filter((enr) => {
      const u = userByUid.get(enr.userId);
      const name = (u?.displayName || enr.userName).toLowerCase();
      const cedula = (u?.cedula || enr.userCedula).toLowerCase();
      return name.includes(q) || cedula.includes(q);
    });
  }, [courseEnrollments, activityStudentSearch, userByUid]);

  const activeEnrollment = useMemo(
    () =>
      activeStudentUid
        ? courseEnrollments.find((e) => e.userId === activeStudentUid) ?? null
        : null,
    [courseEnrollments, activeStudentUid]
  );

  const activeStudentProfile = activeEnrollment
    ? userByUid.get(activeEnrollment.userId) ?? null
    : null;

  const isPanelReadByStudent = (
    enrollment: CampusEnrollment,
    panelId: string,
    studentUid: string
  ): boolean => {
    if (enrollment.completedLessonIds.includes(panelId)) return true;
    return entries.some((entry) => entry.panelId === panelId && entry.authorUid === studentUid);
  };

  const activeStudentReport = useMemo(() => {
    if (!activeEnrollment) return null;
    const studentUid = activeEnrollment.userId;
    const targetPanels = scopeMode === 'activity' ? panelsInSelectedActivity : allPanels;
    const targetPanelIds = new Set(targetPanels.map((p) => p.id));

    const activityPanelsStatus = panelsInSelectedActivity.map((panel) => ({
      panel,
      read: isPanelReadByStudent(activeEnrollment, panel.id, studentUid),
    }));

    const studentEntriesInScope = entries.filter(
      (entry) => entry.authorUid === studentUid && targetPanelIds.has(entry.panelId)
    );

    const workSubmissions: CoursePanelEntry[] = [];
    const examAttempts: {
      entry: CoursePanelEntry;
      panel: CourseStructureNode | undefined;
      parsed: NonNullable<ReturnType<typeof parseExamAttemptContent>>;
    }[] = [];

    for (const entry of studentEntriesInScope) {
      if (entry.entryType !== 'submission') continue;
      const parsedExam = parseExamAttemptContent(entry.content);
      if (parsedExam) {
        examAttempts.push({
          entry,
          panel: panelById.get(entry.panelId),
          parsed: parsedExam,
        });
      } else {
        workSubmissions.push(entry);
      }
    }

    const examPanelsInScope = targetPanels.filter((p) => p.panelType === 'examen');
    const allActivityPanelsRead =
      activityPanelsStatus.length > 0 && activityPanelsStatus.every((item) => item.read);

    return {
      activityPanelsStatus,
      allActivityPanelsRead,
      workSubmissions,
      examAttempts,
      examPanelsInScope,
    };
  }, [activeEnrollment, allPanels, entries, panelById, panelsInSelectedActivity, scopeMode]);

  const startGradingEntry = (entry: CoursePanelEntry) => {
    setGradingEntryId(entry.id);
    setScoreDraft(typeof entry.gradeScore === 'number' ? String(entry.gradeScore) : '5.0');
    setFeedbackDraft(entry.gradeFeedback ?? '');
    setErrorMessage('');
    setSuccessMessage('');
  };

  const handleSaveGrade = async (e: React.FormEvent, entry: CoursePanelEntry) => {
    e.preventDefault();
    if (!enteredCourse || savingGrade) return;
    const numericScore = Number(scoreDraft);
    if (Number.isNaN(numericScore) || numericScore < 0 || numericScore > 100) {
      setErrorMessage('Ingresa una calificación válida entre 0.0 y 100.');
      return;
    }

    setSavingGrade(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const graded = await gradeCoursePanelSubmission({
        courseId: enteredCourse.id,
        entryId: entry.id,
        gradeScore: numericScore,
        gradeFeedback: feedbackDraft,
        gradedByName: actorProfile.displayName,
      });

      setEntries((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                gradeScore: graded.gradeScore,
                gradeFeedback: graded.gradeFeedback,
                gradedByName: graded.gradedByName,
                gradedAtIso: graded.gradedAtIso,
              }
            : item
        )
      );
      setGradingEntryId(null);
      setGradesReloadTick((t) => t + 1);
      setSuccessMessage(`Calificación (${graded.gradeScore}) guardada para ${entry.authorName}.`);
      await onAudit({
        action: 'CALIFICAR_ENTREGA',
        targetType: 'student',
        targetName: `${entry.authorName} · CC ${entry.authorCedula}`,
        details: `Se calificó desde Calificar en "${enteredCourse.title}" con nota ${graded.gradeScore}.`,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No fue posible guardar la calificación.'
      );
    } finally {
      setSavingGrade(false);
    }
  };

  const startEditingGradeBlockRow = (
    rowKey: string,
    currentScore: number | null,
    currentComment: string
  ) => {
    setEditingGradeBlockEntryId(rowKey);
    setGradeBlockScoreDraft(currentScore !== null ? String(currentScore) : '');
    setGradeBlockCommentDraft(currentComment);
    setErrorMessage('');
    setSuccessMessage('');
  };

  const handleSaveGradeBlockRow = async (
    row: {
      panelId: string;
      title: string;
      entry: CoursePanelEntry | null;
    }
  ) => {
    const targetCourse = courseById.get(gradesCourseId);
    if (!targetCourse || !enteredStudent || savingGradeBlock) return;
    const rawScore = gradeBlockScoreDraft.trim();
    const numericScore = Number(rawScore);
    if (!rawScore || Number.isNaN(numericScore) || numericScore < 0 || numericScore > 100) {
      setErrorMessage('Ingresa una nota válida entre 0.0 y 100.');
      return;
    }

    setSavingGradeBlock(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      if (row.entry) {
        const graded = await gradeCoursePanelSubmission({
          courseId: targetCourse.id,
          entryId: row.entry.id,
          gradeScore: numericScore,
          gradeFeedback: gradeBlockCommentDraft,
          gradedByName: actorProfile.displayName,
        });

        const updatedId = row.entry.id;
        setGradesEntries((prev) =>
          prev.map((item) =>
            item.id === updatedId
              ? {
                  ...item,
                  gradeScore: graded.gradeScore,
                  gradeFeedback: graded.gradeFeedback,
                  gradedByName: graded.gradedByName,
                  gradedAtIso: graded.gradedAtIso,
                }
              : item
          )
        );
        setEditingGradeBlockEntryId(null);
        setSuccessMessage(
          `Nota (${graded.gradeScore}) y comentario actualizados en "${row.title}".`
        );
        await onAudit({
          action: 'EDITAR_CALIFICACION',
          targetType: 'student',
          targetName: `${enteredStudent.displayName} · CC ${enteredStudent.cedula}`,
          details: `Se actualizó nota (${graded.gradeScore}) en "${row.title}" (${targetCourse.title}).`,
        });
      } else {
        const created = await createStaffGradedPanelEntry({
          courseId: targetCourse.id,
          panelId: row.panelId,
          studentUid: enteredStudent.uid,
          studentName: enteredStudent.displayName,
          studentCedula: enteredStudent.cedula,
          gradeScore: numericScore,
          gradeFeedback: gradeBlockCommentDraft,
          gradedByName: actorProfile.displayName,
        });

        setGradesEntries((prev) => [created, ...prev]);
        setEditingGradeBlockEntryId(null);
        setSuccessMessage(
          `Nota (${created.gradeScore}) y comentario guardados en "${row.title}".`
        );
        await onAudit({
          action: 'CALIFICAR_ENTREGA',
          targetType: 'student',
          targetName: `${enteredStudent.displayName} · CC ${enteredStudent.cedula}`,
          details: `Se registró nota (${created.gradeScore}) en "${row.title}" (${targetCourse.title}).`,
        });
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No fue posible guardar la calificación.'
      );
    } finally {
      setSavingGradeBlock(false);
    }
  };

  /* ================= SHARED GRADING REPORT PANEL ================= */
  const renderStudentGradingReport = () => {
    if (!selectedActivity || !activeEnrollment || !activeStudentReport) {
      return (
        <div className="py-16 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <User className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-blue-950">Selecciona un estudiante de la lista</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            Al hacer clic en un estudiante verás si marcó como leídas las secciones de esta
            actividad, los enlaces de sus trabajos para calificar y las notas de sus exámenes.
          </p>
        </div>
      );
    }

    return (
      <>
        <div className="pb-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-sky-700">{selectedActivity.title}</p>
            <h3 className="text-lg font-extrabold text-blue-950 truncate mt-0.5">
              {activeStudentProfile?.displayName || activeEnrollment.userName}
            </h3>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              C.C. {activeStudentProfile?.cedula || activeEnrollment.userCedula}
              {activeStudentProfile?.contactEmail ? ` · ${activeStudentProfile.contactEmail}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setScopeMode('activity')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                scopeMode === 'activity'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-blue-950'
              }`}
            >
              Actividad actual
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('course')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                scopeMode === 'course'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-blue-950'
              }`}
            >
              Todo el curso
            </button>
          </div>
        </div>

        {/* 1. Read Status */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-blue-950 flex items-center gap-2">
              <Eye className="w-4 h-4 text-sky-600" />
              <span>Lectura de secciones</span>
            </h4>
            <span
              className={`text-xs font-bold ${
                activeStudentReport.allActivityPanelsRead ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {activeStudentReport.allActivityPanelsRead
                ? 'Todas vistas'
                : 'Faltan secciones por ver'}
            </span>
          </div>

          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-start gap-2.5 ${
              activeStudentReport.allActivityPanelsRead
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-amber-50/70 border-amber-200 text-amber-950'
            }`}
          >
            {activeStudentReport.allActivityPanelsRead ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <span>
              {activeStudentReport.allActivityPanelsRead
                ? 'El estudiante marcó como vistas todas las secciones de esta actividad y está listo para calificar.'
                : 'El estudiante aún no ha marcado como vistas todas las secciones de esta actividad.'}
            </span>
          </div>

          {activeStudentReport.activityPanelsStatus.length === 0 ? (
            <p className="text-xs text-slate-500 italic">
              Esta actividad no tiene secciones registradas.
            </p>
          ) : (
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
              {activeStudentReport.activityPanelsStatus.map(({ panel, read }) => (
                <div
                  key={panel.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-blue-950 truncate">{panel.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {getPanelTypeLabel(panel.panelType)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 font-bold ${
                      read ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {read ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Leído / Visto</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Sin leer</span>
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Work Submissions & Links */}
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <h4 className="text-sm font-bold text-blue-950 flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-600" />
            <span>
              Trabajos entregados y enlaces ({activeStudentReport.workSubmissions.length})
            </span>
          </h4>

          {activeStudentReport.workSubmissions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-5 text-xs text-slate-500 text-center">
              Este estudiante no ha enviado trabajos en{' '}
              {scopeMode === 'activity' ? 'esta actividad' : 'este curso'}.
            </div>
          ) : (
            <div className="space-y-3">
              {activeStudentReport.workSubmissions.map((entry) => {
                const panel = panelById.get(entry.panelId);
                const hasSafeLink = isSafeHttpsUrl(entry.attachmentUrl);
                const isGradingThis = gradingEntryId === entry.id;

                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-blue-950">
                          {panel?.title ?? 'Entrega de actividad'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Enviado: {formatDateTime(entry.createdAt)}
                        </p>
                      </div>
                      {typeof entry.gradeScore === 'number' ? (
                        <span className="text-xs font-mono font-bold text-emerald-700">
                          Nota: {entry.gradeScore}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-amber-700">
                          Pendiente de nota
                        </span>
                      )}
                    </div>

                    {entry.content && (
                      <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-white rounded-lg border border-slate-200 px-3 py-2">
                        {entry.content}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {hasSafeLink ? (
                        <a
                          href={entry.attachmentUrl.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-xs font-semibold transition-colors break-all"
                        >
                          <Link2 className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                          <span className="truncate max-w-[260px] sm:max-w-[360px]">
                            {entry.attachmentUrl.trim()}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-500 italic">
                          Sin enlace adjunto en esta entrega.
                        </span>
                      )}

                      {!isGradingThis && (
                        <button
                          type="button"
                          onClick={() => startGradingEntry(entry)}
                          className="min-h-[34px] px-3 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {typeof entry.gradeScore === 'number'
                            ? 'Editar calificación'
                            : 'Calificar trabajo'}
                        </button>
                      )}
                    </div>

                    {entry.gradeFeedback && !isGradingThis && (
                      <p className="text-xs text-slate-600 border-t border-slate-200 pt-2">
                        <strong className="text-blue-950">Observación:</strong>{' '}
                        {entry.gradeFeedback}
                      </p>
                    )}

                    {isGradingThis && (
                      <form
                        onSubmit={(e) => void handleSaveGrade(e, entry)}
                        className="rounded-lg border border-sky-200 bg-white p-3.5 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Calificación (0.0 - 100) *
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              required
                              value={scoreDraft}
                              onChange={(e) => setScoreDraft(e.target.value)}
                              className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 text-sm font-mono font-bold text-blue-950"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Retroalimentación (opcional)
                            </label>
                            <input
                              type="text"
                              maxLength={1500}
                              value={feedbackDraft}
                              onChange={(e) => setFeedbackDraft(e.target.value)}
                              placeholder="Comentarios para el estudiante..."
                              className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-blue-950"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={savingGrade}
                            onClick={() => setGradingEntryId(null)}
                            className="min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={savingGrade}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {savingGrade ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                            ) : (
                              <Save className="w-3.5 h-3.5 text-sky-300" />
                            )}
                            <span>Guardar nota</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Exam Scores */}
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <h4 className="text-sm font-bold text-blue-950 flex items-center gap-2">
            <Award className="w-4 h-4 text-sky-600" />
            <span>
              Notas de exámenes realizados ({activeStudentReport.examAttempts.length})
            </span>
          </h4>

          {activeStudentReport.examAttempts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-5 text-xs text-slate-500 text-center">
              {activeStudentReport.examPanelsInScope.length > 0
                ? 'El estudiante aún no ha presentado exámenes en esta selección.'
                : 'No hay exámenes registrados en esta selección.'}
            </div>
          ) : (
            <div className="space-y-3">
              {activeStudentReport.examAttempts.map(({ entry, panel, parsed }) => {
                const correctCount = parsed.questionGrades.filter((q) => q.isCorrect).length;
                const totalQuestions = parsed.questionGrades.length;
                const pct =
                  parsed.maxPoints > 0
                    ? Math.round((parsed.earnedPoints / parsed.maxPoints) * 100)
                    : 0;
                const displayGrade =
                  typeof entry.gradeScore === 'number'
                    ? entry.gradeScore
                    : parsed.earnedPoints;
                const isGradingThis = gradingEntryId === entry.id;

                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/40"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-blue-950">
                          {panel?.title ?? 'Examen'} · Intento #{parsed.attemptNumber}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatDateTime(entry.createdAt)} · Correctas: {correctCount}/
                          {totalQuestions} ({pct}%)
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-xs font-mono tabular-nums font-bold text-blue-950">
                          Nota: {displayGrade}
                          {typeof entry.gradeScore !== 'number' ? ` / ${parsed.maxPoints}` : ''}
                        </span>
                        {!isGradingThis && (
                          <button
                            type="button"
                            onClick={() => {
                              setGradingEntryId(entry.id);
                              setScoreDraft(String(displayGrade));
                              setFeedbackDraft(entry.gradeFeedback ?? '');
                              setErrorMessage('');
                              setSuccessMessage('');
                            }}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Pencil className="w-3 h-3 text-sky-700" />
                            <span>Editar</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {entry.gradeFeedback && !isGradingThis && (
                      <p className="text-xs text-slate-600 border-t border-slate-200 pt-2">
                        <strong className="text-blue-950">Comentario:</strong>{' '}
                        {entry.gradeFeedback}
                      </p>
                    )}

                    {isGradingThis && (
                      <form
                        onSubmit={(e) => void handleSaveGrade(e, entry)}
                        className="rounded-lg border border-sky-200 bg-white p-3.5 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Calificación (0.0 - 100) *
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              required
                              value={scoreDraft}
                              onChange={(e) => setScoreDraft(e.target.value)}
                              className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 text-sm font-mono font-bold text-blue-950"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Comentario para esta nota
                            </label>
                            <input
                              type="text"
                              maxLength={1500}
                              value={feedbackDraft}
                              onChange={(e) => setFeedbackDraft(e.target.value)}
                              placeholder="Escribe un comentario sobre esta nota..."
                              className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm text-blue-950"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={savingGrade}
                            onClick={() => setGradingEntryId(null)}
                            className="min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={savingGrade}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {savingGrade ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                            ) : (
                              <Save className="w-3.5 h-3.5 text-sky-300" />
                            )}
                            <span>Guardar nota</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </>
    );
  };

  /* ================= LEVEL 0: ESTUDIANTES POR CURSO O POR CURSOS ================= */
  if (!enteredStudent && !enteredCourse) {
    return (
      <div className="space-y-5 campus-fade-in">
        {/* Top Mode & Filter Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setEntryView('students')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                entryView === 'students'
                  ? 'bg-blue-950 text-white shadow-xs'
                  : 'text-slate-600 hover:text-blue-950'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Estudiantes ({studentDirectory.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryView('courses')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                entryView === 'courses'
                  ? 'bg-blue-950 text-white shadow-xs'
                  : 'text-slate-600 hover:text-blue-950'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Cursos ({gradableCourses.length})</span>
            </button>
          </div>

          {entryView === 'students' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 lg:justify-end">
              <select
                aria-label="Filtrar estudiantes por curso"
                value={courseFilterId}
                onChange={(e) => setCourseFilterId(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500 sm:max-w-[260px]"
              >
                <option value="all">Todos los cursos ({gradableCourses.length})</option>
                {gradableCourses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title} ({enrollmentCountByCourseId.get(course.id) ?? 0})
                  </option>
                ))}
              </select>

              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Buscar por nombre, cédula o curso..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          )}
        </div>

        {entryView === 'students' ? (
          filteredDirectory.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              {studentDirectory.length === 0
                ? 'Aún no hay estudiantes registrados para calificar.'
                : 'No se encontraron estudiantes con el filtro seleccionado.'}
            </div>
          ) : (
            <ExpandableBox maxHeight={640} fadeTone="slate" className="rounded-xl overflow-hidden">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredDirectory.map((student) => {
                  const activeCount = student.activeCourses.length;
                  const filteredCourseMatch =
                    courseFilterId !== 'all'
                      ? student.activeCourses.find((ac) => ac.course.id === courseFilterId)
                      : null;

                  return (
                    <article
                      key={student.uid}
                      className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between hover:border-sky-300 transition-colors"
                    >
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-lg bg-blue-950 text-sky-200 flex items-center justify-center shrink-0 font-bold text-sm">
                            {student.displayName.trim().charAt(0).toUpperCase() || 'E'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm sm:text-base font-bold text-blue-950 leading-snug truncate">
                              {student.displayName}
                            </h3>
                            <p className="text-xs font-mono text-slate-500 mt-0.5">
                              C.C. {student.cedula || 'Sin documento'}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 space-y-1.5">
                          <p className="text-xs font-semibold text-sky-700">
                            {activeCount === 0
                              ? 'Sin cursos activos'
                              : activeCount === 1
                              ? '1 curso activo'
                              : `${activeCount} cursos activos`}
                          </p>
                          {filteredCourseMatch ? (
                            <p className="text-xs text-slate-600 truncate">
                              {filteredCourseMatch.course.title} ·{' '}
                              <span className="font-mono font-bold text-blue-950">
                                {filteredCourseMatch.enrollment.progressPercent}%
                              </span>
                            </p>
                          ) : activeCount > 0 ? (
                            <ul className="space-y-1">
                              {student.activeCourses.slice(0, 2).map(({ course, enrollment }) => (
                                <li
                                  key={course.id}
                                  className="text-xs text-slate-600 flex items-center justify-between gap-2"
                                >
                                  <span className="truncate">{course.title}</span>
                                  <span className="font-mono font-semibold text-blue-950 shrink-0">
                                    {enrollment.progressPercent}%
                                  </span>
                                </li>
                              ))}
                              {activeCount > 2 && (
                                <li className="text-[11px] text-slate-400 font-medium">
                                  +{activeCount - 2}{' '}
                                  {activeCount - 2 === 1 ? 'curso más' : 'cursos más'}
                                </li>
                              )}
                            </ul>
                          ) : (
                            <p className="text-xs text-slate-400">
                              Aún no tiene matrículas registradas.
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-4 pb-4 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEnteredStudentUid(student.uid);
                            setEnteredCourseId(null);
                            setSelectedPhaseId(null);
                            setSelectedActivityId(null);
                          }}
                          className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <span>Ingresar a sus cursos</span>
                          <ArrowRight className="w-4 h-4 text-sky-300" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </ExpandableBox>
          )
        ) : gradableCourses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No hay cursos disponibles para calificar actualmente.
          </div>
        ) : (
          <ExpandableBox maxHeight={640} fadeTone="slate" className="rounded-xl overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {gradableCourses.map((course) => {
                const enrolledCount = enrollmentCountByCourseId.get(course.id) ?? 0;
                return (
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
                      <div className="px-4 pt-4 pb-2 space-y-1">
                        <h3 className="text-sm sm:text-base font-bold text-blue-950 leading-snug">
                          {course.title}
                        </h3>
                        <p className="text-xs text-slate-500 font-medium">
                          {enrolledCount}{' '}
                          {enrolledCount === 1 ? 'estudiante inscrito' : 'estudiantes inscritos'}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEnteredStudentUid(null);
                          setEnteredCourseId(course.id);
                        }}
                        className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <span>Ingresar</span>
                        <ArrowRight className="w-4 h-4 text-sky-300" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </ExpandableBox>
        )}
      </div>
    );
  }

  /* ================= LEVEL 1 (STUDENT-FIRST): CALIFICACIONES Y CURSOS ACTIVOS DEL ESTUDIANTE ================= */
  if (enteredStudent && !enteredCourse) {
    const selectedGradesCourse = courseById.get(gradesCourseId) ?? null;

    return (
      <div className="space-y-6 overflow-x-hidden campus-fade-in">
        <EditorialBanner variant="classroom" className="p-5 sm:p-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-sky-300 truncate">
              Calificar · C.C. {enteredStudent.cedula || 'Sin documento'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate mt-0.5">
              {enteredStudent.displayName}
            </h2>
          </div>
        </EditorialBanner>

        <div className="pb-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setEnteredStudentUid(null);
              setErrorMessage('');
              setSuccessMessage('');
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-sky-700" />
            <span>Volver a estudiantes</span>
          </button>
          <span className="text-xs font-semibold text-slate-600">
            {enteredStudent.activeCourses.length}{' '}
            {enteredStudent.activeCourses.length === 1 ? 'curso activo' : 'cursos activos'}
          </span>
        </div>

        {/* Feedback Alerts */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-900 font-medium"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setErrorMessage('')}
              aria-label="Cerrar error"
              className="text-red-500 hover:text-red-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {successMessage && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-900 font-medium">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setSuccessMessage('')}
              aria-label="Cerrar aviso"
              className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ================= BLOQUE: CALIFICACIONES DEL CURSO ================= */}
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-blue-950">Calificaciones</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Notas de todo el curso seleccionado. Puedes editar cada calificación y dejar un comentario por nota.
                </p>
              </div>
            </div>

            {enteredStudent.activeCourses.length > 0 && (
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Seleccionar curso para ver calificaciones"
                  value={gradesCourseId}
                  onChange={(e) => {
                    setGradesCourseId(e.target.value);
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500 max-w-full sm:max-w-[290px]"
                >
                  {enteredStudent.activeCourses.map(({ course }) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>

                {studentCourseGrades.averageScore !== null && (
                  <div className="px-3 py-1.5 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                    <span className="text-sky-300">Promedio:</span>
                    <span className="font-mono tabular-nums font-bold">
                      {studentCourseGrades.averageScore}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {enteredStudent.activeCourses.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
              Este estudiante aún no tiene cursos activos para mostrar calificaciones.
            </div>
          ) : loadingGradesBlock ? (
            <div className="p-10 flex flex-col items-center justify-center gap-2.5 text-xs sm:text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
              <span>Cargando calificaciones de {selectedGradesCourse?.title ?? 'este curso'}...</span>
            </div>
          ) : studentCourseGrades.rows.length === 0 ? (
            <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
              Este curso aún no tiene actividades configuradas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs">
                    <th className="py-3 px-4 font-bold text-blue-950">Nombre</th>
                    <th className="py-3 px-4 font-bold text-blue-950 w-28 text-center">Nota</th>
                    <th className="py-3 px-4 font-bold text-blue-950">Comentario</th>
                    <th className="py-3 px-4 font-bold text-blue-950 w-36 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {studentCourseGrades.rows.map((row) => {
                    const isEditing = editingGradeBlockEntryId === row.rowKey;
                    const hasSafeLink = row.entry ? isSafeHttpsUrl(row.entry.attachmentUrl) : false;

                    return (
                      <tr
                        key={row.rowKey}
                        className={isEditing ? 'bg-sky-50/40' : 'hover:bg-slate-50/60 transition-colors'}
                      >
                        {/* Nombre */}
                        <td className="py-3 px-4 align-middle">
                          <div className="min-w-[180px]">
                            {row.subtitle && (
                              <p className="text-[11px] font-medium text-sky-700 truncate">
                                {row.subtitle}
                              </p>
                            )}
                            <p className="font-semibold text-blue-950 leading-snug">{row.title}</p>
                            {hasSafeLink && row.entry && (
                              <a
                                href={row.entry.attachmentUrl.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 hover:underline"
                              >
                                <Link2 className="w-3 h-3 shrink-0" />
                                <span>Ver enlace entregado</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            )}
                          </div>
                        </td>

                        {/* Nota (en blanco si no tiene) */}
                        <td className="py-3 px-4 align-middle text-center">
                          {isEditing ? (
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              aria-label={`Nota para ${row.title}`}
                              value={gradeBlockScoreDraft}
                              onChange={(e) => setGradeBlockScoreDraft(e.target.value)}
                              placeholder="0.0"
                              className="w-20 min-h-[34px] px-2 rounded-lg border border-sky-400 bg-white text-center text-sm font-mono font-bold text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                            />
                          ) : row.currentScore !== null ? (
                            <span className="font-mono tabular-nums font-extrabold text-blue-950">
                              {row.currentScore}
                            </span>
                          ) : (
                            <span className="inline-block min-h-[18px]" aria-label="Sin nota" />
                          )}
                        </td>

                        {/* Comentario */}
                        <td className="py-3 px-4 align-middle">
                          {isEditing ? (
                            <input
                              type="text"
                              maxLength={1500}
                              aria-label={`Comentario para ${row.title}`}
                              value={gradeBlockCommentDraft}
                              onChange={(e) => setGradeBlockCommentDraft(e.target.value)}
                              placeholder="Escribe un comentario..."
                              className="w-full min-w-[180px] min-h-[34px] px-2.5 rounded-lg border border-sky-400 bg-white text-xs sm:text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                            />
                          ) : (
                            <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed min-w-[140px]">
                              {row.comment}
                            </p>
                          )}
                        </td>

                        {/* Acción */}
                        <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={savingGradeBlock}
                                onClick={() => setEditingGradeBlockEntryId(null)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={savingGradeBlock}
                                onClick={() => void handleSaveGradeBlockRow(row)}
                                className="min-h-[32px] px-3 py-1 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {savingGradeBlock ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                                ) : (
                                  <Save className="w-3.5 h-3.5 text-sky-300" />
                                )}
                                <span>Guardar</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                startEditingGradeBlockRow(
                                  row.rowKey,
                                  row.currentScore,
                                  row.comment
                                )
                              }
                              className="min-h-[32px] px-3 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5 text-sky-700" />
                              <span>Editar</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* ================= CURSOS ACTIVOS DEL ESTUDIANTE ================= */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-600" />
            <span>Cursos activos del estudiante ({enteredStudent.activeCourses.length})</span>
          </h3>

          {enteredStudent.activeCourses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              Este estudiante aún no tiene cursos activos asignados.
            </div>
          ) : (
            <ExpandableBox maxHeight={640} fadeTone="slate" className="rounded-xl overflow-hidden">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {enteredStudent.activeCourses.map(({ course, enrollment }) => (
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
                      <div className="px-4 pt-3 pb-2 space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-semibold">
                            <span className="text-slate-500">Avance del estudiante</span>
                            <span className="font-mono tabular-nums text-blue-950">
                              {enrollment.progressPercent}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full bg-sky-600 rounded-full transition-all duration-300"
                              style={{
                                width: `${Math.min(100, Math.max(0, enrollment.progressPercent))}%`,
                              }}
                            />
                          </div>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-blue-950 leading-snug">
                          {course.title}
                        </h3>
                      </div>
                    </div>

                    <div className="p-4 pt-2">
                      <button
                        type="button"
                        onClick={() => setEnteredCourseId(course.id)}
                        className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <span>Ingresar</span>
                        <ArrowRight className="w-4 h-4 text-sky-300" />
                      </button>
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

  /* ================= INSIDE A COURSE: FASES -> ACTIVIDADES -> CALIFICACIÓN ================= */
  if (!enteredCourse) return null;

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* Top Editorial Banner matching CoursePhasesWorkspace */}
      <div
        key={`grading-banner-${selectedActivity?.id ?? selectedPhase?.id ?? enteredCourse.id}`}
        className="campus-fade-in"
      >
        {!selectedPhase ? (
          <EditorialBanner variant="classroom" className="p-5 sm:p-6">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-sky-300 truncate">
                {enteredStudent
                  ? `Calificar · ${enteredStudent.displayName} · ${getCourseCode(enteredCourse)}`
                  : `Calificar · ${getCourseCode(enteredCourse)} · ${enteredCourse.category}`}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate mt-0.5">
                {enteredCourse.title}
              </h2>
            </div>
          </EditorialBanner>
        ) : !selectedActivity ? (
          <EditorialBanner variant="classroom" className="p-5 sm:p-6">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-sky-300 truncate">
                {enteredStudent
                  ? `Calificar · ${enteredStudent.displayName} · ${enteredCourse.title}`
                  : `Calificar · ${enteredCourse.title}`}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate mt-0.5">
                {selectedPhase.title}
              </h2>
            </div>
          </EditorialBanner>
        ) : (
          <EditorialBanner variant="classroom" className="p-5 sm:p-6">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-sky-300 truncate">
                {enteredStudent
                  ? `Calificar · ${enteredStudent.displayName} · ${selectedPhase.title}`
                  : `Calificar · ${selectedPhase.title}`}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate mt-0.5">
                {selectedActivity.title}
              </h2>
            </div>
          </EditorialBanner>
        )}
      </div>

      {/* Navigation Bar matching CoursePhasesWorkspace */}
      <div className="pb-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!selectedPhase ? (
            <>
              <button
                type="button"
                onClick={() => setEnteredCourseId(null)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-sky-700" />
                <span>
                  {enteredStudent ? 'Volver a cursos del estudiante' : 'Volver a cursos'}
                </span>
              </button>
              {enteredStudent && (
                <button
                  type="button"
                  onClick={() => {
                    setEnteredCourseId(null);
                    setEnteredStudentUid(null);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold cursor-pointer transition-colors"
                >
                  Cambiar estudiante
                </button>
              )}
            </>
          ) : !selectedActivity ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedPhaseId(null);
                  setSelectedActivityId(null);
                  setSelectedStudentUid('');
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-sky-700" />
                <span>Volver a fases</span>
              </button>
              {phases.length > 1 && (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!prevPhase}
                    onClick={() => prevPhase && setSelectedPhaseId(prevPhase.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-blue-950 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Fase anterior</span>
                  </button>
                  <button
                    type="button"
                    disabled={!nextPhase}
                    onClick={() => nextPhase && setSelectedPhaseId(nextPhase.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-blue-950 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span>Siguiente fase</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedActivityId(null);
                  setSelectedStudentUid('');
                  setGradingEntryId(null);
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-sky-700" />
                <span>Volver a actividades</span>
              </button>
              {activitiesInPhase.length > 1 && (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!prevActivity}
                    onClick={() => {
                      if (prevActivity) {
                        setSelectedActivityId(prevActivity.id);
                        setGradingEntryId(null);
                      }
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-blue-950 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Actividad anterior</span>
                  </button>
                  <button
                    type="button"
                    disabled={!nextActivity}
                    onClick={() => {
                      if (nextActivity) {
                        setSelectedActivityId(nextActivity.id);
                        setGradingEntryId(null);
                      }
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-blue-950 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span>Siguiente actividad</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-900 font-medium"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="Cerrar error"
            className="text-red-500 hover:text-red-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-900 font-medium">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setSuccessMessage('')}
            aria-label="Cerrar aviso"
            className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadingCourseData ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
          <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
          <span>Cargando fases, actividades y entregas del curso...</span>
        </div>
      ) : !selectedPhase ? (
        /* ================= FASES ================= */
        <div key={`grading-phases-${enteredCourse.id}`} className="space-y-4 campus-fade-in">
          <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-600" />
            <span>Fases del curso ({phases.length})</span>
          </h3>

          {phases.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border-y border-slate-200">
              Este curso aún no tiene fases configuradas.
            </div>
          ) : (
            <ExpandableBox maxHeight={620} fadeTone="white" className="border-y border-slate-200 bg-white">
              <div className="divide-y divide-slate-200">
                {phases.map((phase, idx) => {
                  const theme = PHASE_LEFT_BARS[idx % PHASE_LEFT_BARS.length];
                  const stepNumber = String(idx + 1).padStart(2, '0');
                  const phaseActivities = nodes
                    .filter((n) => n.nodeType === 'activity' && n.parentId === phase.id)
                    .sort((a, b) => a.order - b.order);

                  return (
                    <article
                      key={phase.id}
                      className={`${theme.leftBar} px-4 sm:px-5 py-4 hover:bg-slate-50/70 transition-colors`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-4 min-w-0 flex-1">
                          <div className="w-10 shrink-0 pt-0.5 font-mono">
                            <span className={`text-lg font-extrabold leading-none ${theme.numText}`}>
                              {stepNumber}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-base font-bold text-blue-950 leading-snug">
                              {phase.title}
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">
                              {phaseActivities.length}{' '}
                              {phaseActivities.length === 1 ? 'actividad' : 'actividades'}
                              {phase.description ? ` · ${phase.description}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 sm:pl-4">
                          <button
                            type="button"
                            onClick={() => setSelectedPhaseId(phase.id)}
                            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>Ingresar a la fase</span>
                            <ArrowRight className="w-4 h-4 text-sky-300" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </ExpandableBox>
          )}
        </div>
      ) : !selectedActivity ? (
        /* ================= ACTIVIDADES DENTRO DE LA FASE ================= */
        <div key={`grading-activities-${selectedPhase.id}`} className="space-y-4 campus-fade-in">
          <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-sky-600" />
            <span>Actividades de la fase ({activitiesInPhase.length})</span>
          </h3>

          {activitiesInPhase.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border-y border-slate-200">
              Esta fase aún no tiene actividades registradas.
            </div>
          ) : (
            <ExpandableBox maxHeight={620} fadeTone="white" className="border-y border-slate-200 bg-white">
              <div className="divide-y divide-slate-200">
                {activitiesInPhase.map((activity, idx) => {
                  const theme = ACTIVITY_LEFT_BARS[idx % ACTIVITY_LEFT_BARS.length];
                  const stepNumber = String(idx + 1).padStart(2, '0');
                  const childPanels = allPanels.filter((p) => p.parentId === activity.id);
                  const childPanelIds = new Set(childPanels.map((p) => p.id));

                  // If we entered from a specific student, show that student's exact read/submissions stats
                  const studentEnrollmentForCourse = enteredStudentUid
                    ? courseEnrollments.find((e) => e.userId === enteredStudentUid) ?? null
                    : null;

                  let subtitle: React.ReactNode;
                  if (studentEnrollmentForCourse) {
                    const readCount = childPanels.filter((p) =>
                      isPanelReadByStudent(
                        studentEnrollmentForCourse,
                        p.id,
                        studentEnrollmentForCourse.userId
                      )
                    ).length;
                    const studentSubs = entries.filter(
                      (e) =>
                        e.authorUid === studentEnrollmentForCourse.userId &&
                        e.entryType === 'submission' &&
                        childPanelIds.has(e.panelId)
                    );
                    const worksCount = studentSubs.filter(
                      (e) => !parseExamAttemptContent(e.content)
                    ).length;
                    const examsCount = studentSubs.filter((e) =>
                      Boolean(parseExamAttemptContent(e.content))
                    ).length;
                    const allRead = childPanels.length > 0 && readCount === childPanels.length;

                    subtitle = (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            allRead ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {allRead ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {readCount}/{childPanels.length} secciones vistas
                          </span>
                        </span>
                        <span className="text-slate-300">·</span>
                        <span>
                          {worksCount} {worksCount === 1 ? 'trabajo' : 'trabajos'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-sky-700 font-semibold">
                          {examsCount} {examsCount === 1 ? 'examen' : 'exámenes'}
                        </span>
                      </span>
                    );
                  } else {
                    const submissionsCount = entries.filter(
                      (e) => e.entryType === 'submission' && childPanelIds.has(e.panelId)
                    ).length;
                    subtitle = `${childPanels.length} ${
                      childPanels.length === 1 ? 'sección' : 'secciones'
                    } · ${submissionsCount} ${
                      submissionsCount === 1
                        ? 'entrega o examen registrado'
                        : 'entregas o exámenes registrados'
                    }`;
                  }

                  return (
                    <article
                      key={activity.id}
                      className={`${theme.leftBar} px-4 sm:px-5 py-4 hover:bg-slate-50/70 transition-colors`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-4 min-w-0 flex-1">
                          <div className="w-10 shrink-0 pt-0.5 font-mono">
                            <span className={`text-lg font-extrabold leading-none ${theme.numText}`}>
                              {stepNumber}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-base font-bold text-blue-950 leading-snug">
                              {activity.title}
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
                          </div>
                        </div>

                        <div className="shrink-0 sm:pl-4">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedActivityId(activity.id);
                              setSelectedStudentUid('');
                            }}
                            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>Ingresar a la actividad</span>
                            <ArrowRight className="w-4 h-4 text-sky-300" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </ExpandableBox>
          )}
        </div>
      ) : enteredStudent ? (
        /* ================= ACTIVIDAD (STUDENT-FIRST): CALIFICACIÓN DIRECTA DEL ESTUDIANTE ================= */
        <section
          key={`grading-student-detail-${selectedActivity.id}-${enteredStudent.uid}`}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6 campus-fade-in"
        >
          {renderStudentGradingReport()}
        </section>
      ) : (
        /* ================= ACTIVIDAD (COURSE-FIRST): LISTA DE ESTUDIANTES Y CALIFICACIÓN ================= */
        <div
          key={`grading-students-${selectedActivity.id}`}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start campus-fade-in"
        >
          {/* Students List */}
          <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <h3 className="text-sm font-bold text-blue-950">
                Estudiantes del curso ({courseEnrollments.length})
              </h3>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={activityStudentSearch}
                  onChange={(e) => setActivityStudentSearch(e.target.value)}
                  placeholder="Buscar estudiante por nombre o cédula..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-slate-300 text-xs sm:text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {filteredCourseEnrollments.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                {courseEnrollments.length === 0
                  ? 'Aún no hay estudiantes matriculados en este curso.'
                  : 'No se encontraron estudiantes con ese criterio.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
                {filteredCourseEnrollments.map((enr) => {
                  const user = userByUid.get(enr.userId);
                  const displayName = user?.displayName || enr.userName;
                  const cedula = user?.cedula || enr.userCedula;
                  const isSelected = selectedStudentUid === enr.userId;

                  const totalActPanels = panelsInSelectedActivity.length;
                  const readActPanels = panelsInSelectedActivity.filter((p) =>
                    isPanelReadByStudent(enr, p.id, enr.userId)
                  ).length;
                  const allRead = totalActPanels > 0 && readActPanels === totalActPanels;

                  const actPanelIds = new Set(panelsInSelectedActivity.map((p) => p.id));
                  const actEntries = entries.filter(
                    (item) =>
                      item.authorUid === enr.userId &&
                      item.entryType === 'submission' &&
                      actPanelIds.has(item.panelId)
                  );
                  const worksCount = actEntries.filter(
                    (item) => !parseExamAttemptContent(item.content)
                  ).length;
                  const examsCount = actEntries.filter((item) =>
                    Boolean(parseExamAttemptContent(item.content))
                  ).length;

                  return (
                    <button
                      key={enr.id}
                      type="button"
                      onClick={() => {
                        setSelectedStudentUid(enr.userId);
                        setGradingEntryId(null);
                        setErrorMessage('');
                        setSuccessMessage('');
                      }}
                      className={`w-full p-4 text-left transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'bg-sky-50/90 border-l-4 border-l-sky-600'
                          : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-bold text-blue-950 truncate">{displayName}</p>
                        <p className="text-xs font-mono text-slate-500">C.C. {cedula}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold">
                          <span
                            className={`inline-flex items-center gap-1 ${
                              allRead ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {allRead ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {readActPanels}/{totalActPanels} vistas
                            </span>
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">
                            {worksCount} {worksCount === 1 ? 'trabajo' : 'trabajos'}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-sky-700">
                            {examsCount} {examsCount === 1 ? 'examen' : 'exámenes'}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-bold text-blue-950 shrink-0">
                        {enr.progressPercent}%
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Selected Student Grading Detail */}
          <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
            {renderStudentGradingReport()}
          </section>
        </div>
      )}
    </div>
  );
}
