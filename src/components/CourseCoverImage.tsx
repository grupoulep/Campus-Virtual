import React, { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { withBase } from '../security/paths';

interface CourseCoverImageProps {
  src: string;
  alt: string;
  className?: string;
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export default function CourseCoverImage({ src, alt, className = '' }: CourseCoverImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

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

  const resolvedSrc = SAFE_DATA_IMAGE_RE.test(src.trim()) ? src.trim() : withBase(src);

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
