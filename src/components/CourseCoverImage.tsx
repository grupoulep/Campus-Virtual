import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { withBase } from '../security/paths';

interface CourseCoverImageProps {
  src: string;
  alt: string;
  className?: string;
}

export default function CourseCoverImage({ src, alt, className = '' }: CourseCoverImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-blue-950 via-blue-900 to-sky-800 text-white p-6 text-center ${className}`}
      >
        <BookOpen className="w-8 h-8 text-sky-300 mb-2" />
        <span className="text-xs font-medium text-blue-100 line-clamp-2 max-w-[200px]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={withBase(src)}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
