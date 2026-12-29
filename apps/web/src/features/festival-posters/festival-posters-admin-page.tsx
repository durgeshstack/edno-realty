'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { feedbackModal } from '@/components/common/feedback-modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { ApiClientError, resolveMediaUrl } from '@/lib/api-client';
import {
  createFestivalPosterApi,
  deleteFestivalPosterApi,
  fetchFestivalPosters,
  generateFestivalPosterImageApi,
  toggleFestivalPosterApi,
  updateFestivalPosterApi,
  uploadFestivalPosterImageApi,
  type FestivalDisplayType,
  type FestivalPoster,
  type FestivalPosterStatus,
} from './festival-posters.api';

const DISPLAY_TYPE_OPTIONS: DropdownOption<FestivalDisplayType>[] = [
  { value: 'modal', label: 'Popup Modal' },
  { value: 'banner', label: 'Top Banner' },
  { value: 'both', label: 'Both (Modal + Banner)' },
];

function StatusBadge({ status }: { status: FestivalPosterStatus }) {
  const styles: Record<FestivalPosterStatus, string> = {
    active: 'bg-emerald-badge text-emerald-badge-foreground',
    scheduled: 'bg-indigo-badge text-indigo-badge-foreground',
    expired: 'bg-slate-badge text-slate-badge-foreground',
    inactive: 'bg-slate-badge text-slate-badge-foreground',
  };
  const labels: Record<FestivalPosterStatus, string> = {
    active: 'Active',
    scheduled: 'Scheduled',
    expired: 'Expired',
    inactive: 'Inactive',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toIsoOrNull(localVal: string): string | null {
  if (!localVal.trim()) return null;
  const d = new Date(localVal);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

export function FestivalPostersAdminPage() {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<FestivalPoster | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<number | null>(null);

  // Form state
  const [title, setTitle] = React.useState('');
  const [subtitle, setSubtitle] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState('');
  const [imageFile, setImageFile] = React.useState<File | null>(null);
  const [ctaLabel, setCtaLabel] = React.useState('');
  const [ctaUrl, setCtaUrl] = React.useState('');
  const [displayType, setDisplayType] = React.useState<FestivalDisplayType>('modal');
  const [isActive, setIsActive] = React.useState(false);
  const [startsAt, setStartsAt] = React.useState('');
  const [endsAt, setEndsAt] = React.useState('');
  const [aiPrompt, setAiPrompt] = React.useState('');
  const [generatingAi, setGeneratingAi] = React.useState(false);

  const postersQuery = useQuery({
    queryKey: ['super-admin', 'festival-posters'],
    queryFn: () => fetchFestivalPosters(),
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['super-admin', 'festival-posters'] });
    void qc.invalidateQueries({ queryKey: ['public', 'festival-poster', 'active'] });
  };

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setSubtitle('');
    setImageUrl('');
    setImageFile(null);
    setCtaLabel('');
    setCtaUrl('');
    setDisplayType('modal');
    setIsActive(false);
    setStartsAt('');
    setEndsAt('');
    setAiPrompt('');
    setModalOpen(true);
  };

  const openEdit = (poster: FestivalPoster) => {
    setEditing(poster);
    setTitle(poster.title);
    setSubtitle(poster.subtitle ?? '');
    setImageUrl(poster.image_url ?? '');
    setImageFile(null);
    setCtaLabel(poster.cta_label ?? '');
    setCtaUrl(poster.cta_url ?? '');
    setDisplayType(poster.display_type);
    setIsActive(poster.is_active);
    setStartsAt(toDateInputValue(poster.starts_at));
    setEndsAt(toDateInputValue(poster.ends_at));
    setAiPrompt('');
    setModalOpen(true);
  };

  const handleGenerateAi = async () => {
    const trimmed = aiPrompt.trim();
    if (trimmed.length < 5) {
      feedbackModal.error({
        title: 'Prompt too short',
        description: 'Enter at least 5 characters describing the festival theme or offer.',
      });
      return;
    }
    setGeneratingAi(true);
    try {
      const result = await generateFestivalPosterImageApi({
        prompt: trimmed,
        title: title.trim() || undefined,
      });
      setImageUrl(result.image_url);
      setImageFile(null);
      feedbackModal.success({
        title: 'AI poster generated',
        description: 'Preview it below, then click Create/Save to keep it.',
      });
    } catch (err) {
      feedbackModal.error({
        title: 'AI generation failed',
        description:
          err instanceof ApiClientError ? err.message : 'Unable to generate poster image.',
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      feedbackModal.error({
        title: 'Title required',
        description: 'Please enter a festival poster title before saving.',
      });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        subtitle: subtitle.trim() || null,
        image_url: imageFile ? undefined : imageUrl.trim() || null,
        cta_label: ctaLabel.trim() || null,
        cta_url: ctaUrl.trim() || null,
        display_type: displayType,
        is_active: isActive,
        starts_at: toIsoOrNull(startsAt),
        ends_at: toIsoOrNull(endsAt),
      };

      const saved = editing
        ? await updateFestivalPosterApi(editing.id, payload)
        : await createFestivalPosterApi(payload);

      if (imageFile) {
        await uploadFestivalPosterImageApi(saved.id, imageFile);
      }

      invalidateAll();
      setModalOpen(false);
      feedbackModal.success({
        title: editing ? 'Festival poster updated' : 'Festival poster created',
        description: isActive
          ? `"${saved.title}" is now active on the landing and project detail pages.`
          : `"${saved.title}" has been saved as inactive.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Could not save poster',
        description: err instanceof ApiClientError ? err.message : 'Failed to save festival poster',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (poster: FestivalPoster, next: boolean) => {
    setTogglingId(poster.id);
    try {
      await toggleFestivalPosterApi(poster.id, next);
      invalidateAll();
      feedbackModal.success({
        title: next ? 'Poster activated' : 'Poster deactivated',
        description: next
          ? `"${poster.title}" is now live. Any other active poster was deactivated automatically.`
          : `"${poster.title}" is no longer shown publicly.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Status update failed',
        description:
          err instanceof ApiClientError ? err.message : 'Failed to update poster status',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (poster: FestivalPoster) => {
    try {
      await deleteFestivalPosterApi(poster.id);
      invalidateAll();
      feedbackModal.success({
        title: 'Poster deleted',
        description: `"${poster.title}" has been removed.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Delete failed',
        description:
          err instanceof ApiClientError ? err.message : 'Failed to delete festival poster',
      });
    }
  };

  const posters = postersQuery.data ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Festival Posters"
        description="Configure dynamic festival banners and popups shown on the landing and project detail pages. Only one poster can be active at a time."
        actions={
          <Button type="button" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New Festival Poster
          </Button>
        }
      />

      {postersQuery.isLoading ? (
        <LoadingState label="Loading festival posters..." />
      ) : postersQuery.isError ? (
        <ErrorState
          title="Unable to load festival posters"
          description="Please check your connection and try again."
          onRetry={() => void postersQuery.refetch()}
        />
      ) : posters.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6 text-muted-foreground" />}
          title="No festival posters configured yet"
          description="Create your first festival announcement, upload a poster image, choose Modal or Banner display, and activate it when ready."
          action={
            <Button type="button" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create Poster
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {posters.map((poster) => {
            const thumb = poster.image_url ? resolveMediaUrl(poster.image_url) : null;
            return (
              <Card key={poster.id} className="flex flex-col overflow-hidden">
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border bg-surface-low">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={poster.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
                      <Sparkles className="h-5 w-5" />
                      <span>No image uploaded</span>
                    </div>
                  )}
                  <div className="absolute top-2.5 left-2.5">
                    <StatusBadge status={poster.computed_status} />
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-foreground">{poster.title}</h3>
                    {poster.subtitle ? (
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {poster.subtitle}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-muted-foreground">
                    <span className="rounded bg-surface-low px-2 py-0.5 uppercase tracking-wide">
                      {poster.display_type === 'both'
                        ? 'Modal + Banner'
                        : poster.display_type === 'banner'
                          ? 'Top Banner'
                          : 'Popup Modal'}
                    </span>
                    {poster.starts_at || poster.ends_at ? (
                      <span className="tabular-nums">
                        {poster.starts_at
                          ? new Date(poster.starts_at).toLocaleDateString('en-IN')
                          : 'Now'}{' '}
                        –{' '}
                        {poster.ends_at
                          ? new Date(poster.ends_at).toLocaleDateString('en-IN')
                          : 'Open'}
                      </span>
                    ) : (
                      <span>No date limit</span>
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                      <Switch
                        checked={poster.is_active}
                        disabled={togglingId === poster.id}
                        onCheckedChange={(next) => void handleToggle(poster, next)}
                      />
                      <span>{poster.is_active ? 'Active' : 'Inactive'}</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Edit ${poster.title}`}
                        onClick={() => openEdit(poster)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${poster.title}`}
                        onClick={() => void handleDelete(poster)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Edit Festival Poster' : 'New Festival Poster'}
            </DialogTitle>
            <DialogDescription>
              Activating this poster will automatically deactivate any other active festival poster.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="fp-title">Title *</Label>
              <Input
                id="fp-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Diwali Festive Offer 2026"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fp-subtitle">Subtitle / Message</Label>
              <Textarea
                id="fp-subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short festive greeting or offer summary..."
                rows={2}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Display Style</Label>
                <StaticDropdown
                  options={DISPLAY_TYPE_OPTIONS}
                  value={displayType}
                  onChange={(val) => {
                    if (val === 'modal' || val === 'banner' || val === 'both') {
                      setDisplayType(val);
                    }
                  }}
                  searchable={false}
                  clearable={false}
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                  <Switch checked={isActive} onCheckedChange={setIsActive} />
                  <span>Activate immediately</span>
                </label>
              </div>
            </div>

            <div className="space-y-2.5 rounded-md border border-border bg-surface-low p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-badge-foreground">
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate Poster with AI (Cloudflare FLUX)
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: 'Diwali',
                    text: 'Golden diyas and warm luxury apartment balcony lights at night, Diwali celebration',
                  },
                  {
                    label: 'Holi',
                    text: 'Vibrant pastel Holi powder accents over modern white architectural villa facade',
                  },
                  {
                    label: 'New Year',
                    text: 'Modern skyline residences illuminated with golden New Year fireworks bokeh',
                  },
                  {
                    label: 'Navratri',
                    text: 'Festive marigold garlands and warm evening lighting on luxury courtyard homes',
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setAiPrompt(preset.text)}
                    className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:border-ring"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Describe festival artwork (e.g. Diwali golden diyas with modern homes)..."
                  className="h-9 bg-card text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-9 shrink-0"
                  disabled={generatingAi || saving}
                  onClick={() => void handleGenerateAi()}
                >
                  {generatingAi ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Generate
                    </>
                  )}
                </Button>
              </div>
              {imageUrl && !imageFile ? (
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-border bg-card">
                  <img
                    src={resolveMediaUrl(imageUrl) ?? imageUrl}
                    alt="Poster preview"
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fp-image">Poster Image (JPG / PNG / WEBP, max 5 MB)</Label>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="fp-image"
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded border border-border bg-surface-low px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-high/60"
                >
                  <ImagePlus className="h-4 w-4" />
                  <span>{imageFile ? imageFile.name : 'Choose image file'}</span>
                </label>
                <input
                  id="fp-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                />
                {imageFile ? (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => setImageFile(null)}
                  >
                    Clear
                  </button>
                ) : null}
              </div>
              <Input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Or paste an image URL (https://...)"
                className="mt-1.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fp-cta-label">Button Label (Optional)</Label>
                <Input
                  id="fp-cta-label"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Explore Projects"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fp-cta-url">Button Link (Optional)</Label>
                <Input
                  id="fp-cta-url"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder="/#projects"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fp-starts">Start Date (Optional)</Label>
                <Input
                  id="fp-starts"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fp-ends">End Date (Optional)</Label>
                <Input
                  id="fp-ends"
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Poster'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
