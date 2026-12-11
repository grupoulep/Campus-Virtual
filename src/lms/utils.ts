import type {
  Course,
  CourseBlock,
  CourseBlockNode,
  Enrollment,
  Grade,
  Submission,
} from './types';

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/** Builds an unlimited-depth recursive tree from flat course_blocks rows */
export function buildCourseBlockTree(
  allBlocks: CourseBlock[],
  courseId: string
): CourseBlockNode[] {
  const courseBlocks = allBlocks.filter((b) => b.course_id === courseId);
  const byParent = new Map<string | null, CourseBlock[]>();

  for (const block of courseBlocks) {
    const key = block.parent_id ?? null;
    const list = byParent.get(key) ?? [];
    list.push(block);
    byParent.set(key, list);
  }

  for (const [, list] of byParent) {
    list.sort((a, b) => a.order_index - b.order_index);
  }

  const visited = new Set<string>();

  function attach(parentId: string | null, depth: number): CourseBlockNode[] {
    const siblings = byParent.get(parentId) ?? [];
    const nodes: CourseBlockNode[] = [];
    for (const item of siblings) {
      if (visited.has(item.id)) continue;
      visited.add(item.id);
      nodes.push({
        ...item,
        depth,
        children: attach(item.id, depth + 1),
      });
    }
    return nodes;
  }

  return attach(null, 1);
}

/** Recursively counts all nested items inside a section node */
export function countNodeDescendants(node: CourseBlockNode): {
  totalItems: number;
  subSections: number;
  activities: number;
} {
  let totalItems = 0;
  let subSections = 0;
  let activities = 0;

  for (const child of node.children) {
    totalItems += 1;
    if (child.type === 'section') subSections += 1;
    if (child.type === 'activity') activities += 1;
    const nested = countNodeDescendants(child);
    totalItems += nested.totalItems;
    subSections += nested.subSections;
    activities += nested.activities;
  }

  return { totalItems, subSections, activities };
}

/** Collects a block's ID plus all recursive descendant IDs (for cascade delete) */
export function collectSubtreeIds(allBlocks: CourseBlock[], rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const b of allBlocks) {
      if (b.parent_id && result.has(b.parent_id) && !result.has(b.id)) {
        result.add(b.id);
        added = true;
      }
    }
  }
  return result;
}

/** Lists all collapsible section IDs in a course (for Expand All / Collapse All) */
export function getCourseSectionIds(allBlocks: CourseBlock[], courseId: string): string[] {
  return allBlocks
    .filter((b) => b.course_id === courseId && b.type === 'section')
    .map((b) => b.id);
}

/** Returns all ancestor section IDs for a given block ID so nested blocks can be auto-revealed */
export function getAncestorSectionIds(allBlocks: CourseBlock[], blockId: string): string[] {
  const byId = new Map(allBlocks.map((b) => [b.id, b]));
  const ancestors: string[] = [];
  let current = byId.get(blockId);
  const guard = new Set<string>();
  while (current && current.parent_id && !guard.has(current.parent_id)) {
    guard.add(current.parent_id);
    ancestors.push(current.parent_id);
    current = byId.get(current.parent_id);
  }
  return ancestors;
}

/** Reorders a block among its siblings sharing the same course_id & parent_id */
export function reorderSiblingBlocks(
  allBlocks: CourseBlock[],
  blockId: string,
  direction: 'up' | 'down'
): CourseBlock[] {
  const target = allBlocks.find((b) => b.id === blockId);
  if (!target) return allBlocks;

  const siblings = allBlocks
    .filter((b) => b.course_id === target.course_id && b.parent_id === target.parent_id)
    .sort((a, b) => a.order_index - b.order_index);

  const idx = siblings.findIndex((b) => b.id === blockId);
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return allBlocks;

  const reordered = [...siblings];
  const [moved] = reordered.splice(idx, 1);
  reordered.splice(swapIdx, 0, moved);

  const nextIndexById = new Map<string, number>();
  reordered.forEach((b, i) => nextIndexById.set(b.id, i + 1));

  return allBlocks.map((b) =>
    nextIndexById.has(b.id)
      ? { ...b, order_index: nextIndexById.get(b.id)!, updated_at: new Date().toISOString() }
      : b
  );
}

/** Safe video URL parser for YouTube, Vimeo, and direct video files */
export function parseVideoEmbed(rawUrl?: string): {
  kind: 'iframe' | 'video' | 'invalid';
  src: string;
} {
  if (!rawUrl) return { kind: 'invalid', src: '' };
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return { kind: 'invalid', src: '' };

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    if (host.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${v}` };
      }
      if (parsed.pathname.startsWith('/embed/')) {
        return { kind: 'iframe', src: trimmed };
      }
    }

    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` };
      }
    }

    if (host.includes('vimeo.com')) {
      const match = parsed.pathname.match(/\/(\d+)/);
      if (match) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${match[1]}` };
      }
    }

    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return { kind: 'video', src: trimmed };
    }

    return { kind: 'iframe', src: trimmed };
  } catch {
    return { kind: 'invalid', src: '' };
  }
}

/** Safe URL validator blocking javascript: and unsafe schemes */
export function isSafeAssetUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('/') ||
    /^https:\/\//i.test(trimmed) ||
    /^http:\/\//i.test(trimmed) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)
  );
}

/** Triggers a real file download for study guides or student attachments */
export function downloadGuideOrFile(params: {
  fileName: string;
  fileUrl?: string;
  textContent?: string;
  mimeType?: string;
}): void {
  const { fileName, fileUrl, textContent, mimeType } = params;
  const safeName = fileName.trim() || 'guia-estudio.txt';

  if (fileUrl && (fileUrl.startsWith('data:') || /^https?:\/\//i.test(fileUrl))) {
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = safeName;
    link.rel = 'noopener noreferrer';
    if (/^https?:\/\//i.test(fileUrl)) {
      link.target = '_blank';
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  const blob = new Blob([textContent || `Guía de estudio: ${safeName}`], {
    type: mimeType || 'text/plain;charset=utf-8',
  });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

export interface ActivityGradeBreakdown {
  activity: CourseBlock;
  submission: Submission | null;
  grade: Grade | null;
  weightPercent: number;
  maxScore: number;
  normalizedOnScale: number | null;
  weightedContribution: number;
  status: 'pending' | 'submitted' | 'graded';
}

export interface StudentCourseGradeSummary {
  course: Course;
  activitiesCount: number;
  gradedCount: number;
  submittedCount: number;
  pendingCount: number;
  totalConfiguredWeight: number;
  evaluatedWeight: number;
  accumulatedGrade: number; // Weighted contribution earned so far on course scale
  projectedGrade: number | null; // Average normalized on evaluated weight
  progressPercent: number;
  isPassing: boolean;
  breakdown: ActivityGradeBreakdown[];
}

/** Computes weighted accumulated & projected grades for a student in a course */
export function calculateStudentCourseGrades(params: {
  course: Course;
  studentId: string;
  blocks: CourseBlock[];
  enrollment: Enrollment | null;
  submissions: Submission[];
  grades: Grade[];
}): StudentCourseGradeSummary {
  const { course, studentId, blocks, enrollment, submissions, grades } = params;

  const courseBlocks = blocks.filter((b) => b.course_id === course.id);
  const activities = courseBlocks
    .filter((b) => b.type === 'activity')
    .sort((a, b) => a.order_index - b.order_index);

  const consumableBlocks = courseBlocks.filter((b) => b.type !== 'section');
  const completedSet = new Set(enrollment?.completed_block_ids ?? []);

  let totalConfiguredWeight = 0;
  let evaluatedWeight = 0;
  let accumulatedGrade = 0;
  let gradedCount = 0;
  let submittedCount = 0;
  let pendingCount = 0;

  const breakdown: ActivityGradeBreakdown[] = activities.map((activity) => {
    const weight = Math.max(0, Number(activity.weight_percent ?? 0));
    const maxScore = Math.max(0.1, Number(activity.max_score ?? course.grading_scale_max));
    totalConfiguredWeight += weight;

    const submission =
      submissions.find((s) => s.block_id === activity.id && s.student_id === studentId) ?? null;
    const grade =
      grades.find((g) => g.block_id === activity.id && g.student_id === studentId) ?? null;

    let status: 'pending' | 'submitted' | 'graded' = 'pending';
    let normalizedOnScale: number | null = null;
    let weightedContribution = 0;

    if (grade) {
      status = 'graded';
      gradedCount += 1;
      evaluatedWeight += weight;
      const ratio = Math.max(0, Math.min(1, grade.score / maxScore));
      normalizedOnScale = ratio * course.grading_scale_max;
      weightedContribution = normalizedOnScale * (weight / 100);
      accumulatedGrade += weightedContribution;
    } else if (submission && submission.status === 'submitted') {
      status = 'submitted';
      submittedCount += 1;
    } else {
      pendingCount += 1;
    }

    return {
      activity,
      submission,
      grade,
      weightPercent: weight,
      maxScore,
      normalizedOnScale,
      weightedContribution,
      status,
    };
  });

  const projectedGrade =
    evaluatedWeight > 0 ? (accumulatedGrade / evaluatedWeight) * 100 : null;

  // Progress combines completed content blocks + submitted/graded activities
  const completedOrDoneCount = consumableBlocks.filter((b) => {
    if (completedSet.has(b.id)) return true;
    if (b.type === 'activity') {
      const sub = submissions.find((s) => s.block_id === b.id && s.student_id === studentId);
      return Boolean(sub && (sub.status === 'submitted' || sub.status === 'graded'));
    }
    return false;
  }).length;

  const progressPercent =
    consumableBlocks.length > 0
      ? Math.min(100, Math.round((completedOrDoneCount / consumableBlocks.length) * 100))
      : 0;

  const referenceGrade = projectedGrade ?? accumulatedGrade;

  return {
    course,
    activitiesCount: activities.length,
    gradedCount,
    submittedCount,
    pendingCount,
    totalConfiguredWeight,
    evaluatedWeight,
    accumulatedGrade: Number(accumulatedGrade.toFixed(2)),
    projectedGrade: projectedGrade !== null ? Number(projectedGrade.toFixed(2)) : null,
    progressPercent,
    isPassing: referenceGrade >= course.passing_grade,
    breakdown,
  };
}

/** Strong password validator (min 8, 1 upper, 1 lower, 1 number, 1 special) */
export interface PasswordPolicyChecks {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecialChar: boolean;
  isValid: boolean;
}

export function evaluatePasswordPolicy(password: string): PasswordPolicyChecks {
  const minLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[^A-Za-z0-9]/.test(password);
  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecialChar,
    isValid: minLength && hasUppercase && hasLowercase && hasNumber && hasSpecialChar,
  };
}

export function formatShortDate(iso?: string): string {
  if (!iso) return 'Sin fecha';
  const parsed = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function daysUntilDue(dueDate?: string): number | null {
  if (!dueDate) return null;
  const target = new Date(`${dueDate}T23:59:59`);
  if (Number.isNaN(target.getTime())) return null;
  const diffMs = target.getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}
