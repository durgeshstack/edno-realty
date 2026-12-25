'use client';

import * as React from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  Images,
  PlayCircle,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { ProjectMediaItem } from '../types/property-detail.types';

interface ProjectGalleryProps {
  projectName: string;
  media: ProjectMediaItem[];
  onOpenDocument?: (doc: ProjectMediaItem) => void;
}

export function ProjectGallery({ projectName, media }: ProjectGalleryProps) {
  const images = React.useMemo(() => media.filter((m) => m.media_type === 'image'), [media]);
  const videos = React.useMemo(() => media.filter((m) => m.media_type === 'video'), [media]);

  // Gallery slides include images first, then videos
  const slides = React.useMemo(() => [...images, ...videos], [images, videos]);

  const [activeIndex, setActiveIndex] = React.useState(0);
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [lightboxIndex, setLightboxIndex] = React.useState(0);
  const touchStartXRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [media]);

  const goPrev = React.useCallback(() => {
    if (slides.length <= 1) return;
    setActiveIndex((idx) => (idx - 1 + slides.length) % slides.length);
  }, [slides.length]);

  const goNext = React.useCallback(() => {
    if (slides.length <= 1) return;
    setActiveIndex((idx) => (idx + 1) % slides.length);
  }, [slides.length]);

  const lightboxPrev = React.useCallback(() => {
    if (images.length <= 1) return;
    setLightboxIndex((idx) => (idx - 1 + images.length) % images.length);
  }, [images.length]);

  const lightboxNext = React.useCallback(() => {
    if (images.length <= 1) return;
    setLightboxIndex((idx) => (idx + 1) % images.length);
  }, [images.length]);

  React.useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') lightboxPrev();
      else if (e.key === 'ArrowRight') lightboxNext();
      else if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxNext, lightboxOpen, lightboxPrev]);

  const currentSlide = slides[activeIndex];
  const currentLightboxImage = images[lightboxIndex];

  const handleOpenLightbox = (index: number) => {
    const safeIdx = Math.max(0, Math.min(index, Math.max(0, images.length - 1)));
    setLightboxIndex(safeIdx);
    setLightboxOpen(true);
  };

  // Up to 3 featured thumbnails matching Stitch 9/3 architectural gallery layout
  const sideThumbnails = slides.slice(0, 3);

  if (slides.length === 0) {
    return (
      <div className="flex h-72 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-portal-surface-low text-muted-foreground sm:h-[380px]">
        <Building2 className="h-12 w-12 text-gold/60" />
        <p className="text-sm font-medium">No photos available yet</p>
      </div>
    );
  }

  return (
    <>
      {/* Stitch 9/3 Architectural Media Gallery */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div
          className={cn(
            'group relative h-[320px] overflow-hidden rounded-xl border border-border bg-portal-surface-low shadow-card sm:h-[420px] md:h-[440px]',
            sideThumbnails.length > 1 ? 'lg:col-span-9' : 'lg:col-span-12',
          )}
        >
          {currentSlide?.media_type === 'video' ? (
            <video
              key={currentSlide.id}
              src={resolveMediaUrl(currentSlide.signed_url || currentSlide.url)}
              controls
              className="h-full w-full bg-black object-contain"
            />
          ) : currentSlide ? (
            <button
              type="button"
              onClick={() => handleOpenLightbox(Math.min(activeIndex, images.length - 1))}
              className="block h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              aria-label={`View full size photo of ${projectName}`}
            >
              <img
                src={resolveMediaUrl(currentSlide.signed_url || currentSlide.url)}
                alt={currentSlide.label || currentSlide.file_name || projectName}
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
              />
            </button>
          ) : null}

          {slides.length > 1 ? (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous media"
                className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full border border-white/20 bg-black/55 p-2 text-white backdrop-blur-sm transition-colors hover:bg-black/80"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next media"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full border border-white/20 bg-black/55 p-2 text-white backdrop-blur-sm transition-colors hover:bg-black/80"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          ) : null}

          {/* Bottom caption pill matching Stitch */}
          <div className="pointer-events-none absolute right-4 bottom-4 left-4 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded bg-slate-950/85 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-sm">
              {currentSlide?.label || `${projectName} — View ${activeIndex + 1} of ${slides.length}`}
            </span>

            {images.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => handleOpenLightbox(Math.min(activeIndex, images.length - 1))}
                className="pointer-events-auto h-8 rounded-full border border-white/20 bg-card/95 px-3.5 text-xs font-semibold text-foreground shadow-md hover:bg-card"
              >
                <Images className="h-3.5 w-3.5" />
                View All Photos ({images.length})
              </Button>
            ) : null}
          </div>
        </div>

        {/* Right 3-column stacked thumbnails */}
        {sideThumbnails.length > 1 ? (
          <div className="grid grid-cols-3 gap-3 lg:col-span-3 lg:grid-cols-1 lg:gap-4">
            {sideThumbnails.map((item, idx) => {
              const isActive = idx === activeIndex;
              const isVideo = item.media_type === 'video';
              const isLastWithMore = idx === 2 && slides.length > 3;
              const caption =
                item.label ||
                (isVideo ? 'Video Walkthrough' : idx === 0 ? 'Cover View' : `View ${idx + 1}`);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (isLastWithMore && images.length > 3) {
                      handleOpenLightbox(2);
                    } else {
                      setActiveIndex(idx);
                    }
                  }}
                  className={cn(
                    'group relative h-24 overflow-hidden rounded-xl text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold sm:h-28 lg:h-[136px]',
                    isActive
                      ? 'border-2 border-gold'
                      : 'border border-border hover:border-gold',
                  )}
                >
                  {isVideo ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-900 text-white">
                      <PlayCircle className="h-6 w-6 text-gold" />
                    </div>
                  ) : (
                    <img
                      src={resolveMediaUrl(item.signed_url || item.url)}
                      alt={caption}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  {isLastWithMore ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-950/60 text-xs font-bold text-white backdrop-blur-[1px]">
                      +{slides.length - 3} more
                    </span>
                  ) : (
                    <span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white">
                      {caption}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Full-Screen Lightbox Modal */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="max-h-[95vh] max-w-5xl gap-4 border-slate-800 bg-slate-950 p-4 text-slate-100 sm:p-6">
          <div className="flex items-center justify-between gap-3 pr-8">
            <DialogTitle className="truncate text-base font-bold text-white">
              {projectName} · Photos ({images.length})
            </DialogTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="sr-only"
              onClick={() => setLightboxOpen(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div
            onTouchStart={(e) => {
              touchStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartXRef.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
              const delta = endX - touchStartXRef.current;
              if (delta > 50) lightboxPrev();
              else if (delta < -50) lightboxNext();
              touchStartXRef.current = null;
            }}
            className="relative flex h-[55vh] items-center justify-center overflow-hidden rounded-xl bg-black sm:h-[65vh]"
          >
            {currentLightboxImage ? (
              <img
                src={resolveMediaUrl(currentLightboxImage.signed_url || currentLightboxImage.url)}
                alt={currentLightboxImage.label || projectName}
                className="max-h-full max-w-full object-contain"
              />
            ) : null}

            {images.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={lightboxPrev}
                  aria-label="Previous photo"
                  className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full border border-white/20 bg-black/60 p-2.5 text-white hover:bg-black/85"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={lightboxNext}
                  aria-label="Next photo"
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full border border-white/20 bg-black/60 p-2.5 text-white hover:bg-black/85"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            ) : null}
          </div>

          {images.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className={cn(
                    'h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition-all',
                    idx === lightboxIndex
                      ? 'border-gold opacity-100'
                      : 'border-transparent opacity-50 hover:opacity-85',
                  )}
                >
                  <img
                    src={resolveMediaUrl(img.signed_url || img.url)}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="tabular-nums">
              Image {lightboxIndex + 1} of {images.length}
              {currentLightboxImage?.label ? ` · ${currentLightboxImage.label}` : ''}
            </span>
            {currentLightboxImage ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 border-slate-700 bg-slate-900 text-xs text-slate-100 hover:bg-slate-800"
              >
                <a
                  href={resolveMediaUrl(currentLightboxImage.signed_url || currentLightboxImage.url)}
                  download={currentLightboxImage.file_name || `${projectName}-${lightboxIndex + 1}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </Button>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
