import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  ClipboardCheck,
  Clock,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileText,
  FolderKanban,
  Layers,
  Library,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { buildDefaultCourseStructure } from '../campus/defaultStructure';
import { EditorialBanner } from './CampusVisuals';
import { reportPlatformError } from '../campus/errorTracker';
import {
  createCoursePanelEntry,
  createCourseStructureNode,
  deleteCoursePanelEntry,
  deleteCourseStructureNodes,
  gradeCoursePanelSubmission,
  listCourseLessons,
  listCoursePanelEntries,
  listCourseStructureNodes,
  seedCourseStructureNodes,
  syncEnrollmentReadBlocks,
  updateCoursePanelEntry,
  updateCourseStructureNode,
  type CourseFormPayload,
  type StructureNodePayload,
} from '../campus/firestoreCampus';
import {
  CAMPUS_COVER_OPTIONS,
  COURSE_CATEGORIES,
  COURSE_LEVELS,
  COURSE_PANEL_OPTIONS,
  createEmptyExamQuestion,
  getCourseCode,
  parseExamAttemptContent,
  parseExamConfig,
  serializeExamAttemptContent,
  serializeExamConfig,
  type AuditTargetType,
  type CampusCourse,
  type CampusEnrollment,
  type CampusUserProfile,
  type CourseCategory,
  type CourseLevel,
  type CoursePanelEntry,
  type CoursePanelType,
  type CourseStructureNode,
  type ExamAttemptRecord,
  type ExamConfig,
} from '../campus/types';
import { ExamConfigEditor, ExamPanelView } from './ExamPanelWorkspace';
import ExpandableBox from './ExpandableBox';
import WordRichEditor, { WordRichContentView } from './WordRichEditor';

interface CoursePhasesWorkspaceProps {
  course: CampusCourse;
  profile: CampusUserProfile;
  enrollment?: CampusEnrollment | null;
  canEdit: boolean;
  onBack: () => void;
  onEnrollmentUpdated?: (enrollment: CampusEnrollment) => void;
  onCourseUpdated?: (course: CampusCourse, payload: CourseFormPayload) => Promise<void>;
  onMoveCourseToTemplates?: (course: CampusCourse) => Promise<void>;
  onDeleteCourse?: (course: CampusCourse) => Promise<void>;
  onAudit?: (entry: {
    action: string;
    targetType: AuditTargetType;
    targetName: string;
    details: string;
  }) => Promise<void>;
}

interface PanelFormState {
  panelType: CoursePanelType;
  title: string;
  description: string;
  content: string;
  resourceUrl: string;
  dueDate: string;
  quizQuestion: string;
  quizOptions: string[];
  quizCorrectIndex: number;
  examConfig: ExamConfig;
}

function emptyPanelForm(panelType: CoursePanelType = 'lectura'): PanelFormState {
  return {
    panelType,
    title: '',
    description: '',
    content: '',
    resourceUrl: '',
    dueDate: '',
    quizQuestion: '',
    quizOptions: ['', '', '', ''],
    quizCorrectIndex: 0,
    examConfig: {
      isActive: false,
      maxAttempts: 2,
      durationMinutes: 20,
      questions: [createEmptyExamQuestion(1, 5.0)],
    },
  };
}

function panelTypeLabel(type: CoursePanelType | ''): string {
  return COURSE_PANEL_OPTIONS.find((opt) => opt.type === type)?.label ?? 'Contenido';
}

function PanelTypeIcon({
  type,
  className = 'w-4 h-4',
}: {
  type: CoursePanelType | '';
  className?: string;
}) {
  switch (type) {
    case 'lectura':
      return <BookOpen className={className} />;
    case 'guia':
      return <FileText className={className} />;
    case 'examen':
      return <ClipboardCheck className={className} />;
    case 'entrega':
      return <Upload className={className} />;
    case 'entrega_final':
      return <FileCheck2 className={className} />;
    case 'biblioteca':
      return <Library className={className} />;
    case 'foro':
      return <MessageSquare className={className} />;
    case 'video':
      return <Video className={className} />;
    default:
      return <BookMarked className={className} />;
  }
}

function panelAccentClasses(type: CoursePanelType | ''): {
  text: string;
  leftBar: string;
  underline: string;
  iconText: string;
} {
  switch (type) {
    case 'lectura':
      return {
        text: 'text-sky-700',
        leftBar: 'border-l-4 border-l-sky-600',
        underline: 'border-b-sky-600',
        iconText: 'text-sky-600',
      };
    case 'guia':
      return {
        text: 'text-indigo-700',
        leftBar: 'border-l-4 border-l-indigo-600',
        underline: 'border-b-indigo-600',
        iconText: 'text-indigo-600',
      };
    case 'examen':
      return {
        text: 'text-amber-700',
        leftBar: 'border-l-4 border-l-amber-500',
        underline: 'border-b-amber-500',
        iconText: 'text-amber-600',
      };
    case 'entrega':
      return {
        text: 'text-emerald-700',
        leftBar: 'border-l-4 border-l-emerald-600',
        underline: 'border-b-emerald-600',
        iconText: 'text-emerald-600',
      };
    case 'entrega_final':
      return {
        text: 'text-teal-800',
        leftBar: 'border-l-4 border-l-teal-700',
        underline: 'border-b-teal-700',
        iconText: 'text-teal-700',
      };
    case 'biblioteca':
      return {
        text: 'text-violet-700',
        leftBar: 'border-l-4 border-l-violet-600',
        underline: 'border-b-violet-600',
        iconText: 'text-violet-600',
      };
    case 'foro':
      return {
        text: 'text-blue-800',
        leftBar: 'border-l-4 border-l-blue-700',
        underline: 'border-b-blue-700',
        iconText: 'text-blue-700',
      };
    case 'video':
      return {
        text: 'text-rose-700',
        leftBar: 'border-l-4 border-l-rose-600',
        underline: 'border-b-rose-600',
        iconText: 'text-rose-600',
      };
    default:
      return {
        text: 'text-slate-600',
        leftBar: 'border-l-4 border-l-slate-400',
        underline: 'border-b-slate-500',
        iconText: 'text-slate-500',
      };
  }
}

const PHASE_THEMES = [
  {
    leftBar: 'border-l-4 border-l-blue-900',
    numText: 'text-blue-950',
    stageText: 'text-blue-800',
    stageLabel: 'Etapa inicial',
  },
  {
    leftBar: 'border-l-4 border-l-sky-600',
    numText: 'text-sky-700',
    stageText: 'text-sky-700',
    stageLabel: 'Desarrollo',
  },
  {
    leftBar: 'border-l-4 border-l-emerald-600',
    numText: 'text-emerald-700',
    stageText: 'text-emerald-700',
    stageLabel: 'Aplicación',
  },
  {
    leftBar: 'border-l-4 border-l-indigo-600',
    numText: 'text-indigo-700',
    stageText: 'text-indigo-700',
    stageLabel: 'Profundización',
  },
  {
    leftBar: 'border-l-4 border-l-amber-600',
    numText: 'text-amber-700',
    stageText: 'text-amber-700',
    stageLabel: 'Cierre y evaluación',
  },
];

function getPhaseTheme(index: number, total: number) {
  if (total > 1 && index === total - 1) {
    return PHASE_THEMES[PHASE_THEMES.length - 1];
  }
  return PHASE_THEMES[index % (PHASE_THEMES.length - 1)];
}

const ACTIVITY_THEMES = [
  {
    leftBar: 'border-l-4 border-l-teal-600',
    numText: 'text-teal-800',
    labelText: 'text-teal-700',
  },
  {
    leftBar: 'border-l-4 border-l-sky-600',
    numText: 'text-sky-800',
    labelText: 'text-sky-700',
  },
  {
    leftBar: 'border-l-4 border-l-violet-600',
    numText: 'text-violet-800',
    labelText: 'text-violet-700',
  },
  {
    leftBar: 'border-l-4 border-l-amber-500',
    numText: 'text-amber-800',
    labelText: 'text-amber-700',
  },
];

function getActivityTheme(index: number) {
  return ACTIVITY_THEMES[index % ACTIVITY_THEMES.length];
}

function isSafeHttpsUrl(value: string): boolean {
  const trimmed = value.trim();
  return /^https:\/\/[^\s]+$/i.test(trimmed);
}

const SUBMISSION_EDIT_WINDOW_MS = 5 * 60 * 1000;

function getRemainingSubmissionEditSeconds(createdAt: Date | null, nowMs: number): number {
  if (!createdAt) return 0;
  const elapsedMs = Math.max(0, nowMs - createdAt.getTime());
  const remainingMs = SUBMISSION_EDIT_WINDOW_MS - elapsedMs;
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

function formatCountdownMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatEntryDate(date: Date | null): string {
  if (!date) return 'Reciente';
  return date.toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function CoursePhasesWorkspace({
  course,
  profile,
  enrollment = null,
  canEdit,
  onBack,
  onEnrollmentUpdated,
  onCourseUpdated,
  onMoveCourseToTemplates,
  onDeleteCourse,
  onAudit,
}: CoursePhasesWorkspaceProps) {
  const [nodes, setNodes] = useState<CourseStructureNode[]>([]);
  const [entries, setEntries] = useState<CoursePanelEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Navigation within the course: null -> Fases; phaseId -> Actividades; activityId -> Paneles
  const [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [navSlideDir, setNavSlideDir] = useState<'forward' | 'backward'>('forward');
  const [panelSlideDir, setPanelSlideDir] = useState<'forward' | 'backward'>('forward');
  const [hasNavigated, setHasNavigated] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const panelStripRef = useRef<HTMLDivElement | null>(null);

  // Teacher-only top-right "Editar" mode toggle
  const [editMode, setEditMode] = useState(false);

  // Title-first expandable info states for headers and phase/activity rows
  const [expandedBannerInfo, setExpandedBannerInfo] = useState(false);
  const [expandedNodeInfoIds, setExpandedNodeInfoIds] = useState<Record<string, boolean>>({});

  const toggleNodeInfo = (nodeId: string) => {
    setExpandedNodeInfoIds((prev) => ({
      ...prev,
      [nodeId]: !prev[nodeId],
    }));
  };

  // Inline course metadata editor (available in editMode on Level 1)
  const [showCourseMetaEditor, setShowCourseMetaEditor] = useState(false);
  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState(false);
  const [courseMetaDraft, setCourseMetaDraft] = useState<CourseFormPayload>(() => ({
    title: course.title,
    category: course.category,
    level: course.level,
    duration: course.duration,
    instructorName: course.instructorName,
    priceLabel: course.priceLabel,
    summary: course.summary,
    description: course.description,
    coverImage: course.coverImage,
    isPublished: course.isPublished,
    startDate: course.startDate ?? '',
    endDate: course.endDate ?? '',
  }));

  // Inline forms for Phase / Activity / Panel creation & editing
  const [showAddPhase, setShowAddPhase] = useState(false);
  const [newPhaseTitle, setNewPhaseTitle] = useState('');
  const [newPhaseDesc, setNewPhaseDesc] = useState('');

  const [showAddActivity, setShowAddActivity] = useState(false);
  const [newActivityTitle, setNewActivityTitle] = useState('');
  const [newActivityDesc, setNewActivityDesc] = useState('');

  const [showAddPanel, setShowAddPanel] = useState(false);
  const [newPanelForm, setNewPanelForm] = useState<PanelFormState>(() => emptyPanelForm('lectura'));

  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editSimpleTitle, setEditSimpleTitle] = useState('');
  const [editSimpleDesc, setEditSimpleDesc] = useState('');
  const [editPanelForm, setEditPanelForm] = useState<PanelFormState>(() =>
    emptyPanelForm('lectura')
  );

  const [confirmDeleteNodeId, setConfirmDeleteNodeId] = useState<string | null>(null);

  // Student / Teacher interactive states inside Panels
  const [entryTextByPanel, setEntryTextByPanel] = useState<Record<string, string>>({});
  const [entryUrlByPanel, setEntryUrlByPanel] = useState<Record<string, string>>({});
  const [submittingPanelId, setSubmittingPanelId] = useState<string | null>(null);

  // 5-minute student submission edit window state
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editEntryText, setEditEntryText] = useState('');
  const [editEntryUrl, setEditEntryUrl] = useState('');

  // Teacher submission grading state (modo profesor)
  const [gradingEntryId, setGradingEntryId] = useState<string | null>(null);
  const [gradeScoreDraft, setGradeScoreDraft] = useState('5.0');
  const [gradeFeedbackDraft, setGradeFeedbackDraft] = useState('');

  // "Leído" & "Trabajos hechos" state per block/node
  const readStorageKey = `ulep_read_nodes_${profile.uid}_${course.id}`;
  const [readNodeIds, setReadNodeIds] = useState<string[]>(() => {
    const initial = new Set<string>(enrollment?.completedLessonIds ?? []);
    try {
      const stored = window.localStorage.getItem(readStorageKey);
      if (stored) {
        const parsed = JSON.parse(stored) as unknown;
        if (Array.isArray(parsed)) {
          parsed.forEach((id) => {
            if (typeof id === 'string' && id.trim()) initial.add(id.trim());
          });
        }
      }
    } catch {
      // Ignore storage errors
    }
    return Array.from(initial);
  });

  useEffect(() => {
    const next = new Set<string>(enrollment?.completedLessonIds ?? []);
    try {
      const stored = window.localStorage.getItem(readStorageKey);
      if (stored) {
        const parsed = JSON.parse(stored) as unknown;
        if (Array.isArray(parsed)) {
          parsed.forEach((id) => {
            if (typeof id === 'string' && id.trim()) next.add(id.trim());
          });
        }
      }
    } catch {
      // Ignore storage errors
    }
    setReadNodeIds(Array.from(next));
  }, [course.id, enrollment?.completedLessonIds, readStorageKey]);

  // Live 1-second ticker while any submission is within the 5-minute edit window
  useEffect(() => {
    const hasEditableSubmission = entries.some(
      (e) =>
        e.entryType === 'submission' &&
        e.createdAt &&
        Date.now() - e.createdAt.getTime() < SUBMISSION_EDIT_WINDOW_MS + 2000
    );
    if (!hasEditableSubmission) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      const tick = Date.now();
      setNowMs(tick);
      if (!canEdit && editingEntryId) {
        const currentEditEntry = entries.find((item) => item.id === editingEntryId);
        if (
          currentEditEntry &&
          getRemainingSubmissionEditSeconds(currentEditEntry.createdAt, tick) <= 0
        ) {
          setEditingEntryId(null);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [canEdit, editingEntryId, entries]);

  // Tracks if Firestore course had 0 structure_nodes and we synthesized defaults in memory
  const synthesizedRef = useRef(false);

  const hasAccess = canEdit || Boolean(enrollment);

  useEffect(() => {
    setCourseMetaDraft({
      title: course.title,
      category: course.category,
      level: course.level,
      duration: course.duration,
      instructorName: course.instructorName,
      priceLabel: course.priceLabel,
      summary: course.summary,
      description: course.description,
      coverImage: course.coverImage,
      isPublished: course.isPublished,
      startDate: course.startDate ?? '',
      endDate: course.endDate ?? '',
    });
  }, [course]);

  const loadWorkspaceData = useCallback(async () => {
    if (!hasAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFeedback(null);
    try {
      const [loadedNodes, loadedEntries] = await Promise.all([
        listCourseStructureNodes(course.id),
        listCoursePanelEntries(course.id, profile.uid, canEdit),
      ]);
      if (loadedNodes.length === 0) {
        const fallbackLessons = await listCourseLessons(course.id);
        const defaults = buildDefaultCourseStructure(course, fallbackLessons);
        synthesizedRef.current = true;
        setNodes(defaults);
      } else {
        synthesizedRef.current = false;
        setNodes(loadedNodes);
      }
      setEntries(loadedEntries);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'No fue posible cargar la estructura del curso.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  }, [canEdit, course, hasAccess, profile.uid]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const [activityReadNoticeOpen, setActivityReadNoticeOpen] = useState(false);

  // Show reminder notice on screen whenever a student opens an activity
  useEffect(() => {
    if (selectedActivityId && !canEdit) {
      setActivityReadNoticeOpen(true);
    } else {
      setActivityReadNoticeOpen(false);
    }
  }, [selectedActivityId, canEdit]);

  // Reset sub-level navigation when switching courses
  useEffect(() => {
    setSelectedPhaseId(null);
    setSelectedActivityId(null);
    setActivityReadNoticeOpen(false);
    setSearchQuery('');
    setEditMode(false);
    setShowAddPhase(false);
    setShowAddActivity(false);
    setShowAddPanel(false);
    setEditingNodeId(null);
    setExpandedBannerInfo(false);
    setExpandedNodeInfoIds({});
  }, [course.id]);

  // Ensures synthesized default structure is saved to Firestore before the first teacher write
  const ensureStructurePersisted = useCallback(async () => {
    if (synthesizedRef.current) {
      await seedCourseStructureNodes(course.id, nodes);
      synthesizedRef.current = false;
    }
  }, [course.id, nodes]);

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

  const activitiesInSelectedPhase = useMemo(
    () =>
      selectedPhaseId
        ? nodes
            .filter((n) => n.nodeType === 'activity' && n.parentId === selectedPhaseId)
            .sort((a, b) => a.order - b.order)
        : [],
    [nodes, selectedPhaseId]
  );

  const selectedActivity = useMemo(
    () => activitiesInSelectedPhase.find((a) => a.id === selectedActivityId) ?? null,
    [activitiesInSelectedPhase, selectedActivityId]
  );

  const panelsInSelectedActivity = useMemo(
    () =>
      selectedActivityId
        ? nodes
            .filter((n) => n.nodeType === 'panel' && n.parentId === selectedActivityId)
            .sort((a, b) => a.order - b.order)
        : [],
    [nodes, selectedActivityId]
  );

  const allPanels = useMemo(
    () =>
      nodes
        .filter((n) => n.nodeType === 'panel')
        .sort((a, b) => a.order - b.order),
    [nodes]
  );

  const readNodeSet = useMemo(() => {
    return new Set<string>(readNodeIds);
  }, [readNodeIds]);

  const checkIsPanelCompleted = useCallback(
    (
      panelNode: Pick<CourseStructureNode, 'id' | 'panelType'>,
      customReadSet: Set<string>,
      customEntries: CoursePanelEntry[]
    ): boolean => {
      if (panelNode.panelType === 'entrega' || panelNode.panelType === 'entrega_final') {
        return customEntries.some(
          (entry) =>
            entry.panelId === panelNode.id &&
            entry.entryType === 'submission' &&
            parseExamAttemptContent(entry.content) === null &&
            (canEdit || entry.authorUid === profile.uid)
        );
      }
      if (panelNode.panelType === 'examen') {
        return customEntries.some(
          (entry) =>
            entry.panelId === panelNode.id &&
            parseExamAttemptContent(entry.content) !== null &&
            (canEdit || entry.authorUid === profile.uid)
        );
      }
      if (panelNode.panelType === 'foro') {
        return (
          customReadSet.has(panelNode.id) ||
          customEntries.some(
            (entry) =>
              entry.panelId === panelNode.id &&
              entry.entryType === 'forum_post' &&
              (canEdit || entry.authorUid === profile.uid)
          )
        );
      }
      return customReadSet.has(panelNode.id);
    },
    [canEdit, profile.uid]
  );

  const isPanelRead = useCallback(
    (panelId: string): boolean => {
      const panelNode = nodes.find((n) => n.id === panelId && n.nodeType === 'panel');
      if (!panelNode) return readNodeSet.has(panelId);
      return checkIsPanelCompleted(panelNode, readNodeSet, entries);
    },
    [checkIsPanelCompleted, entries, nodes, readNodeSet]
  );

  const isActivityRead = useCallback(
    (activityId: string): boolean => {
      const childPanels = nodes.filter(
        (n) => n.nodeType === 'panel' && n.parentId === activityId
      );
      return childPanels.length > 0 && childPanels.every((p) => isPanelRead(p.id));
    },
    [isPanelRead, nodes]
  );

  const isPhaseRead = useCallback(
    (phaseId: string): boolean => {
      const childActivities = nodes.filter(
        (n) => n.nodeType === 'activity' && n.parentId === phaseId
      );
      if (childActivities.length === 0) return false;
      return childActivities.every((act) => isActivityRead(act.id));
    },
    [isActivityRead, nodes]
  );

  const persistAndSyncReadNodes = useCallback(
    async (nextIds: string[], overrideEntries?: CoursePanelEntry[]) => {
      const uniqueIds = Array.from(new Set(nextIds.filter(Boolean)));
      setReadNodeIds(uniqueIds);
      try {
        window.localStorage.setItem(readStorageKey, JSON.stringify(uniqueIds));
      } catch {
        // Ignore storage errors
      }

      if (!enrollment) return;
      const activeEntries = overrideEntries ?? entries;
      const nextSet = new Set<string>(uniqueIds);
      const completedPanelIds = allPanels
        .filter((p) => checkIsPanelCompleted(p, nextSet, activeEntries))
        .map((p) => p.id);
      const totalBlocks = allPanels.length > 0 ? allPanels.length : Math.max(phases.length, 1);
      const completedBlocks =
        allPanels.length > 0
          ? completedPanelIds.length
          : phases.filter((ph) => nextSet.has(ph.id)).length;
      const nextPercent =
        totalBlocks > 0 ? Math.min(100, Math.round((completedBlocks / totalBlocks) * 100)) : 0;

      try {
        const updatedEnrollment = await syncEnrollmentReadBlocks({
          enrollment,
          completedIds: completedPanelIds,
          progressPercent: nextPercent,
        });
        onEnrollmentUpdated?.(updatedEnrollment);
      } catch {
        // Local state already updated
      }
    },
    [
      allPanels,
      checkIsPanelCompleted,
      enrollment,
      entries,
      onEnrollmentUpdated,
      phases,
      readStorageKey,
    ]
  );

  const handleToggleBlockRead = async (node: CourseStructureNode) => {
    if (
      node.nodeType !== 'panel' ||
      node.panelType === 'entrega' ||
      node.panelType === 'entrega_final' ||
      node.panelType === 'examen'
    ) {
      return;
    }
    const nextSet = new Set<string>(readNodeIds);
    if (isPanelRead(node.id) && nextSet.has(node.id)) {
      nextSet.delete(node.id);
    } else {
      nextSet.add(node.id);
    }
    await persistAndSyncReadNodes(Array.from(nextSet));
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredPhases = useMemo(() => {
    if (!normalizedQuery) return phases;
    return phases.filter((phase) => {
      if (
        phase.title.toLowerCase().includes(normalizedQuery) ||
        phase.description.toLowerCase().includes(normalizedQuery)
      ) {
        return true;
      }
      const childActs = nodes.filter(
        (n) => n.nodeType === 'activity' && n.parentId === phase.id
      );
      return childActs.some(
        (act) =>
          act.title.toLowerCase().includes(normalizedQuery) ||
          act.description.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [nodes, normalizedQuery, phases]);

  const filteredActivities = useMemo(() => {
    if (!normalizedQuery) return activitiesInSelectedPhase;
    return activitiesInSelectedPhase.filter((act) => {
      if (
        act.title.toLowerCase().includes(normalizedQuery) ||
        act.description.toLowerCase().includes(normalizedQuery)
      ) {
        return true;
      }
      const childPanels = nodes.filter(
        (n) => n.nodeType === 'panel' && n.parentId === act.id
      );
      return childPanels.some(
        (pan) =>
          pan.title.toLowerCase().includes(normalizedQuery) ||
          panelTypeLabel(pan.panelType).toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activitiesInSelectedPhase, nodes, normalizedQuery]);

  const filteredPanels = useMemo(() => {
    if (!normalizedQuery) return panelsInSelectedActivity;
    return panelsInSelectedActivity.filter(
      (pan) =>
        pan.title.toLowerCase().includes(normalizedQuery) ||
        pan.description.toLowerCase().includes(normalizedQuery) ||
        pan.content.toLowerCase().includes(normalizedQuery) ||
        panelTypeLabel(pan.panelType).toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, panelsInSelectedActivity]);

  useEffect(() => {
    if (!selectedActivityId) {
      setSelectedPanelId(null);
      return;
    }
    if (filteredPanels.length === 0) {
      setSelectedPanelId(null);
      return;
    }
    const stillExists = filteredPanels.some((p) => p.id === selectedPanelId);
    if (!stillExists) {
      setSelectedPanelId(filteredPanels[0].id);
    }
  }, [filteredPanels, selectedActivityId, selectedPanelId]);

  const activePanelIndex = useMemo(
    () => filteredPanels.findIndex((p) => p.id === selectedPanelId),
    [filteredPanels, selectedPanelId]
  );

  const activePanel =
    activePanelIndex >= 0 ? filteredPanels[activePanelIndex] : filteredPanels[0] ?? null;

  const activePanelOrderIndex = useMemo(
    () =>
      activePanel
        ? panelsInSelectedActivity.findIndex((p) => p.id === activePanel.id)
        : -1,
    [activePanel, panelsInSelectedActivity]
  );

  const scrollPanelStrip = (direction: -1 | 1) => {
    panelStripRef.current?.scrollBy({ left: direction * 280, behavior: 'smooth' });
  };

  const selectPanelItem = (panelId: string) => {
    const targetIdx = filteredPanels.findIndex((p) => p.id === panelId);
    if (targetIdx >= 0 && activePanelIndex >= 0 && targetIdx !== activePanelIndex) {
      setPanelSlideDir(targetIdx > activePanelIndex ? 'forward' : 'backward');
    } else {
      setPanelSlideDir('forward');
    }
    setSelectedPanelId(panelId);
    setEditingNodeId(null);
    setConfirmDeleteNodeId(null);
    const btn = panelStripRef.current?.querySelector<HTMLButtonElement>(
      `[data-panel-tab="${panelId}"]`
    );
    btn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  };

  const navigateToPhase = (phaseId: string, direction: 'forward' | 'backward' = 'forward') => {
    setNavSlideDir(direction);
    setHasNavigated(true);
    setSelectedPhaseId(phaseId);
    setSelectedActivityId(null);
    setSelectedPanelId(null);
    setSearchQuery('');
    setEditingNodeId(null);
    setConfirmDeleteNodeId(null);
    setShowAddActivity(false);
    setShowAddPanel(false);
  };

  const navigateToActivity = (
    activityId: string,
    direction: 'forward' | 'backward' = 'forward'
  ) => {
    setNavSlideDir(direction);
    setPanelSlideDir('forward');
    setHasNavigated(true);
    setSelectedActivityId(activityId);
    setSearchQuery('');
    setEditingNodeId(null);
    setConfirmDeleteNodeId(null);
    setShowAddPanel(false);
  };

  const handleStepBack = () => {
    setEditingNodeId(null);
    setConfirmDeleteNodeId(null);
    setSearchQuery('');
    if (selectedActivityId) {
      setNavSlideDir('backward');
      setHasNavigated(true);
      setSelectedActivityId(null);
      setSelectedPanelId(null);
      setShowAddPanel(false);
      return;
    }
    if (selectedPhaseId) {
      setNavSlideDir('backward');
      setHasNavigated(true);
      setSelectedPhaseId(null);
      setShowAddActivity(false);
      return;
    }
    onBack();
  };

  const selectedPhaseIndex = useMemo(
    () => (selectedPhaseId ? phases.findIndex((p) => p.id === selectedPhaseId) : -1),
    [phases, selectedPhaseId]
  );
  const prevPhase = selectedPhaseIndex > 0 ? phases[selectedPhaseIndex - 1] : null;
  const nextPhase =
    selectedPhaseIndex >= 0 && selectedPhaseIndex < phases.length - 1
      ? phases[selectedPhaseIndex + 1]
      : null;

  const selectedActivityIndex = useMemo(
    () =>
      selectedActivityId
        ? activitiesInSelectedPhase.findIndex((a) => a.id === selectedActivityId)
        : -1,
    [activitiesInSelectedPhase, selectedActivityId]
  );
  const prevActivity =
    selectedActivityIndex > 0 ? activitiesInSelectedPhase[selectedActivityIndex - 1] : null;
  const nextActivity =
    selectedActivityIndex >= 0 && selectedActivityIndex < activitiesInSelectedPhase.length - 1
      ? activitiesInSelectedPhase[selectedActivityIndex + 1]
      : null;

  const navSlideClass = hasNavigated
    ? navSlideDir === 'forward'
      ? 'campus-slide-forward'
      : 'campus-slide-backward'
    : '';
  const panelSlideClass =
    panelSlideDir === 'forward' ? 'campus-slide-forward' : 'campus-slide-backward';

  // --- CRUD Handlers for Phases, Activities, Panels ---
  const handleCreatePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !newPhaseTitle.trim() || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await ensureStructurePersisted();
      const nextOrder = phases.length > 0 ? Math.max(...phases.map((p) => p.order)) + 1 : 1;
      const payload: StructureNodePayload = {
        nodeType: 'phase',
        parentId: '',
        order: nextOrder,
        title: newPhaseTitle.trim(),
        description: newPhaseDesc.trim(),
        panelType: '',
        content: '',
        resourceUrl: '',
        dueDate: '',
        quizQuestion: '',
        quizOptions: [],
        quizCorrectIndex: -1,
      };
      const created = await createCourseStructureNode(course.id, payload);
      setNodes((prev) => [...prev, created]);
      setNewPhaseTitle('');
      setNewPhaseDesc('');
      setShowAddPhase(false);
      setFeedback({ type: 'success', message: `Fase "${created.title}" agregada.` });
      await onAudit?.({
        action: 'CREAR_FASE',
        targetType: 'lesson',
        targetName: `${course.title} · ${created.title}`,
        details: `Se creó la fase "${created.title}" en el curso "${course.title}".`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible crear la fase.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !selectedPhaseId || !newActivityTitle.trim() || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await ensureStructurePersisted();
      const nextOrder =
        activitiesInSelectedPhase.length > 0
          ? Math.max(...activitiesInSelectedPhase.map((a) => a.order)) + 1
          : 1;
      const payload: StructureNodePayload = {
        nodeType: 'activity',
        parentId: selectedPhaseId,
        order: nextOrder,
        title: newActivityTitle.trim(),
        description: newActivityDesc.trim(),
        panelType: '',
        content: '',
        resourceUrl: '',
        dueDate: '',
        quizQuestion: '',
        quizOptions: [],
        quizCorrectIndex: -1,
      };
      const created = await createCourseStructureNode(course.id, payload);
      setNodes((prev) => [...prev, created]);
      setNewActivityTitle('');
      setNewActivityDesc('');
      setShowAddActivity(false);
      setFeedback({ type: 'success', message: `Actividad "${created.title}" agregada.` });
      await onAudit?.({
        action: 'CREAR_ACTIVIDAD',
        targetType: 'lesson',
        targetName: `${course.title} · ${created.title}`,
        details: `Se agregó la actividad "${created.title}" dentro de "${selectedPhase?.title ?? 'Fase'}".`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible crear la actividad.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePanel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !selectedActivityId || !newPanelForm.title.trim() || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await ensureStructurePersisted();
      const nextOrder =
        panelsInSelectedActivity.length > 0
          ? Math.max(...panelsInSelectedActivity.map((p) => p.order)) + 1
          : 1;
      const firstQuestion =
        newPanelForm.panelType === 'examen' ? newPanelForm.examConfig.questions[0] : undefined;
      const examJson =
        newPanelForm.panelType === 'examen'
          ? serializeExamConfig(newPanelForm.examConfig)
          : '';

      const payload: StructureNodePayload = {
        nodeType: 'panel',
        parentId: selectedActivityId,
        order: nextOrder,
        title: newPanelForm.title.trim(),
        description: newPanelForm.description.trim(),
        panelType: newPanelForm.panelType,
        content: newPanelForm.content.trim(),
        resourceUrl: newPanelForm.resourceUrl.trim(),
        dueDate: newPanelForm.dueDate.trim(),
        quizQuestion: firstQuestion ? firstQuestion.question.trim() : '',
        quizOptions: firstQuestion ? firstQuestion.options : [],
        quizCorrectIndex: firstQuestion ? firstQuestion.correctIndex : -1,
        examConfigJson: examJson,
      };
      const created = await createCourseStructureNode(course.id, payload);
      setNodes((prev) => [...prev, created]);
      setSelectedPanelId(created.id);
      setNewPanelForm(emptyPanelForm('lectura'));
      setShowAddPanel(false);
      setFeedback({
        type: 'success',
        message: `Panel "${created.title}" (${panelTypeLabel(created.panelType)}) agregado.`,
      });
      await onAudit?.({
        action: 'AGREGAR_PANEL',
        targetType: 'lesson',
        targetName: `${course.title} · ${created.title}`,
        details: `Se agregó panel tipo ${panelTypeLabel(created.panelType)} en "${selectedActivity?.title ?? 'Actividad'}".`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible agregar el panel.',
      });
    } finally {
      setSaving(false);
    }
  };

  const startEditNode = (node: CourseStructureNode) => {
    if (editingNodeId === node.id) {
      setEditingNodeId(null);
      return;
    }
    setEditingNodeId(node.id);
    if (node.nodeType === 'panel') {
      const opts = [...node.quizOptions];
      while (opts.length < 4) opts.push('');
      const parsedExam = parseExamConfig(node);
      const questionsWithPads =
        parsedExam.questions.length > 0
          ? parsedExam.questions.map((q) => {
              const qOpts = [...q.options];
              while (qOpts.length < 4) qOpts.push('');
              return { ...q, options: qOpts.slice(0, 4) };
            })
          : [createEmptyExamQuestion(1, 5.0)];
      setEditPanelForm({
        panelType: (node.panelType || 'lectura') as CoursePanelType,
        title: node.title,
        description: node.description,
        content: node.content,
        resourceUrl: node.resourceUrl,
        dueDate: node.dueDate,
        quizQuestion: node.quizQuestion,
        quizOptions: opts.slice(0, 4),
        quizCorrectIndex: node.quizCorrectIndex >= 0 ? node.quizCorrectIndex : 0,
        examConfig: {
          isActive: parsedExam.isActive,
          maxAttempts: parsedExam.maxAttempts,
          durationMinutes: parsedExam.durationMinutes,
          questions: questionsWithPads,
        },
      });
    } else {
      setEditSimpleTitle(node.title);
      setEditSimpleDesc(node.description);
    }
  };

  const handleSaveSimpleNode = async (e: React.FormEvent, node: CourseStructureNode) => {
    e.preventDefault();
    if (!canEdit || !editSimpleTitle.trim() || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await ensureStructurePersisted();
      const updatePayload: Omit<StructureNodePayload, 'nodeType' | 'parentId'> = {
        order: node.order,
        title: editSimpleTitle.trim(),
        description: editSimpleDesc.trim(),
        panelType: '',
        content: '',
        resourceUrl: '',
        dueDate: '',
        quizQuestion: '',
        quizOptions: [],
        quizCorrectIndex: -1,
        examConfigJson: '',
      };
      await updateCourseStructureNode(course.id, node.id, updatePayload);
      setNodes((prev) =>
        prev.map((item) =>
          item.id === node.id
            ? {
                ...item,
                title: updatePayload.title,
                description: updatePayload.description,
                updatedAt: new Date(),
              }
            : item
        )
      );
      setEditingNodeId(null);
      setFeedback({ type: 'success', message: 'Cambios guardados.' });
      await onAudit?.({
        action: node.nodeType === 'phase' ? 'EDITAR_FASE' : 'EDITAR_ACTIVIDAD',
        targetType: 'lesson',
        targetName: `${course.title} · ${updatePayload.title}`,
        details: `Se actualizó ${node.nodeType === 'phase' ? 'la fase' : 'la actividad'} "${updatePayload.title}".`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible guardar los cambios.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePanelNode = async (e: React.FormEvent, node: CourseStructureNode) => {
    e.preventDefault();
    if (!canEdit || !editPanelForm.title.trim() || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await ensureStructurePersisted();
      const firstQuestion =
        editPanelForm.panelType === 'examen' ? editPanelForm.examConfig.questions[0] : undefined;
      const cleanedOptions = firstQuestion
        ? firstQuestion.options.map((o) => o.trim()).filter(Boolean).slice(0, 4)
        : [];
      const hasQuiz =
        editPanelForm.panelType === 'examen' &&
        Boolean(firstQuestion?.question.trim()) &&
        cleanedOptions.length >= 2;
      const examJson =
        editPanelForm.panelType === 'examen'
          ? serializeExamConfig(editPanelForm.examConfig)
          : '';

      const updatePayload: Omit<StructureNodePayload, 'nodeType' | 'parentId'> = {
        order: node.order,
        title: editPanelForm.title.trim(),
        description: editPanelForm.description.trim(),
        panelType: editPanelForm.panelType,
        content: editPanelForm.content.trim(),
        resourceUrl: editPanelForm.resourceUrl.trim(),
        dueDate: editPanelForm.dueDate.trim(),
        quizQuestion: hasQuiz && firstQuestion ? firstQuestion.question.trim() : '',
        quizOptions: hasQuiz ? cleanedOptions : [],
        quizCorrectIndex:
          hasQuiz && firstQuestion
            ? Math.max(0, Math.min(cleanedOptions.length - 1, firstQuestion.correctIndex))
            : -1,
        examConfigJson: examJson,
      };

      await updateCourseStructureNode(course.id, node.id, updatePayload);
      setNodes((prev) =>
        prev.map((item) =>
          item.id === node.id
            ? {
                ...item,
                ...updatePayload,
                updatedAt: new Date(),
              }
            : item
        )
      );
      setEditingNodeId(null);
      setFeedback({ type: 'success', message: `Panel "${updatePayload.title}" actualizado.` });
      await onAudit?.({
        action: 'EDITAR_PANEL',
        targetType: 'lesson',
        targetName: `${course.title} · ${updatePayload.title}`,
        details: `Se actualizó el panel "${updatePayload.title}" (${panelTypeLabel(updatePayload.panelType)}).`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible actualizar el panel.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleExamActive = async (node: CourseStructureNode, nextActive: boolean) => {
    if (!canEdit || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await ensureStructurePersisted();
      const currentExam = parseExamConfig(node);
      const nextExamJson = serializeExamConfig({
        ...currentExam,
        isActive: nextActive,
      });
      const updatePayload: Omit<StructureNodePayload, 'nodeType' | 'parentId'> = {
        order: node.order,
        title: node.title,
        description: node.description,
        panelType: node.panelType,
        content: node.content,
        resourceUrl: node.resourceUrl,
        dueDate: node.dueDate,
        quizQuestion: node.quizQuestion,
        quizOptions: node.quizOptions,
        quizCorrectIndex: node.quizCorrectIndex,
        examConfigJson: nextExamJson,
      };

      await updateCourseStructureNode(course.id, node.id, updatePayload);

      setNodes((prev) =>
        prev.map((item) =>
          item.id === node.id
            ? {
                ...item,
                examConfigJson: nextExamJson,
                updatedAt: new Date(),
              }
            : item
        )
      );
      setFeedback({
        type: 'success',
        message: nextActive
          ? `Examen "${node.title}" activado para los estudiantes.`
          : `Examen "${node.title}" desactivado y oculto para los estudiantes.`,
      });
      await onAudit?.({
        action: nextActive ? 'ACTIVAR_EXAMEN' : 'DESACTIVAR_EXAMEN',
        targetType: 'lesson',
        targetName: `${course.title} · ${node.title}`,
        details: `Se cambió el estado del examen "${node.title}" a ${nextActive ? 'Activo' : 'Inactivo'}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible cambiar el estado del examen.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitExamAttempt = async (
    panel: CourseStructureNode,
    record: ExamAttemptRecord
  ) => {
    setSubmittingPanelId(panel.id);
    setFeedback(null);
    try {
      const content = serializeExamAttemptContent(record);
      const created = await createCoursePanelEntry({
        courseId: course.id,
        panelId: panel.id,
        entryType: 'submission',
        author: profile,
        content,
        attachmentUrl: '',
      });
      const nextEntries = [created, ...entries];
      setEntries(nextEntries);
      await persistAndSyncReadNodes(readNodeIds, nextEntries);
      setFeedback({
        type: 'success',
        message: record.timedOut
          ? `Tiempo finalizado. Intento #${record.attemptNumber} enviado automáticamente (${record.earnedPoints}/${record.maxPoints} pts).`
          : `Intento #${record.attemptNumber} calificado: obtuviste ${record.earnedPoints} de ${record.maxPoints} pts.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'No fue posible registrar tu intento de examen.',
      });
    } finally {
      setSubmittingPanelId(null);
    }
  };

  const handleMoveNode = async (
    siblings: CourseStructureNode[],
    index: number,
    direction: -1 | 1
  ) => {
    const targetIdx = index + direction;
    if (!canEdit || targetIdx < 0 || targetIdx >= siblings.length || saving) return;
    const current = siblings[index];
    const swapWith = siblings[targetIdx];
    const orderA = current.order;
    const orderB = swapWith.order === orderA ? orderA + direction : swapWith.order;

    setSaving(true);
    setFeedback(null);
    try {
      await ensureStructurePersisted();
      const payloadCurrent: Omit<StructureNodePayload, 'nodeType' | 'parentId'> = {
        order: orderB,
        title: current.title,
        description: current.description,
        panelType: current.panelType,
        content: current.content,
        resourceUrl: current.resourceUrl,
        dueDate: current.dueDate,
        quizQuestion: current.quizQuestion,
        quizOptions: current.quizOptions,
        quizCorrectIndex: current.quizCorrectIndex,
        examConfigJson: current.examConfigJson ?? '',
      };
      const payloadSwap: Omit<StructureNodePayload, 'nodeType' | 'parentId'> = {
        order: orderA,
        title: swapWith.title,
        description: swapWith.description,
        panelType: swapWith.panelType,
        content: swapWith.content,
        resourceUrl: swapWith.resourceUrl,
        dueDate: swapWith.dueDate,
        quizQuestion: swapWith.quizQuestion,
        quizOptions: swapWith.quizOptions,
        quizCorrectIndex: swapWith.quizCorrectIndex,
        examConfigJson: swapWith.examConfigJson ?? '',
      };

      await Promise.all([
        updateCourseStructureNode(course.id, current.id, payloadCurrent),
        updateCourseStructureNode(course.id, swapWith.id, payloadSwap),
      ]);

      setNodes((prev) =>
        prev.map((item) => {
          if (item.id === current.id) return { ...item, order: orderB };
          if (item.id === swapWith.id) return { ...item, order: orderA };
          return item;
        })
      );
      await onAudit?.({
        action: 'REORDENAR_CONTENIDO',
        targetType: 'lesson',
        targetName: `${course.title} · ${current.title}`,
        details: `Se cambió la posición de "${current.title}" dentro del curso.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible reordenar el elemento.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNode = async (node: CourseStructureNode) => {
    if (!canEdit || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      await ensureStructurePersisted();
      const idsToDelete: string[] = [node.id];
      if (node.nodeType === 'phase') {
        const childActivities = nodes.filter(
          (n) => n.nodeType === 'activity' && n.parentId === node.id
        );
        for (const act of childActivities) {
          idsToDelete.push(act.id);
          const childPanels = nodes.filter(
            (n) => n.nodeType === 'panel' && n.parentId === act.id
          );
          for (const pan of childPanels) {
            idsToDelete.push(pan.id);
          }
        }
      } else if (node.nodeType === 'activity') {
        const childPanels = nodes.filter(
          (n) => n.nodeType === 'panel' && n.parentId === node.id
        );
        for (const pan of childPanels) {
          idsToDelete.push(pan.id);
        }
      }

      await deleteCourseStructureNodes(course.id, idsToDelete);

      const idSet = new Set(idsToDelete);
      setNodes((prev) => prev.filter((item) => !idSet.has(item.id)));
      setConfirmDeleteNodeId(null);
      if (editingNodeId && idSet.has(editingNodeId)) setEditingNodeId(null);
      if (selectedPhaseId && idSet.has(selectedPhaseId)) setSelectedPhaseId(null);
      if (selectedActivityId && idSet.has(selectedActivityId)) setSelectedActivityId(null);

      setFeedback({ type: 'success', message: `"${node.title}" eliminado.` });
      await onAudit?.({
        action:
          node.nodeType === 'phase'
            ? 'ELIMINAR_FASE'
            : node.nodeType === 'activity'
            ? 'ELIMINAR_ACTIVIDAD'
            : 'ELIMINAR_PANEL',
        targetType: 'lesson',
        targetName: `${course.title} · ${node.title}`,
        details: `Se eliminó "${node.title}" (${idsToDelete.length} elemento(s) en total).`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible eliminar el elemento.',
      });
    } finally {
      setSaving(false);
    }
  };

  // --- Interactive Panel Entries (Foro & Entregas) ---
  const handleCreateEntry = async (
    e: React.FormEvent,
    panel: CourseStructureNode,
    entryType: 'forum_post' | 'submission'
  ) => {
    e.preventDefault();
    const content = (entryTextByPanel[panel.id] ?? '').trim();
    const attachmentUrl = (entryUrlByPanel[panel.id] ?? '').trim();
    if (!content || submittingPanelId) return;

    if (attachmentUrl && !isSafeHttpsUrl(attachmentUrl)) {
      const msg = 'El enlace adjunto debe comenzar con https://';
      setFeedback({
        type: 'error',
        message: msg,
      });
      reportPlatformError({
        source: entryType === 'submission' ? `Entrega (${panel.title})` : `Foro (${panel.title})`,
        message: `${msg} (archivo PDF / enlace inválido)`,
        category: 'upload',
        path: `campus_courses/${course.id}/panel_entries`,
      });
      return;
    }

    setSubmittingPanelId(panel.id);
    setFeedback(null);
    try {
      const created = await createCoursePanelEntry({
        courseId: course.id,
        panelId: panel.id,
        entryType,
        author: profile,
        content,
        attachmentUrl,
      });
      const nextEntries = [created, ...entries];
      setEntries(nextEntries);
      setNowMs(Date.now());
      await persistAndSyncReadNodes(readNodeIds, nextEntries);
      setEntryTextByPanel((prev) => ({ ...prev, [panel.id]: '' }));
      setEntryUrlByPanel((prev) => ({ ...prev, [panel.id]: '' }));
      setFeedback({
        type: 'success',
        message:
          entryType === 'forum_post'
            ? 'Tu aporte fue publicado en el foro.'
            : 'Tu entrega fue registrada correctamente. Tienes 5 minutos para editarla si necesitas hacer ajustes.',
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'No fue posible registrar tu participación.';
      setFeedback({
        type: 'error',
        message: msg,
      });
      reportPlatformError({
        source: entryType === 'submission' ? `Subida de entrega (${panel.title})` : `Foro (${panel.title})`,
        message: msg,
        category: 'upload',
        path: `campus_courses/${course.id}/panel_entries`,
      });
    } finally {
      setSubmittingPanelId(null);
    }
  };

  const handleStartEditSubmissionEntry = (entry: CoursePanelEntry) => {
    const remaining = getRemainingSubmissionEditSeconds(entry.createdAt, Date.now());
    if (!canEdit && (remaining <= 0 || typeof entry.gradeScore === 'number')) {
      setFeedback({
        type: 'error',
        message:
          typeof entry.gradeScore === 'number'
            ? 'Esta entrega ya fue calificada por el profesor y no puede editarse.'
            : 'El límite de 5 minutos para editar esta entrega ya finalizó.',
      });
      return;
    }
    setEditingEntryId(entry.id);
    setEditEntryText(entry.content);
    setEditEntryUrl(entry.attachmentUrl);
  };

  const handleUpdateSubmissionEntry = async (e: React.FormEvent, entry: CoursePanelEntry) => {
    e.preventDefault();
    const cleanContent = editEntryText.trim();
    const cleanUrl = editEntryUrl.trim();
    if (!cleanContent || submittingPanelId) return;

    const remaining = getRemainingSubmissionEditSeconds(entry.createdAt, Date.now());
    if (!canEdit && (remaining <= 0 || typeof entry.gradeScore === 'number')) {
      setEditingEntryId(null);
      setFeedback({
        type: 'error',
        message:
          typeof entry.gradeScore === 'number'
            ? 'Esta entrega ya fue calificada por el profesor y no puede editarse.'
            : 'El límite de 5 minutos para editar esta entrega ha finalizado.',
      });
      return;
    }

    if (cleanUrl && !isSafeHttpsUrl(cleanUrl)) {
      const msg = 'El enlace adjunto debe comenzar con https://';
      setFeedback({
        type: 'error',
        message: msg,
      });
      reportPlatformError({
        source: 'Edición de entrega',
        message: `${msg} (archivo PDF / enlace inválido)`,
        category: 'upload',
        path: `campus_courses/${course.id}/panel_entries/${entry.id}`,
      });
      return;
    }

    setSubmittingPanelId(entry.panelId);
    setFeedback(null);
    try {
      await updateCoursePanelEntry({
        courseId: course.id,
        entryId: entry.id,
        content: cleanContent,
        attachmentUrl: cleanUrl,
      });
      setEntries((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                content: cleanContent,
                attachmentUrl: cleanUrl,
              }
            : item
        )
      );
      setEditingEntryId(null);
      setFeedback({
        type: 'success',
        message: 'Tu entrega fue actualizada correctamente.',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'No fue posible actualizar la entrega.';
      setFeedback({
        type: 'error',
        message: msg,
      });
      reportPlatformError({
        source: 'Actualización de entrega',
        message: msg,
        category: 'upload',
        path: `campus_courses/${course.id}/panel_entries/${entry.id}`,
      });
    } finally {
      setSubmittingPanelId(null);
    }
  };

  const handleStartGradeSubmission = (entry: CoursePanelEntry) => {
    if (!canEdit) return;
    setGradingEntryId(entry.id);
    setGradeScoreDraft(typeof entry.gradeScore === 'number' ? String(entry.gradeScore) : '5.0');
    setGradeFeedbackDraft(entry.gradeFeedback ?? '');
  };

  const handleSaveSubmissionGrade = async (e: React.FormEvent, entry: CoursePanelEntry) => {
    e.preventDefault();
    if (!canEdit || submittingPanelId) return;
    const numericScore = Number(gradeScoreDraft);
    if (Number.isNaN(numericScore) || numericScore < 0 || numericScore > 100) {
      setFeedback({
        type: 'error',
        message: 'Ingresa una calificación válida entre 0.0 y 100.',
      });
      return;
    }

    setSubmittingPanelId(entry.panelId);
    setFeedback(null);
    try {
      const graded = await gradeCoursePanelSubmission({
        courseId: course.id,
        entryId: entry.id,
        gradeScore: numericScore,
        gradeFeedback: gradeFeedbackDraft,
        gradedByName: profile.displayName,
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
      setFeedback({
        type: 'success',
        message: `Calificación (${graded.gradeScore}) registrada para ${entry.authorName}.`,
      });
      await onAudit?.({
        action: 'CALIFICAR_ENTREGA',
        targetType: 'student',
        targetName: `${entry.authorName} · CC ${entry.authorCedula}`,
        details: `Se calificó la entrega en "${course.title}" con nota ${graded.gradeScore}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible guardar la calificación.',
      });
    } finally {
      setSubmittingPanelId(null);
    }
  };

  const handleDeleteEntry = async (entry: CoursePanelEntry) => {
    if (submittingPanelId) return;
    if (
      !canEdit &&
      entry.entryType === 'submission' &&
      (getRemainingSubmissionEditSeconds(entry.createdAt, Date.now()) <= 0 ||
        typeof entry.gradeScore === 'number')
    ) {
      setFeedback({
        type: 'error',
        message:
          typeof entry.gradeScore === 'number'
            ? 'Esta entrega ya fue calificada y no puede eliminarse.'
            : 'No es posible editar ni eliminar la entrega después de los primeros 5 minutos.',
      });
      return;
    }
    setSubmittingPanelId(entry.panelId);
    try {
      await deleteCoursePanelEntry(course.id, entry.id);
      const nextEntries = entries.filter((item) => item.id !== entry.id);
      setEntries(nextEntries);
      if (editingEntryId === entry.id) {
        setEditingEntryId(null);
      }
      if (gradingEntryId === entry.id) {
        setGradingEntryId(null);
      }
      await persistAndSyncReadNodes(readNodeIds, nextEntries);
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No fue posible eliminar el registro.',
      });
    } finally {
      setSubmittingPanelId(null);
    }
  };

  // Access guard for unassigned students
  if (!hasAccess) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-blue-950">Curso no asignado</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Este curso debe ser asignado directamente desde el panel docente para poder ingresar a sus
          fases y actividades.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a cursos</span>
        </button>
      </div>
    );
  }

  const isFullScreenEdit = canEdit && editMode;

  return (
    <div
      className={
        isFullScreenEdit
          ? 'fixed inset-0 z-50 bg-white overflow-y-auto px-4 sm:px-8 py-5'
          : ''
      }
    >
      <div className={isFullScreenEdit ? 'w-full max-w-none space-y-5 overflow-x-hidden' : 'space-y-5 overflow-x-hidden'}>
      {/* Top Title Header directly below the menu */}
      <div
        key={`banner-${selectedActivity?.id ?? selectedPhase?.id ?? course.id}`}
        className={navSlideClass}
      >
      {!selectedPhase ? (
        <EditorialBanner variant="classroom" className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setExpandedBannerInfo((v) => !v)}
              aria-expanded={expandedBannerInfo}
              className="min-w-0 flex-1 text-left flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-sky-300 truncate">
                  {getCourseCode(course)} · {course.category}
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight group-hover:text-sky-200 transition-colors truncate">
                  {course.title}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 shrink-0">
                <span>{expandedBannerInfo ? 'Ocultar info' : 'Ver info'}</span>
                {expandedBannerInfo ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {canEdit && editMode && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCourseMetaEditor((v) => !v)}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5 text-sky-300" />
                  <span>{showCourseMetaEditor ? 'Cerrar datos' : 'Datos y fechas'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddPhase((v) => !v)}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-blue-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showAddPhase ? 'Cancelar' : 'Agregar fase'}</span>
                </button>
              </div>
            )}
          </div>

          {expandedBannerInfo && (
            <div className="mt-4 pt-4 border-t border-white/15 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-bold text-sky-300">{getCourseCode(course)}</span>
                <span className="text-blue-300">·</span>
                <span className="text-blue-100">{course.instructorName}</span>
                <span className="text-blue-300">·</span>
                <span className="text-blue-100">
                  {course.category} · {course.level} · {course.duration}
                </span>
                {(course.startDate || course.endDate) && (
                  <>
                    <span className="text-blue-300">·</span>
                    <span className="inline-flex items-center gap-1 text-blue-100">
                      <Calendar className="w-3.5 h-3.5 text-sky-300" />
                      {course.startDate || 'Sin inicio'} → {course.endDate || 'Sin cierre'}
                    </span>
                  </>
                )}
              </div>
              {course.summary && (
                <p className="text-xs sm:text-sm text-blue-100/90 max-w-3xl leading-relaxed">
                  {course.summary}
                </p>
              )}
              {course.description && course.description !== course.summary && (
                <div className="bg-white/95 text-slate-800 rounded-lg p-3 max-w-4xl">
                  <WordRichContentView content={course.description} />
                </div>
              )}
            </div>
          )}
        </EditorialBanner>
      ) : !selectedActivity ? (
        <EditorialBanner variant="classroom" className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => toggleNodeInfo(selectedPhase.id)}
              aria-expanded={Boolean(expandedNodeInfoIds[selectedPhase.id])}
              className="min-w-0 flex-1 text-left flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-sky-300 truncate">{course.title}</p>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight group-hover:text-sky-200 transition-colors truncate">
                  {selectedPhase.title}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 shrink-0">
                <span>{expandedNodeInfoIds[selectedPhase.id] ? 'Ocultar info' : 'Ver info'}</span>
                {expandedNodeInfoIds[selectedPhase.id] ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {canEdit && editMode && (
              <button
                type="button"
                onClick={() => setShowAddActivity((v) => !v)}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-blue-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddActivity ? 'Cancelar' : 'Agregar actividad'}</span>
              </button>
            )}
          </div>

          {expandedNodeInfoIds[selectedPhase.id] && (
            <div className="mt-4 pt-4 border-t border-white/15 space-y-1.5">
              <p className="text-xs font-semibold text-sky-300">{course.title}</p>
              {selectedPhase.description ? (
                <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                  {selectedPhase.description}
                </p>
              ) : (
                <p className="text-xs text-blue-200/75 italic">
                  Sin descripción adicional para esta fase.
                </p>
              )}
            </div>
          )}
        </EditorialBanner>
      ) : (
        <EditorialBanner variant="classroom" className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => toggleNodeInfo(selectedActivity.id)}
              aria-expanded={Boolean(expandedNodeInfoIds[selectedActivity.id])}
              className="min-w-0 flex-1 text-left flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-sky-300 truncate">{selectedPhase.title}</p>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight group-hover:text-sky-200 transition-colors truncate">
                  {selectedActivity.title}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 shrink-0">
                <span>
                  {expandedNodeInfoIds[selectedActivity.id] ? 'Ocultar info' : 'Ver info'}
                </span>
                {expandedNodeInfoIds[selectedActivity.id] ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {canEdit && editMode && (
              <button
                type="button"
                onClick={() => setShowAddPanel((v) => !v)}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-blue-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddPanel ? 'Cerrar formulario' : 'Agregar panel'}</span>
              </button>
            )}
          </div>

          {expandedNodeInfoIds[selectedActivity.id] && (
            <div className="mt-4 pt-4 border-t border-white/15 space-y-1.5">
              <p className="text-xs font-semibold text-sky-300">{selectedPhase.title}</p>
              {selectedActivity.description ? (
                <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
                  {selectedActivity.description}
                </p>
              ) : (
                <p className="text-xs text-blue-200/75 italic">
                  Sin descripción adicional para esta actividad.
                </p>
              )}
            </div>
          )}
        </EditorialBanner>
      )}
      </div>

      {/* Navigation & Edit Bar */}
      {(selectedPhase || canEdit) && (
        <div
          className={`pb-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 ${
            isFullScreenEdit ? 'sticky top-0 z-20 bg-white pt-1' : ''
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {selectedPhase && (
              <button
                type="button"
                onClick={handleStepBack}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver</span>
              </button>
            )}

            {selectedPhase && !selectedActivity && phases.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!prevPhase}
                  onClick={() => prevPhase && navigateToPhase(prevPhase.id, 'backward')}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Fase anterior</span>
                </button>
                <button
                  type="button"
                  disabled={!nextPhase}
                  onClick={() => nextPhase && navigateToPhase(nextPhase.id, 'forward')}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-blue-950 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span>Siguiente fase</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {selectedActivity && activitiesInSelectedPhase.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!prevActivity}
                  onClick={() => prevActivity && navigateToActivity(prevActivity.id, 'backward')}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Actividad anterior</span>
                </button>
                <button
                  type="button"
                  disabled={!nextActivity}
                  onClick={() => nextActivity && navigateToActivity(nextActivity.id, 'forward')}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-blue-950 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span>Siguiente actividad</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEditMode((prev) => {
                    const next = !prev;
                    if (!next) {
                      setShowAddPhase(false);
                      setShowAddActivity(false);
                      setShowAddPanel(false);
                      setShowCourseMetaEditor(false);
                      setEditingNodeId(null);
                      setConfirmDeleteNodeId(null);
                    }
                    return next;
                  });
                }}
                className={`min-h-[38px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  editMode
                    ? 'bg-sky-600 hover:bg-sky-700 text-white'
                    : 'bg-blue-950 hover:bg-blue-900 text-white'
                }`}
              >
                {editMode ? (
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
          )}
        </div>
      )}

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
          <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
          <span>Cargando fases y actividades del curso...</span>
        </div>
      ) : !selectedPhase ? (
        /* ================= LEVEL 1: FASES ================= */
        <div key={`level-phases-${course.id}`} className={`space-y-5 ${navSlideClass}`}>
          {/* Teacher Edit Mode: Inline Course Metadata & Dates Editor */}
          {canEdit && editMode && showCourseMetaEditor && onCourseUpdated && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCourseUpdated(course, {
                  ...courseMetaDraft,
                  isPublished: course.isPublished,
                });
                setShowCourseMetaEditor(false);
              }}
              className="bg-white rounded-2xl border border-sky-200 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-blue-950">
                  Editar información general y fechas del curso
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCourseMetaEditor(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre del curso *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={140}
                    value={courseMetaDraft.title}
                    onChange={(e) =>
                      setCourseMetaDraft({ ...courseMetaDraft, title: e.target.value })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Docente *
                  </label>
                  <input
                    type="text"
                    required
                    value={courseMetaDraft.instructorName}
                    onChange={(e) =>
                      setCourseMetaDraft({ ...courseMetaDraft, instructorName: e.target.value })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha inicio
                  </label>
                  <input
                    type="date"
                    value={courseMetaDraft.startDate ?? ''}
                    onChange={(e) =>
                      setCourseMetaDraft({ ...courseMetaDraft, startDate: e.target.value })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha cierre
                  </label>
                  <input
                    type="date"
                    value={courseMetaDraft.endDate ?? ''}
                    onChange={(e) =>
                      setCourseMetaDraft({ ...courseMetaDraft, endDate: e.target.value })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Duración *
                  </label>
                  <input
                    type="text"
                    required
                    value={courseMetaDraft.duration}
                    onChange={(e) =>
                      setCourseMetaDraft({ ...courseMetaDraft, duration: e.target.value })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Categoría
                  </label>
                  <select
                    value={courseMetaDraft.category}
                    onChange={(e) =>
                      setCourseMetaDraft({
                        ...courseMetaDraft,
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nivel</label>
                  <select
                    value={courseMetaDraft.level}
                    onChange={(e) =>
                      setCourseMetaDraft({
                        ...courseMetaDraft,
                        level: e.target.value as CourseLevel,
                      })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-sm text-blue-950"
                  >
                    {COURSE_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Portada</label>
                  <select
                    value={courseMetaDraft.coverImage}
                    onChange={(e) =>
                      setCourseMetaDraft({ ...courseMetaDraft, coverImage: e.target.value })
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
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Resumen *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={10}
                    value={courseMetaDraft.summary}
                    onChange={(e) =>
                      setCourseMetaDraft({ ...courseMetaDraft, summary: e.target.value })
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descripción completa (editor tipo Word) *
                  </label>
                  <WordRichEditor
                    value={courseMetaDraft.description}
                    onChange={(html) =>
                      setCourseMetaDraft({ ...courseMetaDraft, description: html })
                    }
                    placeholder="Redacta la descripción completa del curso con formato tipo Word, colores, tablas o imágenes..."
                    minHeight={200}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                  {onMoveCourseToTemplates && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onMoveCourseToTemplates(course);
                        onBack();
                      }}
                      className="text-xs font-semibold text-amber-700 hover:text-amber-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Pasar a plantillas</span>
                    </button>
                  )}
                  {onDeleteCourse &&
                    (confirmDeleteCourse ? (
                      <span className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteCourse(course);
                            onBack();
                          }}
                          className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirmar eliminación
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCourse(false)}
                          className="px-2.5 py-1 rounded bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCourse(true)}
                        className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar curso</span>
                      </button>
                    ))}
                </div>

                <button
                  type="submit"
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar cambios del curso</span>
                </button>
              </div>
            </form>
          )}

          {/* Teacher Edit Mode: Inline Add Phase Form */}
          {canEdit && editMode && showAddPhase && (
            <form
              onSubmit={handleCreatePhase}
              className="bg-white rounded-2xl border border-sky-300 p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-blue-950">Agregar nueva fase</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre de la fase *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPhaseTitle}
                    onChange={(e) => setNewPhaseTitle(e.target.value)}
                    placeholder={`Ej. Fase ${phases.length + 1} · Profundización`}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descripción breve
                  </label>
                  <input
                    type="text"
                    value={newPhaseDesc}
                    onChange={(e) => setNewPhaseDesc(e.target.value)}
                    placeholder="Objetivo o resumen de esta fase"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddPhase(false)}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[36px] px-4 py-1.5 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Guardar fase</span>
                </button>
              </div>
            </form>
          )}

          {/* Phases Grid */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
              <Layers className="w-4 h-4 text-sky-600" />
              <span>Fases del curso ({filteredPhases.length})</span>
            </h3>
            {canEdit && editMode && !showAddPhase && (
              <button
                type="button"
                onClick={() => setShowAddPhase(true)}
                className="min-h-[34px] px-3 py-1 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-sky-700" />
                <span>Nueva fase</span>
              </button>
            )}
          </div>

          {filteredPhases.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border-y border-slate-200">
              {phases.length === 0
                ? canEdit
                  ? 'Este curso aún no tiene fases. Presiona "Editar" arriba a la derecha para agregar la primera fase.'
                  : 'El docente aún no ha publicado fases en este curso.'
                : 'No se encontraron fases con ese criterio de búsqueda.'}
            </div>
          ) : (
            <ExpandableBox
              maxHeight={620}
              fadeTone="white"
              forceExpanded={editingNodeId !== null}
              className="border-y border-slate-200 bg-white"
            >
              <div className="divide-y divide-slate-200">
                {filteredPhases.map((phase, idx) => {
                  const phaseActivities = nodes.filter(
                    (n) => n.nodeType === 'activity' && n.parentId === phase.id
                  );
                  const isEditingThis = editingNodeId === phase.id;
                  const phaseTheme = getPhaseTheme(idx, filteredPhases.length);
                  const stepNumber = String(idx + 1).padStart(2, '0');

                  return (
                    <article
                      key={phase.id}
                      className={`${phaseTheme.leftBar} px-4 sm:px-5 py-4 hover:bg-slate-50/70 transition-colors`}
                    >
                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => void handleSaveSimpleNode(e, phase)}
                          className="space-y-3"
                        >
                          <p className="text-xs font-bold text-sky-700">Editando Fase {idx + 1}</p>
                          <input
                            type="text"
                            required
                            value={editSimpleTitle}
                            onChange={(e) => setEditSimpleTitle(e.target.value)}
                            className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                          />
                          <textarea
                            rows={2}
                            value={editSimpleDesc}
                            onChange={(e) => setEditSimpleDesc(e.target.value)}
                            placeholder="Descripción de la fase"
                            className="w-full p-2.5 rounded-lg border border-slate-300 text-xs text-blue-950"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingNodeId(null)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              disabled={saving}
                              className="px-3 py-1.5 rounded-lg bg-blue-950 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Guardar
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="flex items-start gap-4 min-w-0 flex-1">
                            <div className="w-10 shrink-0 pt-0.5 font-mono">
                              <span className={`text-lg font-extrabold leading-none ${phaseTheme.numText}`}>
                                {stepNumber}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => toggleNodeInfo(phase.id)}
                                aria-expanded={Boolean(expandedNodeInfoIds[phase.id])}
                                className="w-full text-left flex items-center justify-between gap-2 group cursor-pointer"
                              >
                                <h4 className="text-base font-bold text-blue-950 leading-snug group-hover:text-sky-700 transition-colors">
                                  {phase.title}
                                </h4>
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 shrink-0">
                                  <span>{expandedNodeInfoIds[phase.id] ? 'Ocultar info' : 'Ver info'}</span>
                                  {expandedNodeInfoIds[phase.id] ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
                                </span>
                              </button>

                              {expandedNodeInfoIds[phase.id] && (
                                <div className="mt-2 pt-2 border-t border-slate-100 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className={`font-bold ${phaseTheme.stageText}`}>
                                      {phaseTheme.stageLabel}
                                    </span>
                                    <span className="text-slate-300" aria-hidden="true">·</span>
                                    <span className="text-slate-500">
                                      {phaseActivities.length}{' '}
                                      {phaseActivities.length === 1 ? 'actividad' : 'actividades'}
                                    </span>
                                  </div>

                                  {phase.description ? (
                                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                                      {phase.description}
                                    </p>
                                  ) : (
                                    <p className="text-xs text-slate-400 italic">
                                      Sin descripción adicional para esta fase.
                                    </p>
                                  )}

                                  {phaseActivities.length > 0 && (
                                    <p className="text-xs text-slate-500">
                                      <span className="font-semibold text-slate-700">Actividades: </span>
                                      {phaseActivities.map((a) => a.title).join(' · ')}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col sm:items-end gap-2 shrink-0 sm:pl-4">
                            <button
                              type="button"
                              onClick={() => navigateToPhase(phase.id, 'forward')}
                              className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <span>Ingresar a la fase</span>
                              <ArrowRight className="w-4 h-4 text-sky-300" />
                            </button>

                            {canEdit && editMode && (
                              <div className="flex items-center justify-between sm:justify-end gap-2">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0 || saving}
                                    onClick={() => void handleMoveNode(phases, idx, -1)}
                                    title="Mover antes"
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-950 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === phases.length - 1 || saving}
                                    onClick={() => void handleMoveNode(phases, idx, 1)}
                                    title="Mover después"
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-950 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => startEditNode(phase)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-blue-950 cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  {confirmDeleteNodeId === phase.id ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => void handleDeleteNode(phase)}
                                        className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Sí
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteNodeId(null)}
                                        className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                      >
                                        No
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteNodeId(phase.id)}
                                      title="Eliminar fase"
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </ExpandableBox>
          )}
        </div>
      ) : !selectedActivity ? (
        /* ================= LEVEL 2: ACTIVIDADES DENTRO DE LA FASE ================= */
        <div key={`level-phase-${selectedPhase.id}`} className={`space-y-5 ${navSlideClass}`}>
          {/* Inline Add Activity Form */}
          {canEdit && editMode && showAddActivity && (
            <form
              onSubmit={handleCreateActivity}
              className="bg-white rounded-2xl border border-sky-300 p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-blue-950">
                Agregar actividad en {selectedPhase.title}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre de la actividad *
                  </label>
                  <input
                    type="text"
                    required
                    value={newActivityTitle}
                    onChange={(e) => setNewActivityTitle(e.target.value)}
                    placeholder={`Ej. Actividad ${activitiesInSelectedPhase.length + 1} · Taller práctico`}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descripción breve
                  </label>
                  <input
                    type="text"
                    value={newActivityDesc}
                    onChange={(e) => setNewActivityDesc(e.target.value)}
                    placeholder="Qué encontrará el estudiante en esta actividad"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddActivity(false)}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[36px] px-4 py-1.5 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Guardar actividad</span>
                </button>
              </div>
            </form>
          )}

          {/* Activities Grid */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-sky-600" />
              <span>Actividades de la fase ({filteredActivities.length})</span>
            </h3>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border-y border-slate-200">
              {activitiesInSelectedPhase.length === 0
                ? canEdit
                  ? 'Esta fase aún no tiene actividades. Activa "Editar" arriba a la derecha para agregar actividades.'
                  : 'Aún no hay actividades publicadas en esta fase.'
                : 'No se encontraron actividades con ese criterio de búsqueda.'}
            </div>
          ) : (
            <ExpandableBox
              maxHeight={620}
              fadeTone="white"
              forceExpanded={editingNodeId !== null}
              className="border-y border-slate-200 bg-white"
            >
              <div className="divide-y divide-slate-200">
                {filteredActivities.map((activity, idx) => {
                  const childPanels = nodes
                    .filter((n) => n.nodeType === 'panel' && n.parentId === activity.id)
                    .sort((a, b) => a.order - b.order);
                  const isEditingThis = editingNodeId === activity.id;
                  const actTheme = getActivityTheme(idx);

                  return (
                    <article
                      key={activity.id}
                      className={`${actTheme.leftBar} px-4 sm:px-5 py-4 hover:bg-slate-50/70 transition-colors`}
                    >
                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => void handleSaveSimpleNode(e, activity)}
                          className="space-y-3"
                        >
                          <p className="text-xs font-bold text-sky-700">
                            Editando Actividad {idx + 1}
                          </p>
                          <input
                            type="text"
                            required
                            value={editSimpleTitle}
                            onChange={(e) => setEditSimpleTitle(e.target.value)}
                            className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                          />
                          <textarea
                            rows={2}
                            value={editSimpleDesc}
                            onChange={(e) => setEditSimpleDesc(e.target.value)}
                            placeholder="Descripción de la actividad"
                            className="w-full p-2.5 rounded-lg border border-slate-300 text-xs text-blue-950"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingNodeId(null)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="submit"
                              disabled={saving}
                              className="px-3 py-1.5 rounded-lg bg-blue-950 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Guardar
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="flex items-start gap-4 min-w-0 flex-1">
                            <div className="w-10 shrink-0 pt-0.5 font-mono">
                              <span className={`text-base font-extrabold leading-none ${actTheme.numText}`}>
                                A{idx + 1}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => toggleNodeInfo(activity.id)}
                                aria-expanded={Boolean(expandedNodeInfoIds[activity.id])}
                                className="w-full text-left flex items-center justify-between gap-2 group cursor-pointer"
                              >
                                <h4 className="text-base font-bold text-blue-950 leading-snug group-hover:text-sky-700 transition-colors">
                                  {activity.title}
                                </h4>
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 shrink-0">
                                  <span>{expandedNodeInfoIds[activity.id] ? 'Ocultar info' : 'Ver info'}</span>
                                  {expandedNodeInfoIds[activity.id] ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
                                </span>
                              </button>

                              {expandedNodeInfoIds[activity.id] && (
                                <div className="mt-2 pt-2 border-t border-slate-100 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className={`font-bold ${actTheme.labelText}`}>
                                      Actividad {idx + 1}
                                    </span>
                                    <span className="text-slate-300" aria-hidden="true">·</span>
                                    <span className="text-slate-500">
                                      {childPanels.length}{' '}
                                      {childPanels.length === 1 ? 'panel' : 'paneles'}
                                    </span>
                                  </div>

                                  {activity.description ? (
                                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                                      {activity.description}
                                    </p>
                                  ) : (
                                    <p className="text-xs text-slate-400 italic">
                                      Sin descripción adicional para esta actividad.
                                    </p>
                                  )}

                                  {childPanels.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-xs">
                                      {childPanels.map((p, pIdx) => {
                                        const accent = panelAccentClasses(p.panelType);
                                        return (
                                          <React.Fragment key={p.id}>
                                            {pIdx > 0 && (
                                              <span className="text-slate-300" aria-hidden="true">·</span>
                                            )}
                                            <span className={`inline-flex items-center gap-1 font-medium ${accent.text}`}>
                                              <PanelTypeIcon type={p.panelType} className="w-3 h-3" />
                                              <span>{panelTypeLabel(p.panelType)}</span>
                                            </span>
                                          </React.Fragment>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col sm:items-end gap-2 shrink-0 sm:pl-4">
                            <button
                              type="button"
                              onClick={() => navigateToActivity(activity.id, 'forward')}
                              className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <span>Abrir actividad</span>
                              <ArrowRight className="w-4 h-4 text-sky-300" />
                            </button>

                            {canEdit && editMode && (
                              <div className="flex items-center justify-between sm:justify-end gap-2">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0 || saving}
                                    onClick={() =>
                                      void handleMoveNode(activitiesInSelectedPhase, idx, -1)
                                    }
                                    title="Mover antes"
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-950 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      idx === activitiesInSelectedPhase.length - 1 || saving
                                    }
                                    onClick={() =>
                                      void handleMoveNode(activitiesInSelectedPhase, idx, 1)
                                    }
                                    title="Mover después"
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-950 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => startEditNode(activity)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-blue-950 cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  {confirmDeleteNodeId === activity.id ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => void handleDeleteNode(activity)}
                                        className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Sí
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteNodeId(null)}
                                        className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                      >
                                        No
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteNodeId(activity.id)}
                                      title="Eliminar actividad"
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </ExpandableBox>
          )}
        </div>
      ) : (
        /* ================= LEVEL 3: PANELES DENTRO DE LA ACTIVIDAD ================= */
        <div
          key={`level-activity-${selectedActivity.id}`}
          className={`space-y-5 ${navSlideClass}`}
        >
          {/* On-screen Modal Notice when opening an activity */}
          {activityReadNoticeOpen && !canEdit && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="activity-read-notice-title"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-blue-950/60 backdrop-blur-xs"
              onClick={() => setActivityReadNoticeOpen(false)}
            >
              <div
                className="w-full max-w-md bg-white rounded-2xl border border-amber-200 shadow-2xl p-6 space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                    <AlertCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3
                      id="activity-read-notice-title"
                      className="text-base font-extrabold text-blue-950"
                    >
                      Importante para poder calificar
                    </h3>
                    <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                      Debes marcar como visto todas y cada una de las secciones de esta actividad
                      para poder calificar tu trabajo.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setActivityReadNoticeOpen(false)}
                    className="min-h-[40px] px-5 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Persistent Activity Reminder Banner */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-bold">Recuerda:</strong> debes marcar como visto todas y cada
              una de las secciones de esta actividad para poder calificar.
            </p>
          </div>

          {/* Inline Panel Builder (Teacher Edit Mode) */}
          {canEdit && editMode && showAddPanel && (
            <form
              onSubmit={handleCreatePanel}
              className="bg-white rounded-2xl border border-sky-300 p-5 space-y-4"
            >
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-blue-950">
                  Agregar panel a {selectedActivity.title}
                </h3>
                <p className="text-xs text-slate-500">
                  Selecciona el tipo de panel que deseas añadir en esta actividad:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {COURSE_PANEL_OPTIONS.map((opt) => {
                    const active = newPanelForm.panelType === opt.type;
                    return (
                      <button
                        key={opt.type}
                        type="button"
                        onClick={() =>
                          setNewPanelForm((prev) => ({ ...prev, panelType: opt.type }))
                        }
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-950 text-white border-blue-950'
                            : 'bg-slate-50 hover:bg-sky-50 text-blue-950 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <PanelTypeIcon
                            type={opt.type}
                            className={`w-3.5 h-3.5 ${active ? 'text-sky-300' : 'text-sky-600'}`}
                          />
                          <span className="truncate">{opt.label}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Título del panel *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPanelForm.title}
                    onChange={(e) =>
                      setNewPanelForm({ ...newPanelForm, title: e.target.value })
                    }
                    placeholder={`Ej. ${panelTypeLabel(newPanelForm.panelType)} · Tema principal`}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descripción corta
                  </label>
                  <input
                    type="text"
                    value={newPanelForm.description}
                    onChange={(e) =>
                      setNewPanelForm({ ...newPanelForm, description: e.target.value })
                    }
                    placeholder="Indicación breve para el estudiante"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                  />
                </div>

                {(newPanelForm.panelType === 'entrega' ||
                  newPanelForm.panelType === 'entrega_final') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fecha límite de entrega
                    </label>
                    <input
                      type="date"
                      value={newPanelForm.dueDate}
                      onChange={(e) =>
                        setNewPanelForm({ ...newPanelForm, dueDate: e.target.value })
                      }
                      className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                    />
                  </div>
                )}

                {(newPanelForm.panelType === 'guia' ||
                  newPanelForm.panelType === 'biblioteca' ||
                  newPanelForm.panelType === 'video' ||
                  newPanelForm.panelType === 'lectura') && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Enlace de recurso / guía / video (opcional, https://...)
                    </label>
                    <input
                      type="url"
                      value={newPanelForm.resourceUrl}
                      onChange={(e) =>
                        setNewPanelForm({ ...newPanelForm, resourceUrl: e.target.value })
                      }
                      placeholder="https://... (debe ser o estar en PDF)"
                      className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-sm text-blue-950"
                    />
                    <p className="mt-1 text-[11px] font-medium text-amber-700">
                      Nota: Los archivos enlazados deben ser o estar en formato PDF (.pdf).
                    </p>
                  </div>
                )}

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {newPanelForm.panelType === 'foro'
                      ? 'Consigna o pregunta detonadora del foro (editor tipo Word)'
                      : newPanelForm.panelType === 'entrega' ||
                        newPanelForm.panelType === 'entrega_final'
                      ? 'Instrucciones de entrega (editor tipo Word)'
                      : 'Contenido del panel (editor tipo Word)'}
                  </label>
                  <WordRichEditor
                    value={newPanelForm.content}
                    onChange={(html) =>
                      setNewPanelForm({ ...newPanelForm, content: html })
                    }
                    placeholder="Escribe el contenido con formato tipo Word: fuentes, tamaños, negrita, colores, tablas e imágenes..."
                    minHeight={260}
                  />
                </div>

                {newPanelForm.panelType === 'examen' && (
                  <div className="md:col-span-2">
                    <ExamConfigEditor
                      config={newPanelForm.examConfig}
                      onChange={(nextConfig) =>
                        setNewPanelForm({ ...newPanelForm, examConfig: nextConfig })
                      }
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddPanel(false)}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[36px] px-4 py-1.5 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Guardar panel</span>
                </button>
              </div>
            </form>
          )}

          {/* Flat Scrollable Underline Tabs + Clean Active Panel Surface */}
          {filteredPanels.length === 0 || !activePanel ? (
            <div className="py-10 text-center text-sm text-slate-500 border-y border-slate-200">
              {panelsInSelectedActivity.length === 0
                ? canEdit
                  ? 'Esta actividad aún no tiene paneles. Presiona "Editar" arriba a la derecha y agrega Lecturas, Guías, Exámenes, Entregas, Biblioteca o Foros.'
                  : 'Aún no hay contenido cargado en esta actividad.'
                : 'No se encontraron paneles con ese criterio de búsqueda.'}
            </div>
          ) : (() => {
            const panel = activePanel;
            const currentPos = activePanelIndex >= 0 ? activePanelIndex : 0;
            const prevPanel = currentPos > 0 ? filteredPanels[currentPos - 1] : null;
            const nextPanel =
              currentPos < filteredPanels.length - 1 ? filteredPanels[currentPos + 1] : null;
            const accent = panelAccentClasses(panel.panelType);
            const isEditingThis = editingNodeId === panel.id;
            const panelEntries = entries.filter((item) => item.panelId === panel.id);
            const forumPosts = panelEntries.filter((item) => item.entryType === 'forum_post');
            const submissions = panelEntries.filter((item) => item.entryType === 'submission');

            return (
              <div className="space-y-0">
                {/* Flat Horizontal Scrollable Item Bar */}
                <div className="flex items-center gap-2 border-b border-slate-200">
                  <button
                    type="button"
                    onClick={() => scrollPanelStrip(-1)}
                    aria-label="Deslizar paneles a la izquierda"
                    title="Deslizar a la izquierda"
                    className="w-8 h-8 shrink-0 text-slate-500 hover:text-blue-950 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div
                    ref={panelStripRef}
                    role="tablist"
                    aria-label="Paneles de la actividad"
                    className="flex-1 flex items-stretch gap-1 overflow-x-auto snap-x snap-mandatory scroll-smooth"
                  >
                    {filteredPanels.map((item) => {
                      const itemAccent = panelAccentClasses(item.panelType);
                      const isSelected = item.id === panel.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          data-panel-tab={item.id}
                          onClick={() => selectPanelItem(item.id)}
                          className={`snap-start shrink-0 px-4 py-3 border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 ${
                            isSelected
                              ? `${itemAccent.underline} text-blue-950 bg-white`
                              : 'border-b-transparent text-slate-500 hover:text-blue-950 hover:bg-slate-100/60'
                          }`}
                        >
                          <PanelTypeIcon
                            type={item.panelType}
                            className={`w-4 h-4 ${isSelected ? itemAccent.iconText : 'text-slate-400'}`}
                          />
                          <span
                            className={`text-sm ${
                              isSelected ? `font-bold ${itemAccent.text}` : 'font-semibold'
                            }`}
                          >
                            {panelTypeLabel(item.panelType)}
                          </span>
                          {isPanelRead(item.id) && (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                              aria-label="Leído"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollPanelStrip(1)}
                    aria-label="Deslizar paneles a la derecha"
                    title="Deslizar a la derecha"
                    className="w-8 h-8 shrink-0 text-slate-500 hover:text-blue-950 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Active Single Panel (Flat clean surface, no bubble nesting) */}
                <section
                  key={`panel-${panel.id}`}
                  role="tabpanel"
                  className={`bg-white border-x border-b border-slate-200 ${accent.leftBar} ${panelSlideClass}`}
                >
                    {/* Panel Header */}
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`inline-flex items-center gap-1.5 font-bold ${accent.text}`}>
                            <PanelTypeIcon type={panel.panelType} className="w-3.5 h-3.5" />
                            <span>{panelTypeLabel(panel.panelType)}</span>
                          </span>
                          {panel.dueDate && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-slate-600">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                Límite: {panel.dueDate}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-blue-950">
                          {panel.title}
                        </h3>
                        {panel.description && (
                          <p className="text-xs sm:text-sm text-slate-600">{panel.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {panel.panelType === 'entrega' ||
                        panel.panelType === 'entrega_final' ||
                        panel.panelType === 'examen' ? (
                          isPanelRead(panel.id) ? (
                            <span className="min-h-[34px] px-3 py-1.5 rounded-lg border bg-emerald-50 border-emerald-300 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Hecha</span>
                            </span>
                          ) : null
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleBlockRead(panel)}
                            className={`min-h-[34px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isPanelRead(panel.id)
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-white border-slate-300 text-slate-600 hover:border-blue-950 hover:text-blue-950'
                            }`}
                          >
                            {isPanelRead(panel.id) ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Circle className="w-3.5 h-3.5 text-slate-400" />
                            )}
                            <span>Leído</span>
                          </button>
                        )}

                        {canEdit && editMode && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={activePanelOrderIndex <= 0 || saving}
                              onClick={() =>
                                void handleMoveNode(
                                  panelsInSelectedActivity,
                                  activePanelOrderIndex,
                                  -1
                                )
                              }
                              title="Mover ítem antes"
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-blue-950 disabled:opacity-30 cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                activePanelOrderIndex < 0 ||
                                activePanelOrderIndex >= panelsInSelectedActivity.length - 1 ||
                                saving
                              }
                              onClick={() =>
                                void handleMoveNode(
                                  panelsInSelectedActivity,
                                  activePanelOrderIndex,
                                  1
                                )
                              }
                              title="Mover ítem después"
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-blue-950 disabled:opacity-30 cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditNode(panel)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-blue-950 cursor-pointer"
                            >
                              {isEditingThis ? 'Cerrar' : 'Editar'}
                            </button>
                            {confirmDeleteNodeId === panel.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => void handleDeleteNode(panel)}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteNodeId(null)}
                                  className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                                >
                                  No
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteNodeId(panel.id)}
                                title="Eliminar panel"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Panel Body OR Inline Edit Form */}
                    {isEditingThis ? (
                      <form
                        onSubmit={(e) => void handleSavePanelNode(e, panel)}
                        className="p-5 bg-sky-50/40 space-y-3.5"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Tipo de panel
                            </label>
                            <select
                              value={editPanelForm.panelType}
                              onChange={(e) =>
                                setEditPanelForm({
                                  ...editPanelForm,
                                  panelType: e.target.value as CoursePanelType,
                                })
                              }
                              className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                            >
                              {COURSE_PANEL_OPTIONS.map((opt) => (
                                <option key={opt.type} value={opt.type}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Título *
                            </label>
                            <input
                              type="text"
                              required
                              value={editPanelForm.title}
                              onChange={(e) =>
                                setEditPanelForm({ ...editPanelForm, title: e.target.value })
                              }
                              className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Descripción
                            </label>
                            <input
                              type="text"
                              value={editPanelForm.description}
                              onChange={(e) =>
                                setEditPanelForm({ ...editPanelForm, description: e.target.value })
                              }
                              className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Fecha límite (opcional)
                            </label>
                            <input
                              type="date"
                              value={editPanelForm.dueDate}
                              onChange={(e) =>
                                setEditPanelForm({ ...editPanelForm, dueDate: e.target.value })
                              }
                              className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Enlace externo (opcional, https://...)
                            </label>
                            <input
                              type="url"
                              value={editPanelForm.resourceUrl}
                              onChange={(e) =>
                                setEditPanelForm({ ...editPanelForm, resourceUrl: e.target.value })
                              }
                              placeholder="https://... (debe ser o estar en PDF)"
                              className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                            />
                            <p className="mt-1 text-[11px] font-medium text-amber-700">
                              Nota: Los archivos enlazados deben ser o estar en formato PDF (.pdf).
                            </p>
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Contenido / instrucciones (editor tipo Word)
                            </label>
                            <WordRichEditor
                              value={editPanelForm.content}
                              onChange={(html) =>
                                setEditPanelForm({ ...editPanelForm, content: html })
                              }
                              placeholder="Edita el contenido del panel con todas las herramientas tipo Word (fuentes, colores, tablas, imágenes)..."
                              minHeight={280}
                            />
                          </div>

                          {editPanelForm.panelType === 'examen' && (
                            <div className="md:col-span-3">
                              <ExamConfigEditor
                                config={editPanelForm.examConfig}
                                onChange={(nextConfig) =>
                                  setEditPanelForm({ ...editPanelForm, examConfig: nextConfig })
                                }
                              />
                            </div>
                          )}
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNodeId(null)}
                            className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={saving}
                            className="px-4 py-1.5 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Guardar panel</span>
                          </button>
                        </div>
                      </form>
                    ) : panel.panelType === 'examen' ? (
                      <ExamPanelView
                        panel={panel}
                        examConfig={parseExamConfig(panel)}
                        profile={profile}
                        canEdit={canEdit}
                        panelEntries={panelEntries}
                        saving={saving}
                        submitting={submittingPanelId === panel.id}
                        onToggleActive={(nextActive) =>
                          handleToggleExamActive(panel, nextActive)
                        }
                        onSubmitAttempt={(record) => handleSubmitExamAttempt(panel, record)}
                        onDeleteAttemptEntry={(entry) => handleDeleteEntry(entry)}
                      />
                    ) : (
                      <div className="p-5 space-y-4">
                        {/* Rich Word-formatted content (with ExpandableBox overflow disclosure) */}
                        {panel.content && (
                          <ExpandableBox maxHeight={340}>
                            <WordRichContentView content={panel.content} />
                          </ExpandableBox>
                        )}

                        {/* Safe External Resource Link */}
                        {isSafeHttpsUrl(panel.resourceUrl) && (
                          <div>
                            <a
                              href={panel.resourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 min-h-[38px] px-4 py-2 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-blue-950 text-xs font-semibold transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-sky-700" />
                              <span>
                                {panel.panelType === 'video'
                                  ? 'Abrir video explicativo'
                                  : panel.panelType === 'guia'
                                  ? 'Abrir guía descargable'
                                  : panel.panelType === 'biblioteca'
                                  ? 'Consultar recurso de biblioteca'
                                  : 'Abrir recurso externo'}
                              </span>
                            </a>
                          </div>
                        )}

                        {/* ENTREGA / ENTREGA FINAL Interactive Block */}
                        {(panel.panelType === 'entrega' ||
                          panel.panelType === 'entrega_final') && (
                          <div className="space-y-5 pt-4 border-t border-slate-200">
                            <form
                              onSubmit={(e) => void handleCreateEntry(e, panel, 'submission')}
                              className="space-y-3"
                            >
                              <p className="text-xs font-bold text-blue-950">
                                {panel.panelType === 'entrega_final'
                                  ? 'Enviar evidencia de entrega final'
                                  : 'Enviar entrega de actividad'}
                              </p>
                              <textarea
                                rows={3}
                                required
                                value={entryTextByPanel[panel.id] ?? ''}
                                onChange={(e) =>
                                  setEntryTextByPanel((prev) => ({
                                    ...prev,
                                    [panel.id]: e.target.value,
                                  }))
                                }
                                placeholder="Escribe tu respuesta, resumen del trabajo o notas para el docente..."
                                className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-blue-950"
                              />
                              <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-slate-700">
                                  Enlace al archivo o documento (opcional, https://...)
                                </label>
                                <input
                                  type="url"
                                  value={entryUrlByPanel[panel.id] ?? ''}
                                  onChange={(e) =>
                                    setEntryUrlByPanel((prev) => ({
                                      ...prev,
                                      [panel.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Enlace al archivo en PDF (https://...)"
                                  className="w-full min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                                />
                                <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                  Importante: Los archivos enlazados deben ser o estar en formato PDF (.pdf). Al subir tu entrega tendrás 5 minutos para editarla; después de ese tiempo ya no se podrá editar.
                                </p>
                              </div>
                              <div className="flex justify-end">
                                <button
                                  type="submit"
                                  disabled={submittingPanelId === panel.id}
                                  className="min-h-[36px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  {submittingPanelId === panel.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="w-3.5 h-3.5 text-sky-300" />
                                  )}
                                  <span>Enviar entrega</span>
                                </button>
                              </div>
                            </form>

                            <div className="space-y-2 pt-3 border-t border-slate-100">
                              <p className="text-xs font-bold text-slate-600">
                                {canEdit
                                  ? `Entregas recibidas (${submissions.length})`
                                  : `Tus entregas enviadas (${submissions.length})`}
                              </p>
                              {submissions.length === 0 ? (
                                <p className="text-xs text-slate-500">
                                  {canEdit
                                    ? 'Aún no hay entregas registradas en este panel.'
                                    : 'Aún no has enviado ninguna entrega en este panel.'}
                                </p>
                              ) : (
                                <ExpandableBox
                                  maxHeight={340}
                                  forceExpanded={editingEntryId !== null || gradingEntryId !== null}
                                >
                                  <div className="divide-y divide-slate-200 border-t border-slate-200">
                                    {submissions.map((sub) => {
                                      const isOwnSubmission = sub.authorUid === profile.uid;
                                      const isGraded = typeof sub.gradeScore === 'number';
                                      const remainingSec = getRemainingSubmissionEditSeconds(
                                        sub.createdAt,
                                        nowMs
                                      );
                                      const isWithinEditWindow = remainingSec > 0 && !isGraded;
                                      const canModifyThisSubmission =
                                        canEdit || (isOwnSubmission && isWithinEditWindow);
                                      const isEditingThisSubmission = editingEntryId === sub.id;
                                      const isGradingThisSubmission = gradingEntryId === sub.id;

                                      return (
                                        <div key={sub.id} className="py-3 space-y-2">
                                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                                            <div className="flex flex-wrap items-center gap-2">
                                              <span className="font-bold text-blue-950">
                                                {sub.authorName}{' '}
                                                <span className="font-mono font-normal text-slate-500">
                                                  · CC {sub.authorCedula}
                                                </span>
                                              </span>
                                              {isGraded && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-800 font-bold">
                                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                  <span>Calificación: {sub.gradeScore}</span>
                                                </span>
                                              )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                              <span>{formatEntryDate(sub.createdAt)}</span>

                                              {canEdit && !isGradingThisSubmission && (
                                                <button
                                                  type="button"
                                                  onClick={() => handleStartGradeSubmission(sub)}
                                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold cursor-pointer"
                                                >
                                                  <ClipboardCheck className="w-3 h-3 text-emerald-700" />
                                                  <span>
                                                    {isGraded ? 'Editar calificación' : 'Calificar'}
                                                  </span>
                                                </button>
                                              )}

                                              {!canEdit && isOwnSubmission && (
                                                isGraded ? (
                                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                                                    <Lock className="w-3 h-3 text-emerald-600" />
                                                    <span>Calificada</span>
                                                  </span>
                                                ) : isWithinEditWindow ? (
                                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                                                    <Clock className="w-3 h-3 text-amber-600" />
                                                    <span>
                                                      Editable por {formatCountdownMmSs(remainingSec)}
                                                    </span>
                                                  </span>
                                                ) : (
                                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-500 font-semibold">
                                                    <Lock className="w-3 h-3 text-slate-400" />
                                                    <span>Edición bloqueada (5 min cumplidos)</span>
                                                  </span>
                                                )
                                              )}

                                              {!canEdit &&
                                                isOwnSubmission &&
                                                isWithinEditWindow &&
                                                !isEditingThisSubmission && (
                                                  <button
                                                    type="button"
                                                    onClick={() => handleStartEditSubmissionEntry(sub)}
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-sky-300 bg-sky-50 hover:bg-sky-100 text-blue-950 font-semibold cursor-pointer"
                                                  >
                                                    <Edit3 className="w-3 h-3 text-sky-700" />
                                                    <span>Editar</span>
                                                  </button>
                                                )}

                                              {canModifyThisSubmission && (
                                                <button
                                                  type="button"
                                                  onClick={() => void handleDeleteEntry(sub)}
                                                  title="Eliminar entrega"
                                                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                                                >
                                                  <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                              )}
                                            </div>
                                          </div>

                                          {isEditingThisSubmission ? (
                                            <form
                                              onSubmit={(e) => void handleUpdateSubmissionEntry(e, sub)}
                                              className="p-3 rounded-xl border border-sky-300 bg-sky-50/40 space-y-2.5"
                                            >
                                              <p className="text-[11px] font-bold text-blue-950 flex items-center justify-between gap-2">
                                                <span>Editando tu entrega</span>
                                                <span className="font-mono text-amber-700">
                                                  Tiempo restante: {formatCountdownMmSs(remainingSec)}
                                                </span>
                                              </p>
                                              <textarea
                                                rows={3}
                                                required
                                                value={editEntryText}
                                                onChange={(e) => setEditEntryText(e.target.value)}
                                                className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                                              />
                                              <div className="space-y-1">
                                                <input
                                                  type="url"
                                                  value={editEntryUrl}
                                                  onChange={(e) => setEditEntryUrl(e.target.value)}
                                                  placeholder="Enlace al archivo en PDF (https://...)"
                                                  className="w-full min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                                                />
                                                <p className="text-[11px] text-amber-800">
                                                  Recuerda: El archivo enlazado debe ser o estar en formato PDF (.pdf).
                                                </p>
                                              </div>
                                              <div className="flex justify-end gap-2">
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setEditingEntryId(null);
                                                    setEditEntryText('');
                                                    setEditEntryUrl('');
                                                  }}
                                                  className="px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                                                >
                                                  Cancelar
                                                </button>
                                                <button
                                                  type="submit"
                                                  disabled={submittingPanelId === panel.id || !isWithinEditWindow}
                                                  className="px-3.5 py-1 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                                >
                                                  {submittingPanelId === panel.id ? (
                                                    <Loader2 className="w-3 h-3 animate-spin" />
                                                  ) : (
                                                    <Save className="w-3 h-3" />
                                                  )}
                                                  <span>Guardar cambios</span>
                                                </button>
                                              </div>
                                            </form>
                                          ) : (
                                            <>
                                              <p className="text-xs text-slate-700 whitespace-pre-line">
                                                {sub.content}
                                              </p>
                                              {isSafeHttpsUrl(sub.attachmentUrl) && (
                                                <a
                                                  href={sub.attachmentUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                                                >
                                                  <ExternalLink className="w-3 h-3" />
                                                  <span>Ver enlace adjunto (PDF)</span>
                                                </a>
                                              )}
                                              {isGraded && sub.gradeFeedback && (
                                                <div className="mt-1.5 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-0.5">
                                                  <p className="font-bold text-[11px] text-emerald-800">
                                                    Observación del profesor
                                                    {sub.gradedByName ? ` (${sub.gradedByName})` : ''}:
                                                  </p>
                                                  <p className="whitespace-pre-line text-slate-700">
                                                    {sub.gradeFeedback}
                                                  </p>
                                                </div>
                                              )}
                                            </>
                                          )}

                                          {canEdit && isGradingThisSubmission && (
                                            <form
                                              onSubmit={(e) => void handleSaveSubmissionGrade(e, sub)}
                                              className="p-3 rounded-xl border border-emerald-300 bg-emerald-50/40 space-y-2.5"
                                            >
                                              <p className="text-xs font-bold text-blue-950">
                                                Calificar entrega de {sub.authorName}
                                              </p>
                                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                                <div>
                                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                                    Calificación / Nota *
                                                  </label>
                                                  <input
                                                    type="number"
                                                    step="0.1"
                                                    min="0"
                                                    max="100"
                                                    required
                                                    value={gradeScoreDraft}
                                                    onChange={(e) => setGradeScoreDraft(e.target.value)}
                                                    placeholder="Ej. 4.5"
                                                    className="w-full min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-mono text-blue-950"
                                                  />
                                                </div>
                                                <div className="sm:col-span-2">
                                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                                    Observación / retroalimentación (opcional)
                                                  </label>
                                                  <input
                                                    type="text"
                                                    value={gradeFeedbackDraft}
                                                    onChange={(e) => setGradeFeedbackDraft(e.target.value)}
                                                    placeholder="Comentarios sobre la entrega del estudiante..."
                                                    className="w-full min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
                                                  />
                                                </div>
                                              </div>
                                              <div className="flex justify-end gap-2">
                                                <button
                                                  type="button"
                                                  onClick={() => setGradingEntryId(null)}
                                                  className="px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                                                >
                                                  Cancelar
                                                </button>
                                                <button
                                                  type="submit"
                                                  disabled={submittingPanelId === panel.id}
                                                  className="px-3.5 py-1 rounded-lg bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                                >
                                                  {submittingPanelId === panel.id ? (
                                                    <Loader2 className="w-3 h-3 animate-spin" />
                                                  ) : (
                                                    <Save className="w-3 h-3" />
                                                  )}
                                                  <span>Guardar calificación</span>
                                                </button>
                                              </div>
                                            </form>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </ExpandableBox>
                              )}
                            </div>
                          </div>
                        )}

                        {/* FORO Chat-Style Interactive Block */}
                        {panel.panelType === 'foro' && (
                          <div className="pt-4 border-t border-slate-200">
                            <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/70 flex flex-col">
                              {/* Chat Header Bar */}
                              <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                  <span className="text-xs font-bold text-blue-950">
                                    Chat del Foro
                                  </span>
                                </div>
                                <span className="text-[11px] font-mono text-slate-500">
                                  {forumPosts.length}{' '}
                                  {forumPosts.length === 1 ? 'mensaje' : 'mensajes'}
                                </span>
                              </div>

                              {/* Chat Messages Stream (Chronological oldest -> newest) */}
                              <div className="p-4 space-y-3 max-h-[380px] overflow-y-auto flex flex-col">
                                {forumPosts.length === 0 ? (
                                  <div className="py-10 text-center text-xs text-slate-400">
                                    Aún no hay mensajes en el chat del foro. Escribe el primer mensaje abajo.
                                  </div>
                                ) : (
                                  [...forumPosts]
                                    .sort(
                                      (a, b) =>
                                        (a.createdAt?.getTime() ?? 0) -
                                        (b.createdAt?.getTime() ?? 0)
                                    )
                                    .map((post) => {
                                      const isOwnMessage = post.authorUid === profile.uid;
                                      const isTeacherPost =
                                        post.authorRole === 'teacher' ||
                                        post.authorRole === 'admin';
                                      const initials = post.authorName
                                        .split(/\s+/)
                                        .filter(Boolean)
                                        .slice(0, 2)
                                        .map((part) => part[0]?.toUpperCase() ?? '')
                                        .join('');

                                      return (
                                        <div
                                          key={post.id}
                                          className={`flex items-end gap-2.5 ${
                                            isOwnMessage ? 'flex-row-reverse' : 'flex-row'
                                          }`}
                                        >
                                          {/* Avatar Circle */}
                                          <div
                                            className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold ${
                                              isOwnMessage
                                                ? 'bg-blue-950 text-sky-300'
                                                : isTeacherPost
                                                ? 'bg-sky-600 text-white'
                                                : 'bg-slate-200 text-slate-700'
                                            }`}
                                          >
                                            {initials || 'U'}
                                          </div>

                                          {/* Chat Message Bubble */}
                                          <div
                                            className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 shadow-2xs space-y-1 ${
                                              isOwnMessage
                                                ? 'bg-blue-950 text-white rounded-br-xs'
                                                : isTeacherPost
                                                ? 'bg-sky-50 border border-sky-200 text-blue-950 rounded-bl-xs'
                                                : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'
                                            }`}
                                          >
                                            <div className="flex items-center justify-between gap-3 text-[11px]">
                                              <span
                                                className={`font-bold ${
                                                  isOwnMessage
                                                    ? 'text-sky-300'
                                                    : isTeacherPost
                                                    ? 'text-sky-700'
                                                    : 'text-blue-950'
                                                }`}
                                              >
                                                {isOwnMessage ? 'Tú' : post.authorName}
                                                {isTeacherPost ? ' · Docente' : ''}
                                              </span>

                                              <div className="flex items-center gap-1.5">
                                                <span
                                                  className={`font-mono text-[10px] ${
                                                    isOwnMessage
                                                      ? 'text-blue-200/80'
                                                      : 'text-slate-400'
                                                  }`}
                                                >
                                                  {formatEntryDate(post.createdAt)}
                                                </span>
                                                {(canEdit || isOwnMessage) && (
                                                  <button
                                                    type="button"
                                                    onClick={() => void handleDeleteEntry(post)}
                                                    title="Eliminar mensaje"
                                                    className={`cursor-pointer ${
                                                      isOwnMessage
                                                        ? 'text-blue-300 hover:text-red-300'
                                                        : 'text-slate-400 hover:text-red-600'
                                                    }`}
                                                  >
                                                    <Trash2 className="w-3 h-3" />
                                                  </button>
                                                )}
                                              </div>
                                            </div>

                                            <p className="text-xs sm:text-sm whitespace-pre-line leading-relaxed break-words">
                                              {post.content}
                                            </p>
                                          </div>
                                        </div>
                                      );
                                    })
                                )}
                              </div>

                              {/* Bottom Chat Input Bar */}
                              <form
                                onSubmit={(e) => void handleCreateEntry(e, panel, 'forum_post')}
                                className="p-2.5 bg-white border-t border-slate-200 flex items-end gap-2"
                              >
                                <textarea
                                  rows={1}
                                  required
                                  value={entryTextByPanel[panel.id] ?? ''}
                                  onChange={(e) =>
                                    setEntryTextByPanel((prev) => ({
                                      ...prev,
                                      [panel.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      const text = (entryTextByPanel[panel.id] ?? '').trim();
                                      if (text && submittingPanelId !== panel.id) {
                                        void handleCreateEntry(
                                          e as unknown as React.FormEvent,
                                          panel,
                                          'forum_post'
                                        );
                                      }
                                    }
                                  }}
                                  placeholder="Escribe un mensaje en el chat... (Enter para enviar)"
                                  className="flex-1 min-h-[40px] max-h-28 px-3.5 py-2 rounded-full border border-slate-300 bg-slate-50 focus:bg-white text-xs sm:text-sm text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
                                />
                                <button
                                  type="submit"
                                  disabled={
                                    submittingPanelId === panel.id ||
                                    !(entryTextByPanel[panel.id] ?? '').trim()
                                  }
                                  aria-label="Enviar mensaje al foro"
                                  className="h-10 px-4 rounded-full bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
                                >
                                  {submittingPanelId === panel.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <Send className="w-4 h-4 text-sky-300" />
                                  )}
                                  <span className="hidden sm:inline">Enviar</span>
                                </button>
                              </form>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Step-by-Step Prev / Next Panel Navigation */}
                    {filteredPanels.length > 1 && (
                      <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          disabled={!prevPanel}
                          onClick={() => prevPanel && selectPanelItem(prevPanel.id)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-blue-950 inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer max-w-[46%]"
                        >
                          <ChevronLeft className="w-4 h-4 shrink-0 text-sky-700" />
                          <span className="truncate">
                            {prevPanel
                              ? `Anterior: ${panelTypeLabel(prevPanel.panelType)}`
                              : 'Primer panel'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={!nextPanel}
                          onClick={() => nextPanel && selectPanelItem(nextPanel.id)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer max-w-[46%]"
                        >
                          <span className="truncate">
                            {nextPanel
                              ? `Siguiente: ${panelTypeLabel(nextPanel.panelType)}`
                              : 'Último panel'}
                          </span>
                          <ChevronRight className="w-4 h-4 shrink-0 text-sky-300" />
                        </button>
                      </div>
                    )}
                </section>
              </div>
            );
          })()}
        </div>
      )}
      </div>
    </div>
  );
}
