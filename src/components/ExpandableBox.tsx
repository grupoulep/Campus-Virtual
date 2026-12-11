import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface ExpandableBoxProps {
  children: React.ReactNode;
  maxHeight?: number;
  fadeTone?: 'white' | 'slate';
  expandLabel?: string;
  collapseLabel?: string;
  forceExpanded?: boolean;
  className?: string;
}

export default function ExpandableBox({
  children,
  maxHeight = 320,
  fadeTone = 'white',
  expandLabel = 'Desplegar más información',
  collapseLabel = 'Contraer información',
  forceExpanded = false,
  className = '',
}: ExpandableBoxProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const measureOverflow = useCallback(() => {
    const el = innerRef.current;
    if (!el) return;
    const nextOverflow = el.scrollHeight > maxHeight + 12;
    setHasOverflow(nextOverflow);
    if (!nextOverflow) {
      setExpanded(false);
    }
  }, [maxHeight]);

  useLayoutEffect(() => {
    measureOverflow();
  }, [measureOverflow, children]);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;

    const handleResize = () => measureOverflow();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(handleResize);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [measureOverflow]);

  const isExpanded = expanded || forceExpanded;
  const shouldClamp = hasOverflow && !isExpanded;

  const fadeGradient =
    fadeTone === 'slate'
      ? 'from-slate-50 via-slate-50/90 to-transparent'
      : 'from-white via-white/90 to-transparent';

  return (
    <div className={className}>
      <div className="relative">
        <div
          style={shouldClamp ? { maxHeight: `${maxHeight}px` } : undefined}
          className={shouldClamp ? 'overflow-hidden' : ''}
        >
          <div ref={innerRef}>{children}</div>
        </div>

        {shouldClamp && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t ${fadeGradient}`}
          />
        )}
      </div>

      {hasOverflow && !forceExpanded && (
        <div
          className={`border-t border-slate-200 ${
            fadeTone === 'slate' ? 'bg-slate-100/70' : 'bg-slate-50/80'
          }`}
        >
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            className="w-full min-h-[38px] px-4 py-2 text-xs font-semibold text-sky-700 hover:text-blue-950 hover:bg-sky-50/70 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-4 h-4" />
                <span>{collapseLabel}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                <span>{expandLabel}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
