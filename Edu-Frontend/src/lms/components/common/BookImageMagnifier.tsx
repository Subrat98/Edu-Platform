import { useState, useRef, useCallback } from 'react';
import { ZoomIn, Maximize2 } from 'lucide-react';
import { resolveCoverUrl } from '@/components/common/BookCover';
import { cn } from '@/utils/cn';

interface BookImageMagnifierProps {
  src: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  zoomScale?: number;
  onEnlargeClick?: () => void;
  label?: string;
  showMiniMap?: boolean;
}

export function BookImageMagnifier({
  src,
  alt,
  className = 'h-72 w-52 object-cover',
  containerClassName,
  zoomScale = 2.4,
  onEnlargeClick,
  label,
  showMiniMap = true,
}: BookImageMagnifierProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });

  const resolvedUrl = resolveCoverUrl(src);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const x = Math.max(0, Math.min(100, rawX));
    const y = Math.max(0, Math.min(100, rawY));
    setMousePos({ x, y });
  }, []);

  const handleMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      setIsHovered(true);
      handleMouseMove(e);
    },
    [handleMouseMove],
  );

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    setMousePos({ x: 50, y: 50 });
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (!containerRef.current || e.touches.length === 0) return;
    const touch = e.touches[0];
    const rect = containerRef.current.getBoundingClientRect();
    const rawX = ((touch.clientX - rect.left) / rect.width) * 100;
    const rawY = ((touch.clientY - rect.top) / rect.height) * 100;
    const x = Math.max(0, Math.min(100, rawX));
    const y = Math.max(0, Math.min(100, rawY));
    setMousePos({ x, y });
    setIsHovered(true);
  }, []);

  // Minimap viewport box calculations
  const lensWidth = 100 / zoomScale;
  const lensHeight = 100 / zoomScale;
  const lensLeft = Math.max(0, Math.min(100 - lensWidth, mousePos.x - lensWidth / 2));
  const lensTop = Math.max(0, Math.min(100 - lensHeight, mousePos.y - lensHeight / 2));

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      onClick={onEnlargeClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onEnlargeClick?.();
        }
      }}
      onMouseEnter={handleMouseEnter}
      onMouseOver={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onMouseOut={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          handleMouseLeave();
        }
      }}
      onTouchStart={() => setIsHovered(true)}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => setIsHovered(false)}
      className={cn(
        'group relative inline-block select-none overflow-hidden rounded-xl border border-secondary-200 bg-secondary-50 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary-500',
        isHovered ? 'cursor-crosshair shadow-lg' : 'cursor-pointer hover:shadow-md',
        containerClassName,
      )}
      title="Move cursor over image to zoom and explore; click to view fullscreen"
    >
      {/* Zoomable Image */}
      <img
        src={resolvedUrl}
        alt={alt}
        className={cn(
          className,
          'pointer-events-none block rounded-xl will-change-transform',
          isHovered ? 'transition-none' : 'transition-transform duration-200 ease-out',
        )}
        style={{
          transformOrigin: `${mousePos.x}% ${mousePos.y}%`,
          transform: isHovered ? `scale(${zoomScale})` : 'scale(1)',
        }}
      />

      {/* Floating indicators when hovered (zoomed state) */}
      {isHovered ? (
        <>
          {/* Top Status Badge */}
          <div className="pointer-events-none absolute left-2 top-2 z-10 flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-medium text-white shadow-md backdrop-blur-xs">
            <ZoomIn className="size-3 text-primary-300" />
            <span>{zoomScale}x Zoom</span>
          </div>

          {/* Minimap / Location Navigator in bottom-left */}
          {showMiniMap && (
            <div className="pointer-events-none absolute bottom-2 left-2 z-10 flex flex-col items-center gap-0.5 rounded-lg border border-white/50 bg-black/80 p-1 shadow-xl backdrop-blur-sm">
              <span className="text-[9px] font-semibold uppercase tracking-wider text-white/80">Location</span>
              <div className="relative h-14 w-10 overflow-hidden rounded border border-white/40 bg-black/60">
                <img src={resolvedUrl} alt="" className="h-full w-full object-cover opacity-60" />
                {/* Active Lens Window */}
                <div
                  className="absolute rounded-xs border-2 border-primary-400 bg-primary-400/30 shadow-[0_0_8px_rgba(59,130,246,0.6)]"
                  style={{
                    width: `${lensWidth}%`,
                    height: `${lensHeight}%`,
                    left: `${lensLeft}%`,
                    top: `${lensTop}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Bottom-right Fullscreen hint button */}
          {onEnlargeClick && (
            <div className="pointer-events-none absolute bottom-2 right-2 z-10">
              <span className="inline-flex items-center gap-1 rounded-md bg-black/80 px-2 py-1 text-xs font-semibold text-white shadow-md backdrop-blur-xs">
                <Maximize2 className="size-3 text-white" />
                <span>Enlarge</span>
              </span>
            </div>
          )}
        </>
      ) : (
        /* Default overlay hint on subtle hover before zoom activates */
        <div className="pointer-events-none absolute inset-0 flex items-end justify-center p-2 opacity-0 transition-opacity group-hover:opacity-100">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-semibold text-white shadow-md backdrop-blur-xs">
            <ZoomIn className="size-3.5 text-primary-300" />{' '}
            {onEnlargeClick ? 'Hover to Zoom · Click to Enlarge' : 'Hover & Move to Zoom Details'}
          </span>
        </div>
      )}

      {/* Accessible visual label */}
      {label && !isHovered && (
        <span className="sr-only">{label}</span>
      )}
    </div>
  );
}

