import React, { useState } from 'react';
import { Award, BookOpen, GraduationCap } from 'lucide-react';
import bannerCampusLogin from '../assets/images/banner_campus_login_1796948789905.jpg';
import bannerCourseClassroom from '../assets/images/banner_course_classroom_1796948789576.jpg';
import bannerStudentWelcome from '../assets/images/banner_student_welcome_1796948790320.jpg';
import iconAcademicCourses from '../assets/images/icon_academic_courses_1796948791464.jpg';
import iconEvaluationsAward from '../assets/images/icon_evaluations_award_1796948793315.jpg';
import iconTeacherWorkspace from '../assets/images/icon_teacher_workspace_1796948794183.jpg';

export const CAMPUS_BANNERS = {
  login: bannerCampusLogin,
  welcome: bannerStudentWelcome,
  classroom: bannerCourseClassroom,
} as const;

export const CAMPUS_AI_ICONS = {
  courses: iconAcademicCourses,
  evaluations: iconEvaluationsAward,
  workspace: iconTeacherWorkspace,
} as const;

export type AiIconVariant = keyof typeof CAMPUS_AI_ICONS;
export type EditorialBannerVariant = 'welcome' | 'classroom';

const ICON_ALT_TEXT: Record<AiIconVariant, string> = {
  courses: 'Icono académico de cursos y contenido formativo',
  evaluations: 'Icono de evaluaciones, logros y constancias',
  workspace: 'Icono del entorno académico del Campus Virtual',
};

const ICON_SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9 rounded-lg',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl',
};

interface AiIconBadgeProps {
  variant: AiIconVariant;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function AiIconBadge({
  variant,
  size = 'md',
  className = '',
}: AiIconBadgeProps) {
  const [failed, setFailed] = useState(false);
  const sizeClass = ICON_SIZE_CLASSES[size];

  if (failed) {
    const FallbackIcon =
      variant === 'courses'
        ? BookOpen
        : variant === 'evaluations'
        ? Award
        : GraduationCap;
    return (
      <div
        aria-hidden="true"
        className={`${sizeClass} shrink-0 bg-gradient-to-br from-blue-950 to-sky-700 border border-sky-300/30 flex items-center justify-center text-sky-200 ${className}`}
      >
        <FallbackIcon className={size === 'sm' ? 'w-4 h-4' : size === 'md' ? 'w-5 h-5' : 'w-6 h-6'} />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 overflow-hidden bg-blue-950 border border-white/15 shadow-sm ${className}`}
    >
      <img
        src={CAMPUS_AI_ICONS[variant]}
        alt={ICON_ALT_TEXT[variant]}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

interface EditorialBannerProps {
  variant: EditorialBannerVariant;
  children: React.ReactNode;
  className?: string;
}

export function EditorialBanner({
  variant,
  children,
  className = '',
}: EditorialBannerProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const bannerSrc = variant === 'welcome' ? CAMPUS_BANNERS.welcome : CAMPUS_BANNERS.classroom;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-blue-950 text-white border border-blue-900/70 ${className}`}
    >
      {!imgFailed ? (
        <img
          src={bannerSrc}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-right opacity-85"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-blue-950 via-blue-900 to-sky-900"
        />
      )}

      {/* Measured contrast scrim preserving WCAG AAA legibility on the left while exposing architectural lighting on the right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#091a38]/95 via-[#0d244c]/80 to-[#0d244c]/30"
      />

      <div className="relative z-10">{children}</div>
    </div>
  );
}
