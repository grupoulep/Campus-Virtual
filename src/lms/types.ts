/**
 * Normalized, SQL-ready (PostgreSQL / MySQL) Data Model for Standalone LMS
 * 100% decoupled — zero external cloud or proprietary SDK dependencies.
 */

export type LmsRole = 'admin' | 'teacher' | 'student';
export type AccountStatus = 'pending' | 'approved' | 'rejected';

export type BlockType =
  | 'section'
  | 'text'
  | 'video'
  | 'image'
  | 'guide'
  | 'forum'
  | 'activity';

export type SubmissionType = 'text' | 'file' | 'both';
export type SubmissionStatus = 'pending' | 'submitted' | 'graded';

/** Table: users */
export interface LmsUser {
  id: string;
  cedula: string;
  first_name: string;
  second_name: string;
  first_last_name: string;
  second_last_name: string;
  full_name: string;
  phone: string;
  birth_date: string;
  issue_date: string;
  email: string;
  role: LmsRole;
  account_status: AccountStatus;
  created_at: string;
}

/** Table: courses */
export interface Course {
  id: string;
  code: string;
  title: string;
  description: string;
  cover_image: string;
  teacher_id: string;
  grading_scale_max: number;
  passing_grade: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RubricCriterion {
  id: string;
  label: string;
  max_points: number;
}

/**
 * Table: course_blocks (Recursive self-referencing adjacency list via parent_id)
 * parent_id === null => root block of the course
 * parent_id === <section.id> => child block nested at arbitrary depth
 */
export interface CourseBlock {
  id: string;
  course_id: string;
  parent_id: string | null;
  type: BlockType;
  order_index: number;
  title: string;

  // Content fields (nullable in SQL)
  content_text?: string;
  video_url?: string;
  image_url?: string;
  image_caption?: string;
  guide_file_name?: string;
  guide_file_type?: string;
  guide_file_url?: string;
  guide_download_content?: string;
  forum_prompt?: string;

  // Activity evaluation fields (when type === 'activity')
  activity_instructions?: string;
  due_date?: string; // ISO date YYYY-MM-DD
  submission_type?: SubmissionType;
  max_score?: number;
  weight_percent?: number;
  rubric_criteria?: RubricCriterion[];

  created_at: string;
  updated_at: string;
}

/** Recursive hydrated tree node for UI rendering */
export interface CourseBlockNode extends CourseBlock {
  depth: number;
  children: CourseBlockNode[];
}

/** Table: enrollments */
export interface Enrollment {
  id: string;
  course_id: string;
  student_id: string;
  completed_block_ids: string[];
  enrolled_at: string;
}

/** Table: submissions */
export interface Submission {
  id: string;
  course_id: string;
  block_id: string;
  student_id: string;
  status: SubmissionStatus;
  text_answer: string;
  file_name: string;
  file_mime: string;
  file_data_url: string;
  submitted_at: string;
  updated_at: string;
}

/** Table: grades */
export interface Grade {
  id: string;
  submission_id: string;
  course_id: string;
  block_id: string;
  student_id: string;
  teacher_id: string;
  score: number;
  max_score: number;
  feedback: string;
  graded_at: string;
}

/** Table: forum_posts */
export interface ForumPost {
  id: string;
  course_id: string;
  block_id: string | null; // null = course-wide general forum
  parent_post_id: string | null; // null = top-level thread, else reply
  author_id: string;
  author_name: string;
  author_role: LmsRole;
  content: string;
  is_teacher_highlight: boolean;
  created_at: string;
}

/** Normalized full LMS Database snapshot stored in localStorage */
export interface LmsDatabase {
  schema_version: number;
  users: LmsUser[];
  courses: Course[];
  course_blocks: CourseBlock[];
  enrollments: Enrollment[];
  submissions: Submission[];
  grades: Grade[];
  forum_posts: ForumPost[];
}
