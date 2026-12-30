'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Palette, Pencil, Plus, Trash2 } from 'lucide-react';
import { feedbackModal } from '@/components/common/feedback-modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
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
import { ApiClientError } from '@/lib/api-client';
import { FestiveLogo } from './festive-logo';
import {
  createFestiveCampaignApi,
  deleteFestiveCampaignApi,
  fetchFestiveCampaigns,
  updateFestiveCampaignApi,
  type FestiveCampaign,
  type FestiveCampaignStatus,
  type FestiveLogoVariant,
  type FestiveThemeKey,
} from './festive-themes.api';

function inferThemeFromTitle(title: string): {
  theme_key: FestiveThemeKey;
  logo_variant: FestiveLogoVariant;
  accent_color: string;
} {
  const lower = title.toLowerCase();
  if (lower.includes('diwali') || lower.includes('dipavali') || lower.includes('deepavali')) {
    return { theme_key: 'diwali', logo_variant: 'diwali_deepak', accent_color: '#D97706' };
  }
  if (lower.includes('holi')) {
    return { theme_key: 'holi', logo_variant: 'holi_colors', accent_color: '#EC4899' };
  }
  if (lower.includes('republic')) {
    return { theme_key: 'republic_day', logo_variant: 'tricolor', accent_color: '#F97316' };
  }
  if (lower.includes('independence')) {
    return { theme_key: 'independence_day', logo_variant: 'tricolor', accent_color: '#16A34A' };
  }
  if (lower.includes('eid')) {
    return { theme_key: 'eid', logo_variant: 'default', accent_color: '#059669' };
  }
  if (lower.includes('christmas') || lower.includes('xmas')) {
    return { theme_key: 'christmas', logo_variant: 'christmas', accent_color: '#DC2626' };
  }
  if (lower.includes('new year')) {
    return { theme_key: 'new_year', logo_variant: 'new_year', accent_color: '#EAB308' };
  }
  return { theme_key: 'new_year', logo_variant: 'new_year', accent_color: '#EAB308' };
}

function StatusBadge({ status }: { status: FestiveCampaignStatus }) {
  const map: Record<FestiveCampaignStatus, { cls: string; label: string }> = {
    live: { cls: 'bg-emerald-badge text-emerald-badge-foreground', label: 'Live' },
    scheduled: { cls: 'bg-indigo-badge text-indigo-badge-foreground', label: 'Scheduled' },
    expired: { cls: 'bg-slate-badge text-slate-badge-foreground', label: 'Expired' },
    draft: { cls: 'bg-slate-badge text-slate-badge-foreground', label: 'Draft' },
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${map[status].cls}`}
    >
      {map[status].label}
    </span>
  );
}

export function FestiveThemesAdminPage() {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<FestiveCampaign | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<number | null>(null);
  const [title, setTitle] = React.useState('');

  const campaignsQuery = useQuery({
    queryKey: ['super-admin', 'festive-campaigns'],
    queryFn: fetchFestiveCampaigns,
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['super-admin', 'festive-campaigns'] });
    void qc.invalidateQueries({ queryKey: ['public', 'festive-active'] });
  };

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setModalOpen(true);
  };

  const openEdit = (c: FestiveCampaign) => {
    setEditing(c);
    setTitle(c.banner_headline || c.name);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length < 2) {
      feedbackModal.error({
        title: 'Title required',
        description: 'Please enter a festival title (e.g. Happy Holi, Happy Diwali).',
      });
      return;
    }

    const inferred = inferThemeFromTitle(trimmed);
    const now = new Date();
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    setSaving(true);
    try {
      const payload = {
        name: trimmed,
        theme_key: inferred.theme_key,
        logo_variant: inferred.logo_variant,
        custom_logo_url: null,
        banner_enabled: true,
        banner_placement: 'top_ribbon' as const,
        banner_headline: trimmed,
        banner_subtext: null,
        banner_image_url: null,
        cta_label: null,
        cta_url: null,
        accent_color: inferred.accent_color,
        is_dismissible: true,
        starts_at: editing ? editing.starts_at : now.toISOString(),
        ends_at: editing ? editing.ends_at : nextMonth.toISOString(),
        priority: editing ? editing.priority : 10,
        is_active: editing ? editing.is_active : true,
      };

      if (editing) {
        await updateFestiveCampaignApi(editing.id, payload);
      } else {
        await createFestiveCampaignApi(payload);
      }
      invalidateAll();
      setModalOpen(false);
      feedbackModal.success({
        title: editing ? 'Festival updated' : 'Festival added',
        description: `"${trimmed}" is saved.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Save failed',
        description: err instanceof ApiClientError ? err.message : 'Failed to save festival theme.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (c: FestiveCampaign, next: boolean) => {
    setTogglingId(c.id);
    try {
      await updateFestiveCampaignApi(c.id, { is_active: next });
      invalidateAll();
      feedbackModal.success({
        title: next ? 'Theme set Live' : 'Theme set Off',
        description: next
          ? `"${c.banner_headline || c.name}" is now visible in the top bar.`
          : `"${c.banner_headline || c.name}" is now hidden.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Toggle failed',
        description: err instanceof ApiClientError ? err.message : 'Could not update status.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (c: FestiveCampaign) => {
    try {
      await deleteFestiveCampaignApi(c.id);
      invalidateAll();
      feedbackModal.success({
        title: 'Theme deleted',
        description: `"${c.banner_headline || c.name}" has been removed.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Delete failed',
        description: err instanceof ApiClientError ? err.message : 'Could not delete theme.',
      });
    }
  };

  const campaigns = campaignsQuery.data ?? [];
  const previewInferred = inferThemeFromTitle(title || 'Happy Diwali');

  return (
    <PageContainer>
      <PageHeader
        title="Festive Themes"
        description="Add a festival title like Happy Holi or Happy Diwali — the matching animation and accent apply automatically."
        actions={
          <Button type="button" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New Festival Theme
          </Button>
        }
      />

      {campaignsQuery.isLoading ? (
        <LoadingState label="Loading festive themes..." />
      ) : campaignsQuery.isError ? (
        <ErrorState
          title="Unable to load festive themes"
          description="Please check your connection and try again."
          onRetry={() => void campaignsQuery.refetch()}
        />
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={<Palette className="h-6 w-6 text-muted-foreground" />}
          title="No festive themes yet"
          description="Add a simple festival title like Happy Holi, Happy Diwali, or Happy New Year 2027."
          action={
            <Button type="button" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Festival Theme
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {campaigns.map((c) => (
            <Card key={c.id} className="flex flex-col overflow-hidden">
              <div
                className="relative flex h-20 items-center justify-center gap-2 overflow-hidden border-b border-border bg-card px-4"
                style={{ borderTop: `3px solid ${c.accent_color || '#EAB308'}` }}
              >
                <FestiveLogo
                  variant={c.logo_variant}
                  themeKey={c.theme_key}
                  title={c.banner_headline || c.name}
                  className="h-11"
                />
              </div>

              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2.5">
                  <Switch
                    checked={c.is_active}
                    disabled={togglingId === c.id}
                    onCheckedChange={(next) => void handleQuickToggle(c, next)}
                  />
                  <StatusBadge status={c.status} />
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => openEdit(c)}
                    aria-label={`Edit ${c.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => void handleDelete(c)}
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Festival Theme' : 'New Festival Theme'}</DialogTitle>
            <DialogDescription>
              Just enter the festival title — the icon and color animate automatically in the top
              navbar.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div
              className="flex items-center justify-center rounded-md border border-border bg-card py-3"
              style={{ borderTopWidth: '2px', borderTopColor: previewInferred.accent_color }}
            >
              <FestiveLogo
                variant={previewInferred.logo_variant}
                themeKey={previewInferred.theme_key}
                title={title.trim() || 'Happy New Year | 2027'}
                className="h-11"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fc-title">Festival Title *</Label>
              <Input
                id="fc-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Happy New Year | 2027, Happy Holi, Happy Diwali"
                autoFocus
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Use <code className="rounded bg-muted px-1">|</code> to split into two lines inside
                the animated logo (e.g. Happy New Year | 2027).
              </p>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
