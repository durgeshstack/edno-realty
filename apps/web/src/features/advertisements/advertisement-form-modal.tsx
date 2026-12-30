'use client';

import * as React from 'react';
import { Film, Images, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  uploadAdvertisementMedia,
  type AdvertisementItem,
  type AdvertisementPayload,
  type AdvertisementSlidePayload,
  type AdvertisementType,
} from './advertisements.api';

interface AdvertisementFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: 'builder' | 'super_admin';
  editing: AdvertisementItem | null;
  cities: Array<{ id: number; name: string }>;
  builders?: Array<{ id: number; name: string }>;
  onSave: (payload: AdvertisementPayload) => Promise<void>;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdvertisementFormModal({
  open,
  onOpenChange,
  role,
  editing,
  cities,
  builders = [],
  onSave,
}: AdvertisementFormModalProps) {
  const isAdmin = role === 'super_admin';

  const [title, setTitle] = React.useState('');
  const [subtitle, setSubtitle] = React.useState('');
  const [adType, setAdType] = React.useState<AdvertisementType>('carousel');
  const [builderId, setBuilderId] = React.useState<string>('platform');
  const [cityId, setCityId] = React.useState<string>('pan_india');
  const [ctaLabel, setCtaLabel] = React.useState('');
  const [ctaUrl, setCtaUrl] = React.useState('');
  const [videoUrl, setVideoUrl] = React.useState('');
  const [videoPosterUrl, setVideoPosterUrl] = React.useState('');
  const [priority, setPriority] = React.useState('0');
  const [isActive, setIsActive] = React.useState(true);
  const [startsAt, setStartsAt] = React.useState('');
  const [endsAt, setEndsAt] = React.useState('');
  const [slides, setSlides] = React.useState<AdvertisementSlidePayload[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setTitle(editing.title);
      setSubtitle(editing.subtitle ?? '');
      setAdType(editing.ad_type);
      setBuilderId(editing.builder_id ? String(editing.builder_id) : 'platform');
      setCityId(editing.city_id ? String(editing.city_id) : 'pan_india');
      setCtaLabel(editing.cta_label ?? '');
      setCtaUrl(editing.cta_url ?? '');
      setVideoUrl(editing.video_url ?? '');
      setVideoPosterUrl(editing.video_poster_url ?? '');
      setPriority(String(editing.priority ?? 0));
      setIsActive(editing.is_active);
      setStartsAt(toDatetimeLocalValue(editing.starts_at));
      setEndsAt(toDatetimeLocalValue(editing.ends_at));
      setSlides(
        editing.slides.map((s, idx) => ({
          image_url: s.image_url,
          caption: s.caption ?? '',
          cta_label: s.cta_label ?? '',
          cta_url: s.cta_url ?? '',
          sort_order: idx,
        })),
      );
    } else {
      setTitle('');
      setSubtitle('');
      setAdType('carousel');
      setBuilderId('platform');
      setCityId('pan_india');
      setCtaLabel('');
      setCtaUrl('');
      setVideoUrl('');
      setVideoPosterUrl('');
      setPriority('0');
      setIsActive(true);
      setStartsAt('');
      setEndsAt('');
      setSlides([]);
    }
  }, [editing, open]);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'pan_india', label: 'All Cities (Pan-India)' },
      ...cities.map((c) => ({ value: String(c.id), label: c.name })),
    ],
    [cities],
  );

  const builderOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'platform', label: 'EDNO Platform Ad (No Builder)' },
      ...builders.map((b) => ({ value: String(b.id), label: b.name.toUpperCase() })),
    ],
    [builders],
  );

  const handleUploadSlideImage = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const res = await uploadAdvertisementMedia(role, file);
      setSlides((prev) => [
        ...prev,
        { image_url: res.url, caption: '', cta_label: '', cta_url: '', sort_order: prev.length },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadVideo = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const res = await uploadAdvertisementMedia(role, file);
      setVideoUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadPoster = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const res = await uploadAdvertisementMedia(role, file);
      setVideoPosterUrl(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Poster upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const submitWith = async (submitNow: boolean) => {
    setError(null);
    if (title.trim().length < 2) {
      setError('Please enter a title (at least 2 characters).');
      return;
    }
    if (adType === 'carousel' && slides.filter((s) => s.image_url.trim()).length === 0) {
      setError('Please upload or add at least one slide image.');
      return;
    }
    if (adType === 'video' && !videoUrl.trim()) {
      setError('Please upload a video or enter a video URL.');
      return;
    }

    const payload: AdvertisementPayload = {
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      ad_type: adType,
      city_id: cityId === 'pan_india' ? null : Number(cityId),
      cta_label: ctaLabel.trim() || null,
      cta_url: ctaUrl.trim() || null,
      video_url: adType === 'video' ? videoUrl.trim() : null,
      video_poster_url: adType === 'video' ? videoPosterUrl.trim() || null : null,
      starts_at: startsAt ? new Date(startsAt).toISOString() : null,
      ends_at: endsAt ? new Date(endsAt).toISOString() : null,
      slides:
        adType === 'carousel'
          ? slides
              .filter((s) => s.image_url.trim())
              .map((s, idx) => ({
                image_url: s.image_url.trim(),
                caption: s.caption?.trim() || null,
                cta_label: s.cta_label?.trim() || null,
                cta_url: s.cta_url?.trim() || null,
                sort_order: idx,
              }))
          : [],
      ...(isAdmin
        ? {
            builder_id: builderId === 'platform' ? null : Number(builderId),
            priority: Number(priority) || 0,
            is_active: isActive,
          }
        : { submit_now: submitNow }),
    };

    setSaving(true);
    try {
      await onSave(payload);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save advertisement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editing ? 'Edit Advertisement' : 'New Advertisement'}
          </DialogTitle>
          <DialogDescription>
            {isAdmin
              ? 'Publish a Carousel or Video hero advertisement directly (on behalf of a builder or for EDNO Realty).'
              : 'Create a Carousel or Video hero advertisement and submit it for Super Admin approval.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {error ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </div>
          ) : null}

          {/* Format selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setAdType('carousel')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors',
                adType === 'carousel'
                  ? 'border-gold bg-gold-tint text-gold-tint-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              <Images className="h-4 w-4" />
              Carousel (Images)
            </button>
            <button
              type="button"
              onClick={() => setAdType('video')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors',
                adType === 'video'
                  ? 'border-gold bg-gold-tint text-gold-tint-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              <Film className="h-4 w-4" />
              Video (MP4 / WebM)
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ad-title">Headline / Title *</Label>
              <Input
                id="ad-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Discover Sky Villas in Vaishali Nagar"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ad-subtitle">Subtitle</Label>
              <Textarea
                id="ad-subtitle"
                rows={2}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short tagline shown under the headline..."
              />
            </div>

            {isAdmin ? (
              <div className="space-y-1.5">
                <Label>Builder (Optional)</Label>
                <StaticDropdown
                  options={builderOptions}
                  value={builderId}
                  onChange={(v) => typeof v === 'string' && setBuilderId(v)}
                  clearable={false}
                  searchable={builders.length > 5}
                />
              </div>
            ) : null}

            <div className={cn('space-y-1.5', !isAdmin && 'sm:col-span-2')}>
              <Label>Target City</Label>
              <StaticDropdown
                options={cityOptions}
                value={cityId}
                onChange={(v) => typeof v === 'string' && setCityId(v)}
                clearable={false}
                searchable={cities.length > 5}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ad-cta-label">Button Label (CTA)</Label>
              <Input
                id="ad-cta-label"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="e.g. Explore Project"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-cta-url">Button Link (URL or /path)</Label>
              <Input
                id="ad-cta-url"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="e.g. /projects/123"
              />
            </div>
          </div>

          {/* Media section */}
          {adType === 'carousel' ? (
            <div className="space-y-3 rounded-lg border border-border bg-surface-low p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-sm font-semibold">Carousel Slides ({slides.length})</Label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:border-gold">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload Image
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadSlideImage(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setSlides((prev) => [
                        ...prev,
                        { image_url: '', caption: '', sort_order: prev.length },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add URL
                  </Button>
                </div>
              </div>

              {slides.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Upload JPG/PNG/WebP images (recommended 1920×900 landscape) for the hero carousel.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {slides.map((slide, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col gap-2 rounded-md border border-border bg-card p-3 sm:flex-row sm:items-center"
                    >
                      <div className="h-16 w-28 shrink-0 overflow-hidden rounded bg-muted">
                        {slide.image_url ? (
                          <img
                            src={resolveMediaUrl(slide.image_url)}
                            alt={slide.caption || `Slide ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                        <Input
                          value={slide.image_url}
                          onChange={(e) =>
                            setSlides((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, image_url: e.target.value } : s,
                              ),
                            )
                          }
                          placeholder="Image URL"
                          className="h-8 text-xs"
                        />
                        <Input
                          value={slide.caption ?? ''}
                          onChange={(e) =>
                            setSlides((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, caption: e.target.value } : s,
                              ),
                            )
                          }
                          placeholder="Slide caption (optional)"
                          className="h-8 text-xs"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          setSlides((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove slide ${idx + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-border bg-surface-low p-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ad-video-url">Video URL (MP4 / WebM) *</Label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1 text-xs font-semibold hover:border-gold">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload Video
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      className="sr-only"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadVideo(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <Input
                  id="ad-video-url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://... or upload MP4/WebM (max 50MB)"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="ad-poster-url">Poster Thumbnail (Optional)</Label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1 text-xs font-semibold hover:border-gold">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Poster
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadPoster(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <Input
                  id="ad-poster-url"
                  value={videoPosterUrl}
                  onChange={(e) => setVideoPosterUrl(e.target.value)}
                  placeholder="Fallback image shown while video loads"
                />
              </div>
            </div>
          )}

          {/* Schedule & Priority */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ad-start">Start Date &amp; Time (Optional)</Label>
              <Input
                id="ad-start"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-end">End Date &amp; Time (Optional)</Label>
              <Input
                id="ad-end"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </div>
          </div>

          {isAdmin ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-3">
              <div className="flex items-center gap-2">
                <Label htmlFor="ad-priority" className="text-xs font-semibold">
                  Priority
                </Label>
                <Input
                  id="ad-priority"
                  type="number"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="h-8 w-20 text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={isActive} onCheckedChange={setIsActive} />
                <span className="text-xs font-semibold">Active immediately</span>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {isAdmin ? (
            <Button type="button" disabled={saving || uploading} onClick={() => void submitWith(false)}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Publish Ad'}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={saving || uploading}
                onClick={() => void submitWith(false)}
              >
                Save Draft
              </Button>
              <Button
                type="button"
                disabled={saving || uploading}
                onClick={() => void submitWith(true)}
              >
                {saving ? 'Submitting...' : 'Submit for Approval'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
