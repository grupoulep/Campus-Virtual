import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_LMS_DB, LMS_SCHEMA_VERSION } from './seedData';
import type {
  AccountStatus,
  BlockType,
  Course,
  CourseBlock,
  ForumPost,
  Grade,
  LmsDatabase,
  LmsRole,
  LmsUser,
  RubricCriterion,
  Submission,
  SubmissionType,
} from './types';
import {
  collectSubtreeIds,
  createId,
  evaluatePasswordPolicy,
  reorderSiblingBlocks,
} from './utils';

const STORAGE_DB_KEY = 'ulep_lms_db_v1';
const STORAGE_ROLE_KEY = 'ulep_lms_role_v1';
const STORAGE_STUDENT_KEY = 'ulep_lms_active_student_v1';
const STORAGE_CREDS_KEY = 'ulep_lms_local_creds_v1';

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return `fb-${(hash >>> 0).toString(16)}`;
}

function loadDatabase(): LmsDatabase {
  try {
    const raw = window.localStorage.getItem(STORAGE_DB_KEY);
    if (!raw) return structuredClone(INITIAL_LMS_DB);
    const parsed = JSON.parse(raw) as LmsDatabase;
    if (!parsed || parsed.schema_version !== LMS_SCHEMA_VERSION || !Array.isArray(parsed.courses)) {
      return structuredClone(INITIAL_LMS_DB);
    }
    return parsed;
  } catch {
    return structuredClone(INITIAL_LMS_DB);
  }
}

function loadInitialRole(): LmsRole {
  try {
    const saved = window.localStorage.getItem(STORAGE_ROLE_KEY);
    if (saved === 'admin' || saved === 'teacher' || saved === 'student') {
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  return 'student';
}

function loadInitialStudentId(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_STUDENT_KEY);
    if (saved) return saved;
  } catch {
    // ignore storage access issues
  }
  return 'u-student-1';
}

function loadStoredCredentialHashes(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_CREDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export interface CreateCourseInput {
  code: string;
  title: string;
  description: string;
  cover_image: string;
  teacher_id: string;
  grading_scale_max: number;
  passing_grade: number;
  is_active?: boolean;
}

export interface AddBlockInput {
  course_id: string;
  parent_id: string | null;
  type: BlockType;
  title: string;
  content_text?: string;
  video_url?: string;
  image_url?: string;
  image_caption?: string;
  guide_file_name?: string;
  guide_file_type?: string;
  guide_file_url?: string;
  guide_download_content?: string;
  forum_prompt?: string;
  activity_instructions?: string;
  due_date?: string;
  submission_type?: SubmissionType;
  max_score?: number;
  weight_percent?: number;
  rubric_criteria?: RubricCriterion[];
}

export interface RegisterStudentInput {
  first_name: string;
  second_name: string;
  first_last_name: string;
  second_last_name: string;
  cedula: string;
  phone: string;
  birth_date: string;
  issue_date: string;
  email: string;
  password: string;
}

interface LmsContextValue {
  db: LmsDatabase;
  activeRole: LmsRole;
  activeStudentId: string;
  currentUser: LmsUser;
  setActiveRole: (role: LmsRole) => void;
  setActiveStudentId: (studentId: string) => void;
  resetDemoData: () => void;

  // Courses CRUD
  createCourse: (input: CreateCourseInput) => Course;
  updateCourse: (courseId: string, patch: Partial<Omit<Course, 'id' | 'created_at'>>) => void;
  toggleCourseActive: (courseId: string) => void;
  deleteCourse: (courseId: string) => void;

  // Recursive Course Blocks CRUD
  addCourseBlock: (input: AddBlockInput) => CourseBlock;
  updateCourseBlock: (
    blockId: string,
    patch: Partial<Omit<CourseBlock, 'id' | 'course_id' | 'created_at'>>
  ) => void;
  reorderBlock: (blockId: string, direction: 'up' | 'down') => void;
  deleteCourseBlock: (blockId: string) => void;

  // Student progress & submissions
  toggleBlockCompleted: (courseId: string, studentId: string, blockId: string) => void;
  submitActivity: (params: {
    courseId: string;
    blockId: string;
    studentId: string;
    textAnswer: string;
    fileName?: string;
    fileMime?: string;
    fileDataUrl?: string;
  }) => void;

  // Teacher grading
  saveGrade: (params: {
    courseId: string;
    blockId: string;
    studentId: string;
    teacherId: string;
    score: number;
    maxScore: number;
    feedback: string;
  }) => void;

  // Forums
  addForumPost: (params: {
    courseId: string;
    blockId: string | null;
    parentPostId: string | null;
    content: string;
  }) => void;
  deleteForumPost: (postId: string) => void;

  // Registration & Admin approvals (100% standalone local)
  registerStudentAccount: (
    input: RegisterStudentInput
  ) => Promise<{ ok: boolean; error?: string; user?: LmsUser }>;
  authenticateWithCedula: (
    cedula: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; user?: LmsUser }>;
  updateUserApprovalStatus: (userId: string, status: AccountStatus) => void;
  deleteUserAccount: (userId: string) => void;
}

const LmsContext = createContext<LmsContextValue | null>(null);

export const LmsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<LmsDatabase>(() => loadDatabase());
  const [activeRole, setActiveRoleState] = useState<LmsRole>(() => loadInitialRole());
  const [activeStudentId, setActiveStudentIdState] = useState<string>(() => loadInitialStudentId());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
    } catch {
      // ignore quota errors
    }
  }, [db]);

  const setActiveRole = useCallback((role: LmsRole) => {
    setActiveRoleState(role);
    try {
      window.localStorage.setItem(STORAGE_ROLE_KEY, role);
    } catch {
      // ignore
    }
  }, []);

  const setActiveStudentId = useCallback((studentId: string) => {
    setActiveStudentIdState(studentId);
    try {
      window.localStorage.setItem(STORAGE_STUDENT_KEY, studentId);
    } catch {
      // ignore
    }
  }, []);

  const currentUser = useMemo<LmsUser>(() => {
    if (activeRole === 'admin') {
      return db.users.find((u) => u.role === 'admin') ?? db.users[0];
    }
    if (activeRole === 'teacher') {
      return db.users.find((u) => u.role === 'teacher') ?? db.users[0];
    }
    return (
      db.users.find((u) => u.id === activeStudentId && u.role === 'student') ??
      db.users.find((u) => u.role === 'student' && u.account_status === 'approved') ??
      db.users[0]
    );
  }, [activeRole, activeStudentId, db.users]);

  const resetDemoData = useCallback(() => {
    const fresh = structuredClone(INITIAL_LMS_DB);
    setDb(fresh);
    setActiveStudentId('u-student-1');
    try {
      window.localStorage.setItem(STORAGE_DB_KEY, JSON.stringify(fresh));
      window.localStorage.removeItem(STORAGE_CREDS_KEY);
    } catch {
      // ignore
    }
  }, [setActiveStudentId]);

  const createCourse = useCallback((input: CreateCourseInput): Course => {
    const now = new Date().toISOString();
    const newCourse: Course = {
      id: createId('crs'),
      code: input.code.trim().toUpperCase(),
      title: input.title.trim(),
      description: input.description.trim(),
      cover_image: input.cover_image.trim() || '/assets/media/curso-herramientas-digitales.jpg',
      teacher_id: input.teacher_id,
      grading_scale_max: Math.max(1, Number(input.grading_scale_max) || 5.0),
      passing_grade: Math.max(0.5, Number(input.passing_grade) || 3.0),
      is_active: input.is_active ?? true,
      created_at: now,
      updated_at: now,
    };

    const starterSection: CourseBlock = {
      id: createId('blk'),
      course_id: newCourse.id,
      parent_id: null,
      type: 'section',
      order_index: 1,
      title: 'Unidad 1: Introducción al Curso',
      content_text: 'Activa el Modo Maestro para agregar sub-secciones, lecturas, videos, guías, foros y actividades evaluables.',
      created_at: now,
      updated_at: now,
    };

    setDb((prev) => {
      const approvedStudents = prev.users.filter(
        (u) => u.role === 'student' && u.account_status === 'approved'
      );
      const newEnrollments = approvedStudents.map((st) => ({
        id: createId('enr'),
        course_id: newCourse.id,
        student_id: st.id,
        completed_block_ids: [],
        enrolled_at: now,
      }));
      return {
        ...prev,
        courses: [newCourse, ...prev.courses],
        course_blocks: [...prev.course_blocks, starterSection],
        enrollments: [...prev.enrollments, ...newEnrollments],
      };
    });

    return newCourse;
  }, []);

  const updateCourse = useCallback(
    (courseId: string, patch: Partial<Omit<Course, 'id' | 'created_at'>>) => {
      setDb((prev) => ({
        ...prev,
        courses: prev.courses.map((c) =>
          c.id === courseId ? { ...c, ...patch, updated_at: new Date().toISOString() } : c
        ),
      }));
    },
    []
  );

  const toggleCourseActive = useCallback((courseId: string) => {
    setDb((prev) => ({
      ...prev,
      courses: prev.courses.map((c) =>
        c.id === courseId
          ? { ...c, is_active: !c.is_active, updated_at: new Date().toISOString() }
          : c
      ),
    }));
  }, []);

  const deleteCourse = useCallback((courseId: string) => {
    setDb((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
      course_blocks: prev.course_blocks.filter((b) => b.course_id !== courseId),
      enrollments: prev.enrollments.filter((e) => e.course_id !== courseId),
      submissions: prev.submissions.filter((s) => s.course_id !== courseId),
      grades: prev.grades.filter((g) => g.course_id !== courseId),
      forum_posts: prev.forum_posts.filter((p) => p.course_id !== courseId),
    }));
  }, []);

  const addCourseBlock = useCallback((input: AddBlockInput): CourseBlock => {
    const now = new Date().toISOString();
    const id = createId('blk');
    let createdBlock: CourseBlock = {
      id,
      course_id: input.course_id,
      parent_id: input.parent_id,
      type: input.type,
      order_index: 1,
      title: input.title.trim(),
      content_text: input.content_text?.trim() || undefined,
      video_url: input.video_url?.trim() || undefined,
      image_url: input.image_url?.trim() || undefined,
      image_caption: input.image_caption?.trim() || undefined,
      guide_file_name: input.guide_file_name?.trim() || undefined,
      guide_file_type: input.guide_file_type?.trim() || undefined,
      guide_file_url: input.guide_file_url?.trim() || undefined,
      guide_download_content: input.guide_download_content?.trim() || undefined,
      forum_prompt: input.forum_prompt?.trim() || undefined,
      activity_instructions: input.activity_instructions?.trim() || undefined,
      due_date: input.due_date?.trim() || undefined,
      submission_type: input.submission_type,
      max_score: input.max_score,
      weight_percent: input.weight_percent,
      rubric_criteria: input.rubric_criteria,
      created_at: now,
      updated_at: now,
    };

    setDb((prev) => {
      const siblings = prev.course_blocks.filter(
        (b) => b.course_id === input.course_id && b.parent_id === input.parent_id
      );
      const maxOrder = siblings.reduce((acc, b) => Math.max(acc, b.order_index), 0);
      createdBlock = { ...createdBlock, order_index: maxOrder + 1 };
      return {
        ...prev,
        course_blocks: [...prev.course_blocks, createdBlock],
      };
    });

    return createdBlock;
  }, []);

  const updateCourseBlock = useCallback(
    (blockId: string, patch: Partial<Omit<CourseBlock, 'id' | 'course_id' | 'created_at'>>) => {
      setDb((prev) => ({
        ...prev,
        course_blocks: prev.course_blocks.map((b) =>
          b.id === blockId ? { ...b, ...patch, updated_at: new Date().toISOString() } : b
        ),
      }));
    },
    []
  );

  const reorderBlock = useCallback((blockId: string, direction: 'up' | 'down') => {
    setDb((prev) => ({
      ...prev,
      course_blocks: reorderSiblingBlocks(prev.course_blocks, blockId, direction),
    }));
  }, []);

  const deleteCourseBlock = useCallback((blockId: string) => {
    setDb((prev) => {
      const removedIds = collectSubtreeIds(prev.course_blocks, blockId);
      return {
        ...prev,
        course_blocks: prev.course_blocks.filter((b) => !removedIds.has(b.id)),
        submissions: prev.submissions.filter((s) => !removedIds.has(s.block_id)),
        grades: prev.grades.filter((g) => !removedIds.has(g.block_id)),
        forum_posts: prev.forum_posts.filter((p) => !p.block_id || !removedIds.has(p.block_id)),
        enrollments: prev.enrollments.map((e) => ({
          ...e,
          completed_block_ids: e.completed_block_ids.filter((id) => !removedIds.has(id)),
        })),
      };
    });
  }, []);

  const toggleBlockCompleted = useCallback(
    (courseId: string, studentId: string, blockId: string) => {
      setDb((prev) => {
        const exists = prev.enrollments.some(
          (e) => e.course_id === courseId && e.student_id === studentId
        );
        if (!exists) {
          return {
            ...prev,
            enrollments: [
              ...prev.enrollments,
              {
                id: createId('enr'),
                course_id: courseId,
                student_id: studentId,
                completed_block_ids: [blockId],
                enrolled_at: new Date().toISOString(),
              },
            ],
          };
        }
        return {
          ...prev,
          enrollments: prev.enrollments.map((e) => {
            if (e.course_id !== courseId || e.student_id !== studentId) return e;
            const has = e.completed_block_ids.includes(blockId);
            return {
              ...e,
              completed_block_ids: has
                ? e.completed_block_ids.filter((id) => id !== blockId)
                : [...e.completed_block_ids, blockId],
            };
          }),
        };
      });
    },
    []
  );

  const submitActivity = useCallback(
    (params: {
      courseId: string;
      blockId: string;
      studentId: string;
      textAnswer: string;
      fileName?: string;
      fileMime?: string;
      fileDataUrl?: string;
    }) => {
      const now = new Date().toISOString();
      setDb((prev) => {
        const existing = prev.submissions.find(
          (s) => s.block_id === params.blockId && s.student_id === params.studentId
        );
        const alreadyGraded = prev.grades.some(
          (g) => g.block_id === params.blockId && g.student_id === params.studentId
        );

        const nextStatus = alreadyGraded ? 'graded' : 'submitted';

        if (existing) {
          return {
            ...prev,
            submissions: prev.submissions.map((s) =>
              s.id === existing.id
                ? {
                    ...s,
                    status: nextStatus,
                    text_answer: params.textAnswer.trim(),
                    file_name: params.fileName ?? s.file_name,
                    file_mime: params.fileMime ?? s.file_mime,
                    file_data_url: params.fileDataUrl ?? s.file_data_url,
                    updated_at: now,
                  }
                : s
            ),
          };
        }

        const created: Submission = {
          id: createId('sub'),
          course_id: params.courseId,
          block_id: params.blockId,
          student_id: params.studentId,
          status: nextStatus,
          text_answer: params.textAnswer.trim(),
          file_name: params.fileName ?? '',
          file_mime: params.fileMime ?? '',
          file_data_url: params.fileDataUrl ?? '',
          submitted_at: now,
          updated_at: now,
        };

        return {
          ...prev,
          submissions: [...prev.submissions, created],
        };
      });
    },
    []
  );

  const saveGrade = useCallback(
    (params: {
      courseId: string;
      blockId: string;
      studentId: string;
      teacherId: string;
      score: number;
      maxScore: number;
      feedback: string;
    }) => {
      const now = new Date().toISOString();
      const clampedScore = Math.max(0, Math.min(params.maxScore, Number(params.score) || 0));

      setDb((prev) => {
        let submission = prev.submissions.find(
          (s) => s.block_id === params.blockId && s.student_id === params.studentId
        );
        let nextSubmissions = prev.submissions;

        if (!submission) {
          submission = {
            id: createId('sub'),
            course_id: params.courseId,
            block_id: params.blockId,
            student_id: params.studentId,
            status: 'graded',
            text_answer: '',
            file_name: '',
            file_mime: '',
            file_data_url: '',
            submitted_at: now,
            updated_at: now,
          };
          nextSubmissions = [...prev.submissions, submission];
        } else {
          nextSubmissions = prev.submissions.map((s) =>
            s.id === submission!.id ? { ...s, status: 'graded', updated_at: now } : s
          );
        }

        const existingGrade = prev.grades.find(
          (g) => g.block_id === params.blockId && g.student_id === params.studentId
        );

        let nextGrades: Grade[];
        if (existingGrade) {
          nextGrades = prev.grades.map((g) =>
            g.id === existingGrade.id
              ? {
                  ...g,
                  score: Number(clampedScore.toFixed(2)),
                  max_score: params.maxScore,
                  feedback: params.feedback.trim(),
                  teacher_id: params.teacherId,
                  graded_at: now,
                }
              : g
          );
        } else {
          const newGrade: Grade = {
            id: createId('grd'),
            submission_id: submission.id,
            course_id: params.courseId,
            block_id: params.blockId,
            student_id: params.studentId,
            teacher_id: params.teacherId,
            score: Number(clampedScore.toFixed(2)),
            max_score: params.maxScore,
            feedback: params.feedback.trim(),
            graded_at: now,
          };
          nextGrades = [...prev.grades, newGrade];
        }

        return {
          ...prev,
          submissions: nextSubmissions,
          grades: nextGrades,
        };
      });
    },
    []
  );

  const addForumPost = useCallback(
    (params: {
      courseId: string;
      blockId: string | null;
      parentPostId: string | null;
      content: string;
    }) => {
      const cleaned = params.content.trim();
      if (!cleaned) return;
      const newPost: ForumPost = {
        id: createId('fp'),
        course_id: params.courseId,
        block_id: params.blockId,
        parent_post_id: params.parentPostId,
        author_id: currentUser.id,
        author_name: currentUser.full_name,
        author_role: activeRole,
        content: cleaned,
        is_teacher_highlight: activeRole === 'teacher',
        created_at: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        forum_posts: [...prev.forum_posts, newPost],
      }));
    },
    [activeRole, currentUser]
  );

  const deleteForumPost = useCallback((postId: string) => {
    setDb((prev) => ({
      ...prev,
      forum_posts: prev.forum_posts.filter(
        (p) => p.id !== postId && p.parent_post_id !== postId
      ),
    }));
  }, []);

  const registerStudentAccount = useCallback(
    async (
      input: RegisterStudentInput
    ): Promise<{ ok: boolean; error?: string; user?: LmsUser }> => {
      const cedula = input.cedula.replace(/\D/g, '');
      const email = input.email.trim().toLowerCase();
      if (cedula.length < 5) {
        return { ok: false, error: 'Ingresa un número de cédula válido (mínimo 5 dígitos).' };
      }
      if (!input.first_name.trim() || !input.first_last_name.trim()) {
        return { ok: false, error: 'Ingresa al menos el primer nombre y el primer apellido.' };
      }
      if (!email || !email.includes('@')) {
        return { ok: false, error: 'Ingresa un correo electrónico válido.' };
      }
      const policy = evaluatePasswordPolicy(input.password);
      if (!policy.isValid) {
        return {
          ok: false,
          error:
            'La contraseña debe tener mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial.',
        };
      }

      const duplicate = db.users.find(
        (u) => u.cedula === cedula || u.email.toLowerCase() === email
      );
      if (duplicate) {
        return {
          ok: false,
          error: 'Ya existe una cuenta o solicitud registrada con esa cédula o correo electrónico.',
        };
      }

      const fullName = [
        input.first_name.trim(),
        input.second_name.trim(),
        input.first_last_name.trim(),
        input.second_last_name.trim(),
      ]
        .filter(Boolean)
        .join(' ');

      const newUser: LmsUser = {
        id: createId('usr'),
        cedula,
        first_name: input.first_name.trim(),
        second_name: input.second_name.trim(),
        first_last_name: input.first_last_name.trim(),
        second_last_name: input.second_last_name.trim(),
        full_name: fullName,
        phone: input.phone.trim(),
        birth_date: input.birth_date.trim(),
        issue_date: input.issue_date.trim(),
        email,
        role: 'student',
        account_status: 'pending',
        created_at: new Date().toISOString(),
      };

      const passwordHash = await sha256Hex(`${cedula}:${input.password}`);
      try {
        const creds = loadStoredCredentialHashes();
        creds[cedula] = passwordHash;
        window.localStorage.setItem(STORAGE_CREDS_KEY, JSON.stringify(creds));
      } catch {
        // ignore
      }

      setDb((prev) => ({
        ...prev,
        users: [newUser, ...prev.users],
      }));

      return { ok: true, user: newUser };
    },
    [db.users]
  );

  const authenticateWithCedula = useCallback(
    async (
      rawCedula: string,
      password: string
    ): Promise<{ ok: boolean; error?: string; user?: LmsUser }> => {
      const cedula = rawCedula.replace(/\D/g, '');
      const user = db.users.find((u) => u.cedula === cedula);
      if (!user) {
        return { ok: false, error: 'No encontramos un usuario registrado con esa cédula.' };
      }

      // Built-in demo credentials (Admin 902050377/902050377, Teacher, and sample students)
      const builtInPasswords: Record<string, string> = {
        '902050377': '902050377',
        '76321890': 'Docente2026*',
        '1061732098': 'Ulep2026*',
        '1061765421': 'Ulep2026*',
        '1061812390': 'Ulep2026*',
      };

      let passwordMatches = false;
      if (builtInPasswords[cedula] && builtInPasswords[cedula] === password) {
        passwordMatches = true;
      } else {
        const storedHashes = loadStoredCredentialHashes();
        const candidateHash = await sha256Hex(`${cedula}:${password}`);
        if (storedHashes[cedula] && storedHashes[cedula] === candidateHash) {
          passwordMatches = true;
        }
      }

      if (!passwordMatches) {
        return { ok: false, error: 'Contraseña incorrecta para la cédula ingresada.' };
      }

      if (user.account_status === 'pending') {
        return {
          ok: false,
          error:
            'Tu registro está pendiente de aprobación por el administrador. Usa el rol Administrador para aprobarlo.',
        };
      }
      if (user.account_status === 'rejected') {
        return {
          ok: false,
          error: 'Tu solicitud de registro fue rechazada por administración.',
        };
      }

      setActiveRole(user.role);
      if (user.role === 'student') {
        setActiveStudentId(user.id);
      }

      return { ok: true, user };
    },
    [db.users, setActiveRole, setActiveStudentId]
  );

  const updateUserApprovalStatus = useCallback((userId: string, status: AccountStatus) => {
    const now = new Date().toISOString();
    setDb((prev) => {
      const nextUsers = prev.users.map((u) =>
        u.id === userId ? { ...u, account_status: status } : u
      );

      let nextEnrollments = prev.enrollments;
      if (status === 'approved') {
        const target = prev.users.find((u) => u.id === userId);
        if (target && target.role === 'student') {
          const activeCourses = prev.courses.filter((c) => c.is_active);
          const additions = activeCourses
            .filter(
              (c) =>
                !prev.enrollments.some((e) => e.course_id === c.id && e.student_id === userId)
            )
            .map((c) => ({
              id: createId('enr'),
              course_id: c.id,
              student_id: userId,
              completed_block_ids: [],
              enrolled_at: now,
            }));
          nextEnrollments = [...prev.enrollments, ...additions];
        }
      }

      return {
        ...prev,
        users: nextUsers,
        enrollments: nextEnrollments,
      };
    });
  }, []);

  const deleteUserAccount = useCallback((userId: string) => {
    setDb((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== userId),
      enrollments: prev.enrollments.filter((e) => e.student_id !== userId),
      submissions: prev.submissions.filter((s) => s.student_id !== userId),
      grades: prev.grades.filter((g) => g.student_id !== userId),
    }));
  }, []);

  const value = useMemo<LmsContextValue>(
    () => ({
      db,
      activeRole,
      activeStudentId,
      currentUser,
      setActiveRole,
      setActiveStudentId,
      resetDemoData,
      createCourse,
      updateCourse,
      toggleCourseActive,
      deleteCourse,
      addCourseBlock,
      updateCourseBlock,
      reorderBlock,
      deleteCourseBlock,
      toggleBlockCompleted,
      submitActivity,
      saveGrade,
      addForumPost,
      deleteForumPost,
      registerStudentAccount,
      authenticateWithCedula,
      updateUserApprovalStatus,
      deleteUserAccount,
    }),
    [
      db,
      activeRole,
      activeStudentId,
      currentUser,
      setActiveRole,
      setActiveStudentId,
      resetDemoData,
      createCourse,
      updateCourse,
      toggleCourseActive,
      deleteCourse,
      addCourseBlock,
      updateCourseBlock,
      reorderBlock,
      deleteCourseBlock,
      toggleBlockCompleted,
      submitActivity,
      saveGrade,
      addForumPost,
      deleteForumPost,
      registerStudentAccount,
      authenticateWithCedula,
      updateUserApprovalStatus,
      deleteUserAccount,
    ]
  );

  return <LmsContext.Provider value={value}>{children}</LmsContext.Provider>;
};

export function useLms(): LmsContextValue {
  const ctx = useContext(LmsContext);
  if (!ctx) {
    throw new Error('useLms must be used inside LmsProvider');
  }
  return ctx;
}
