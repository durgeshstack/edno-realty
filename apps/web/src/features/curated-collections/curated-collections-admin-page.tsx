'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { feedbackModal } from '@/components/common/feedback-modal';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError } from '@/lib/api-client';
import { cn, formatProjectName } from '@/lib/utils';
import {
  assignProjectToCollection,
  fetchAdminCuratedCollections,
  removeCollectionProject,
  reorderCollectionProjects,
} from './curated-collections.api';

export function CuratedCollectionsAdminPage(): React.JSX.Element {
  const qc = useQueryClient();
  const [selectedCityId, setSelectedCityId] = React.useState<number | null>(null);
  const [activeCollectionId, setActiveCollectionId] = React.useState<number | null>(null);
  const [pickProjectId, setPickProjectId] = React.useState<string>('');
  const [busy, setBusy] = React.useState(false);

  const query = useQuery({
    queryKey: ['admin-curated-collections', selectedCityId ?? 'default'],
    queryFn: () => fetchAdminCuratedCollections(selectedCityId),
  });

  const data = query.data;
  const effectiveCityId = selectedCityId ?? data?.selected_city_id ?? null;

  React.useEffect(() => {
    if (!data) return;
    if (selectedCityId === null && data.selected_city_id !== null) {
      setSelectedCityId(data.selected_city_id);
    }
    if (activeCollectionId === null && data.collections.length > 0) {
      setActiveCollectionId(data.collections[0]!.id);
    }
  }, [activeCollectionId, data, selectedCityId]);

  const activeCollection =
    data?.collections.find((c) => c.id === activeCollectionId) ??
    data?.collections[0] ??
    null;

  const cityOptions = React.useMemo<DropdownOption<string>[]>(
    () => (data?.cities ?? []).map((c) => ({ value: String(c.id), label: c.name })),
    [data?.cities],
  );

  const assignedIds = React.useMemo(
    () => new Set((activeCollection?.items ?? []).map((i) => i.project_id)),
    [activeCollection?.items],
  );

  const projectOptions = React.useMemo<DropdownOption<string>[]>(
    () =>
      (data?.available_projects ?? [])
        .filter((p) => !assignedIds.has(p.id))
        .map((p) => ({
          value: String(p.id),
          label: `${p.name} (${p.project_code})`,
        })),
    [assignedIds, data?.available_projects],
  );

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['admin-curated-collections'] });
    await qc.invalidateQueries({ queryKey: ['public-curated-collections'] });
  };

  const handleAssign = async () => {
    if (!effectiveCityId || !activeCollection || !pickProjectId) return;
    setBusy(true);
    try {
      await assignProjectToCollection({
        collection_id: activeCollection.id,
        city_id: effectiveCityId,
        project_id: Number(pickProjectId),
      });
      setPickProjectId('');
      await refresh();
      feedbackModal.success({
        title: 'Project Added',
        description: `Added to "${activeCollection.name}".`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Failed to Add Project',
        description: err instanceof ApiClientError ? err.message : 'Unable to assign project.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    if (!effectiveCityId || !activeCollection) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= activeCollection.items.length) return;

    const nextIds = activeCollection.items.map((i) => i.project_id);
    const [moved] = nextIds.splice(index, 1);
    nextIds.splice(targetIdx, 0, moved!);

    setBusy(true);
    try {
      await reorderCollectionProjects({
        collection_id: activeCollection.id,
        city_id: effectiveCityId,
        project_ids: nextIds,
      });
      await refresh();
    } catch (err) {
      feedbackModal.error({
        title: 'Reorder Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to reorder projects.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (mappingId: number) => {
    setBusy(true);
    try {
      await removeCollectionProject(mappingId);
      await refresh();
      feedbackModal.success({
        title: 'Removed',
        description: 'Project removed from this collection.',
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Remove Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to remove project.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Curated Collections"
        description="Arrange Edno Select, Spotlight, High Demand, Edno Originals, Prime Verdict, and First Look projects city-wise."
        actions={
          cityOptions.length > 0 ? (
            <div className="w-52">
              <StaticDropdown<string>
                options={cityOptions}
                value={effectiveCityId ? String(effectiveCityId) : ''}
                onChange={(v) => {
                  if (typeof v === 'string' && v) setSelectedCityId(Number(v));
                }}
                clearable={false}
                placeholder="Select city"
              />
            </div>
          ) : null
        }
      />

      {/* Collection Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {(data?.collections ?? []).map((col) => {
          const isActive = activeCollection?.id === col.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => {
                setActiveCollectionId(col.id);
                setPickProjectId('');
              }}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors',
                isActive
                  ? 'border-gold bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:border-gold hover:text-foreground',
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{col.name}</span>
              <span className="rounded-full bg-background/20 px-1.5 py-0.5 text-[10px] tabular-nums">
                {col.items.length}
              </span>
            </button>
          );
        })}
      </div>

      {activeCollection ? (
        <Card className="space-y-5 p-5">
          <div className="flex flex-col gap-3 border-b border-border pb-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">{activeCollection.name}</h2>
              <p className="text-xs text-muted-foreground">{activeCollection.description}</p>
            </div>

            <div className="flex w-full items-center gap-2 md:w-auto">
              <div className="w-full md:w-72">
                <StaticDropdown<string>
                  options={projectOptions}
                  value={pickProjectId}
                  onChange={(v) => setPickProjectId(typeof v === 'string' ? v : '')}
                  placeholder={
                    projectOptions.length > 0
                      ? 'Select project to add...'
                      : 'All published projects added'
                  }
                  disabled={projectOptions.length === 0 || busy}
                />
              </div>
              <Button
                type="button"
                size="sm"
                disabled={!pickProjectId || busy}
                onClick={() => void handleAssign()}
                className="shrink-0 gap-1"
              >
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
          </div>

          {activeCollection.items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No projects assigned to <strong>{activeCollection.name}</strong> in this city yet.
            </div>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {activeCollection.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-xs font-bold tabular-nums text-foreground">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {formatProjectName(item.project_name)}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.project_code} · {item.builder_name}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === 0 || busy}
                      onClick={() => void handleMove(idx, -1)}
                      aria-label="Move up"
                      className="h-8 w-8"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === activeCollection.items.length - 1 || busy}
                      onClick={() => void handleMove(idx, 1)}
                      aria-label="Move down"
                      className="h-8 w-8"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      onClick={() => void handleRemove(item.id)}
                      aria-label="Remove project"
                      className="h-8 w-8 text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}
    </PageContainer>
  );
}
