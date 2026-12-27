'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  EyeOff,
  FileText,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  Save,
  Video,
  XCircle,
} from 'lucide-react';
import { LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { formatINR, formatISTDateTime, formatRelativeTime } from '../data/mock-projects-data';
import { useProjectsStore } from '../stores/projects-store';
import type { ArchiveBlockedDetails, ProjectMediaType, ProjectUnitStatus } from '../types';
import { ProjectBuilderCommissionCard } from '@/features/commission-rules/components/project-builder-commission-card';
import {
  ApproveProjectModal,
  ArchiveBlockedModal,
  ProjectStatusBadge,
  ReasonActionModal,
} from './project-modals';

export interface ProjectDetailPageProps {
  projectId: number | null;
  roleScope: 'super_admin' | 'city_admin';
  scopedCityId?: number;
  fromQueue?: boolean;
}

type TabKey = 'basic' | 'media' | 'units' | 'history';

const MEDIA_LABELS: Record<ProjectMediaType, string> = {
  image: 'Image',
  video: 'Video',
  floor_plan: 'Floor Plan',
  brochure: 'Brochure',
  price_list: 'Price List',
};

const UNIT_BADGE: Record<ProjectUnitStatus, string> = {
  available: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  on_hold: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  blocked: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
};

export function ProjectDetailPage({
  projectId,
  roleScope,
  scopedCityId,
  fromQueue = false,
}: ProjectDetailPageProps): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();

  const projects = useProjectsStore((s) => s.projects);
  const history = useProjectsStore((s) => s.history);
  const isLoading = useProjectsStore((s) => s.isLoading);
  const loadProjects = useProjectsStore((s) => s.loadProjects);
  const approveProjectAsync = useProjectsStore((s) => s.approveProjectAsync);
  const rejectProjectAsync = useProjectsStore((s) => s.rejectProjectAsync);
  const unpublishProjectAsync = useProjectsStore((s) => s.unpublishProjectAsync);
  const publishProjectAsync = useProjectsStore((s) => s.publishProjectAsync);
  const archiveProjectAsync = useProjectsStore((s) => s.archiveProjectAsync);
  const saveInternalNotesAsync = useProjectsStore((s) => s.saveInternalNotesAsync);

  React.useEffect(() => {
    void loadProjects(true);
  }, [loadProjects]);

  const project = React.useMemo(
    () => (projectId !== null ? projects.find((p) => p.id === projectId) ?? null : null),
    [projects, projectId],
  );

  const projectHistory = React.useMemo(
    () =>
      projectId !== null
        ? history
            .filter((h) => h.project_id === projectId)
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        : [],
    [history, projectId],
  );

  const initialTab = (searchParams.get('tab') as TabKey | null) ?? 'basic';
  const [activeTab, setActiveTab] = React.useState<TabKey>(
    ['basic', 'media', 'units', 'history'].includes(initialTab) ? initialTab : 'basic',
  );
  const [notes, setNotes] = React.useState('');
  const [mediaPreview, setMediaPreview] = React.useState<string | null>(null);
  const [approveOpen, setApproveOpen] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [unpublishOpen, setUnpublishOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [archiveBlocked, setArchiveBlocked] = React.useState<ArchiveBlockedDetails | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  React.useEffect(() => {
    if (project) setNotes(project.internal_notes);
  }, [project]);

  const showFeedback = (type: 'ok' | 'error', text: string): void => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const basePath =
    roleScope === 'city_admin' ? '/city-admin/projects' : '/super-admin/projects';
  const queuePath =
    roleScope === 'city_admin'
      ? '/city-admin/projects/approvals'
      : '/super-admin/projects/pending-approval';

  if (!project && isLoading) {
    return (
      <PageContainer>
        <LoadingState label="Loading project details..." />
      </PageContainer>
    );
  }

  if (!project) {
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-foreground">Project Not Found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The project you requested does not exist or the link is invalid.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link href={fromQueue ? queuePath : basePath}>Back</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  // City Admin scope guard (BR-1)
  if (roleScope === 'city_admin' && scopedCityId !== undefined && project.city.id !== scopedCityId) {
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-destructive">Access Denied</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You don&apos;t have access to this project because it belongs to another city.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link href={queuePath}>Back to Approval Queue</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'basic', label: 'Basic Info', icon: Building2 },
    { key: 'media', label: `Media (${project.media.length})`, icon: ImageIcon },
    { key: 'units', label: `Units (${project.units.total})`, icon: Layers },
    { key: 'history', label: `History (${projectHistory.length})`, icon: History },
  ];

  return (
    <PageContainer className="space-y-6 pb-20">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href={fromQueue ? queuePath : basePath}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            {fromQueue ? 'Back to Approval Queue' : 'Back to Projects'}
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{project.project_code}</span>
          <ProjectStatusBadge status={project.status} />
        </div>
      </div>

      <PageHeader
        title={`${project.status === 'pending_approval' ? 'Review: ' : ''}${project.name}`}
        description={`${project.builder.name} (${project.builder.builder_code}) · ${project.city.name} (${project.city.state_code}) · Submitted ${formatRelativeTime(project.submitted_at)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {project.status === 'published' ? (
              <Button variant="outline" size="sm" onClick={() => setUnpublishOpen(true)}>
                <EyeOff className="mr-1.5 h-4 w-4" /> Unpublish
              </Button>
            ) : ['draft', 'unpublished', 'auto_unpublished'].includes(project.status) ? (
              <Button
                size="sm"
                onClick={() => {
                  void publishProjectAsync(project.id).then((res) => {
                    if (res.ok) showFeedback('ok', 'Project re-published successfully.');
                    else showFeedback('error', res.error ?? 'Failed to publish project.');
                  });
                }}
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" /> Publish
              </Button>
            ) : null}
            {project.status !== 'archived' && project.status !== 'pending_approval' ? (
              <Button variant="destructive" size="sm" onClick={() => setArchiveOpen(true)}>
                <Archive className="mr-1.5 h-4 w-4" /> Archive
              </Button>
            ) : null}
          </div>
        }
      />

      {feedback ? (
        <div
          className={
            feedback.type === 'ok'
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {feedback.text}
        </div>
      ) : null}

      {project.status === 'rejected' && project.rejection_reason ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-400">
          <p className="font-semibold">Rejection Reason</p>
          <p className="mt-0.5 text-xs">{project.rejection_reason}</p>
        </div>
      ) : null}

      {project.status === 'archived' && project.archived_reason ? (
        <div className="rounded-lg border border-zinc-500/30 bg-zinc-500/10 px-4 py-3 text-sm text-foreground">
          <p className="font-semibold">Archived Permanently</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {project.archived_reason} — {project.archived_by} ({formatISTDateTime(project.archived_at)})
          </p>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab: Basic Info */}
      {activeTab === 'basic' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Project Information (Read-Only)</h3>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Lock className="h-3 w-3" /> Admins cannot edit project fields
              </span>
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Project Name</dt>
                <dd className="font-medium text-foreground">{project.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Project Code</dt>
                <dd className="font-mono font-medium text-foreground">{project.project_code}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Builder</dt>
                <dd className="font-medium text-foreground">
                  {project.builder.name} · <span className="font-mono text-xs">{project.builder.builder_code}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Builder Type</dt>
                <dd className="capitalize font-medium text-foreground">{project.builder.type}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">City</dt>
                <dd className="font-medium text-foreground">
                  {project.city.name} ({project.city.state_code})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Project Type</dt>
                <dd className="capitalize font-medium text-foreground">{project.project_type}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Location</dt>
                <dd className="font-medium text-foreground">{project.location}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">RERA Number (Store-only)</dt>
                <dd className="font-mono font-medium text-foreground">{project.rera_number || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Submitted At</dt>
                <dd className="font-medium text-foreground">{formatISTDateTime(project.submitted_at)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Reviewed By</dt>
                <dd className="font-medium text-foreground">
                  {project.reviewed_by
                    ? `${project.reviewed_by} (${formatISTDateTime(project.reviewed_at)})`
                    : 'Pending review'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Description</dt>
                <dd className="mt-1 text-foreground">{project.description}</dd>
              </div>
            </dl>
          </Card>

          {roleScope === 'super_admin' ? (
            <ProjectBuilderCommissionCard
              projectId={project.id}
              builderId={project.builder.id}
            />
          ) : null}

          <Card className="p-5">
            <Label htmlFor="project-internal-notes" className="text-sm font-semibold">
              Internal Notes
            </Label>
            <p className="mb-3 mt-0.5 text-xs text-muted-foreground">
              Reviewer-only comments. <strong>Not visible</strong> to the builder.
            </p>
            <textarea
              id="project-internal-notes"
              rows={6}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add internal review observations..."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <Button
              type="button"
              size="sm"
              className="mt-3 w-full"
              variant="outline"
              onClick={() => {
                void saveInternalNotesAsync(project.id, notes).then((res) => {
                  if (res.ok) showFeedback('ok', 'Internal notes saved.');
                  else showFeedback('error', res.error ?? 'Failed to save notes.');
                });
              }}
            >
              <Save className="mr-1.5 h-3.5 w-3.5" /> Save Notes
            </Button>
          </Card>
        </div>
      ) : null}

      {/* Tab: Media */}
      {activeTab === 'media' ? (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Uploaded Media (Bulk Review)</h3>
            <span className="text-xs text-muted-foreground">{project.media.length} file(s)</span>
          </div>
          {project.media.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No media uploaded.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {project.media.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-muted/20 p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground">
                      {m.type === 'image' ? (
                        <ImageIcon className="h-5 w-5" />
                      ) : m.type === 'video' ? (
                        <Video className="h-5 w-5" />
                      ) : (
                        <FileText className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{m.label}</p>
                      <p className="text-xs text-muted-foreground">{MEDIA_LABELS[m.type]}</p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {m.file_name}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMediaPreview(m.file_name)}
                  >
                    Preview
                  </Button>
                </div>
              ))}
            </div>
          )}
          {mediaPreview ? (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
              <span>
                Previewing <strong>{mediaPreview}</strong> (demo viewer)
              </span>
              <button
                type="button"
                onClick={() => setMediaPreview(null)}
                className="font-medium text-primary hover:underline"
              >
                Close
              </button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {/* Tab: Units */}
      {activeTab === 'units' ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Total Units</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {project.units.total}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Available</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {project.units.by_status.available}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">On Hold</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {project.units.by_status.on_hold}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-muted-foreground">Blocked</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {project.units.by_status.blocked}
              </p>
            </Card>
          </div>

          <Card className="overflow-hidden">
            {project.units.sample.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">No units added.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Unit #</th>
                      <th className="px-4 py-2.5 font-medium">Floor</th>
                      <th className="px-4 py-2.5 font-medium">Type</th>
                      <th className="px-4 py-2.5 font-medium">Area (sqft)</th>
                      <th className="px-4 py-2.5 font-medium">Price</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {project.units.sample.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-2.5 font-mono font-medium">{u.unit_number}</td>
                        <td className="px-4 py-2.5">{u.floor}</td>
                        <td className="px-4 py-2.5">{u.unit_type}</td>
                        <td className="px-4 py-2.5 tabular-nums">{u.area_sqft}</td>
                        <td className="px-4 py-2.5 tabular-nums">{formatINR(u.price)}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={cn(
                              'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize',
                              UNIT_BADGE[u.status],
                            )}
                          >
                            {u.status.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* Tab: History */}
      {activeTab === 'history' ? (
        <Card className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-foreground">Review History Timeline</h3>
          {projectHistory.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No review history yet.</p>
          ) : (
            <div className="space-y-4">
              {projectHistory.map((h) => (
                <div key={h.id} className="border-l-2 border-primary/40 pl-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold capitalize text-foreground">
                      {h.action.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ({h.from_status} → {h.to_status})
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {h.actor_name} · {formatISTDateTime(h.created_at)}
                  </p>
                  {h.reason ? (
                    <p className="mt-1 rounded bg-muted/40 px-2.5 py-1.5 text-xs text-foreground">
                      Reason: {h.reason}
                    </p>
                  ) : null}
                  {h.internal_notes ? (
                    <p className="mt-1 rounded border border-amber-500/20 bg-amber-500/5 px-2.5 py-1.5 text-xs text-muted-foreground">
                      Internal Note: {h.internal_notes}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {/* Sticky Bottom Action Bar for Pending Approval */}
      {project.status === 'pending_approval' ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-6 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-3">
            <Button variant="destructive" onClick={() => setRejectOpen(true)}>
              <XCircle className="mr-1.5 h-4 w-4" />
              Reject
            </Button>
            <Button onClick={() => setApproveOpen(true)}>
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              Approve &amp; Publish
            </Button>
          </div>
        </div>
      ) : null}

      <ApproveProjectModal
        project={project}
        open={approveOpen}
        onOpenChange={setApproveOpen}
        onConfirm={(builderCommissionPercent) => {
          void approveProjectAsync(project.id, notes, builderCommissionPercent).then((res) => {
            if (res.ok) {
              showFeedback('ok', 'Project approved and published. Builder and city partners notified.');
            } else {
              showFeedback('error', res.error ?? 'Approval failed.');
            }
          });
        }}
      />

      <ReasonActionModal
        project={project}
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject Project"
        confirmLabel="Reject"
        warningText="Builder will see this reason (not your name) and must fix and resubmit."
        placeholder="e.g., Missing RERA certificate, 2 floor plans, and price list."
        destructive
        onConfirm={async (reason) => {
          const res = await rejectProjectAsync(project.id, reason);
          if (res.ok) {
            router.push(queuePath);
          }
          return res;
        }}
      />

      <ReasonActionModal
        project={project}
        open={unpublishOpen}
        onOpenChange={setUnpublishOpen}
        title="Unpublish Project"
        confirmLabel="Unpublish"
        warningText="This will hide the project from the customer portal, block partner lead submissions, and move it back to draft."
        placeholder="e.g., RERA compliance issue — needs correction."
        onConfirm={async (reason) => {
          const res = await unpublishProjectAsync(project.id, reason);
          if (res.ok) showFeedback('ok', 'Project unpublished. Builder notified.');
          return res;
        }}
      />

      <ReasonActionModal
        project={project}
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title="Archive Project (Permanent)"
        confirmLabel="Archive Project"
        warningText="Archive is permanent and cannot be undone. Archived projects cannot be republished."
        placeholder="e.g., Project discontinued permanently."
        destructive
        onConfirm={async (reason) => {
          const res = await archiveProjectAsync(project.id, reason);
          if (!res.ok && res.archiveBlocked) {
            setArchiveOpen(false);
            setArchiveBlocked(res.archiveBlocked);
            return { ok: true };
          }
          if (res.ok) showFeedback('ok', 'Project archived permanently.');
          return res;
        }}
      />

      <ArchiveBlockedModal
        open={Boolean(archiveBlocked)}
        onOpenChange={(open) => {
          if (!open) setArchiveBlocked(null);
        }}
        projectName={project.name}
        details={archiveBlocked}
      />
    </PageContainer>
  );
}
