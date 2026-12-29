'use client';

import * as React from 'react';
import { Crop, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface ImageCropModalProps {
  open: boolean;
  file: File | null;
  /** Target width / height ratio (default 4:3 for project cards). */
  aspect?: number;
  /** Output image width in pixels (default 1200). */
  outputWidth?: number;
  /** Output image height in pixels (default 900). */
  outputHeight?: number;
  /** Optional progress text when cropping multiple files sequentially (e.g. "Image 1 of 3"). */
  progressLabel?: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

const VIEWPORT_WIDTH = 480;

export function ImageCropModal({
  open,
  file,
  aspect = 4 / 3,
  outputWidth = 1200,
  outputHeight = 900,
  progressLabel,
  onCancel,
  onConfirm,
}: ImageCropModalProps): React.JSX.Element {
  const viewportHeight = Math.round(VIEWPORT_WIDTH / aspect);

  const [imageUrl, setImageUrl] = React.useState<string | null>(null);
  const [naturalSize, setNaturalSize] = React.useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = React.useState(1);
  const [offset, setOffset] = React.useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = React.useState(false);
  const [processing, setProcessing] = React.useState(false);
  const dragStartRef = React.useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const imgRef = React.useRef<HTMLImageElement | null>(null);

  React.useEffect(() => {
    if (!open || !file) {
      setImageUrl(null);
      setNaturalSize(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      return;
    }

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [open, file]);

  // Base scale that covers the viewport completely with zero empty gap
  const baseScale = React.useMemo(() => {
    if (!naturalSize) return 1;
    return Math.max(VIEWPORT_WIDTH / naturalSize.w, viewportHeight / naturalSize.h);
  }, [naturalSize, viewportHeight]);

  const effectiveScale = baseScale * zoom;

  const clampOffset = React.useCallback(
    (nextX: number, nextY: number, scale: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const scaledW = naturalSize.w * scale;
      const scaledH = naturalSize.h * scale;
      const maxX = Math.max(0, (scaledW - VIEWPORT_WIDTH) / 2);
      const maxY = Math.max(0, (scaledH - viewportHeight) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [naturalSize, viewportHeight],
  );

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(3, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, baseScale * clampedZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(
      clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, effectiveScale),
    );
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleApplyCrop = async () => {
    if (!file || !imgRef.current || !naturalSize) return;
    setProcessing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = outputWidth;
      canvas.height = outputHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const scaledW = naturalSize.w * effectiveScale;
      const scaledH = naturalSize.h * effectiveScale;

      // Top-left of the image in viewport coordinates
      const imgLeft = VIEWPORT_WIDTH / 2 - scaledW / 2 + offset.x;
      const imgTop = viewportHeight / 2 - scaledH / 2 + offset.y;

      // Convert viewport crop rect (0,0,VIEWPORT_WIDTH,viewportHeight) to source image pixels
      const srcX = Math.max(0, -imgLeft / effectiveScale);
      const srcY = Math.max(0, -imgTop / effectiveScale);
      const srcW = Math.min(naturalSize.w - srcX, VIEWPORT_WIDTH / effectiveScale);
      const srcH = Math.min(naturalSize.h - srcY, viewportHeight / effectiveScale);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgRef.current, srcX, srcY, srcW, srcH, 0, 0, outputWidth, outputHeight);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.9),
      );
      if (!blob) return;

      const baseName = file.name.replace(/\.[^/.]+$/, '');
      const croppedFile = new File([blob], `${baseName}-4x3.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
      onConfirm(croppedFile);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-primary" />
            Crop Project Image (4:3)
            {progressLabel ? (
              <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {progressLabel}
              </span>
            ) : null}
          </DialogTitle>
          <DialogDescription>
            Drag and zoom to frame your building. Saved as a crisp{' '}
            {outputWidth} × {outputHeight} px landscape image so all project cards stay uniform.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4">
          <div
            role="presentation"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: VIEWPORT_WIDTH, maxWidth: '100%', aspectRatio: String(aspect) }}
            className="relative touch-none select-none overflow-hidden rounded-lg border border-border bg-black/90 cursor-grab active:cursor-grabbing"
          >
            {imageUrl ? (
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Crop preview"
                draggable={false}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                }}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: naturalSize ? `${naturalSize.w * effectiveScale}px` : '100%',
                  height: naturalSize ? `${naturalSize.h * effectiveScale}px` : 'auto',
                  maxWidth: 'none',
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                  pointerEvents: 'none',
                }}
              />
            ) : null}

            {/* Subtle rule-of-thirds overlay */}
            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-white/15" />
              ))}
            </div>
          </div>

          <div className="flex w-full max-w-[480px] items-center gap-3">
            <ZoomOut className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="Zoom image"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-muted accent-primary"
            />
            <ZoomIn className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="w-10 text-right font-mono text-xs tabular-nums text-muted-foreground">
              {zoom.toFixed(1)}×
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              title="Reset crop"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={processing}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => void handleApplyCrop()}
            disabled={processing || !naturalSize}
          >
            {processing ? 'Cropping...' : 'Apply Crop'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
