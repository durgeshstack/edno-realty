'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Edit,
  FileText,
  FolderKanban,
  History,
  LogOut,
  MapPin,
  Monitor,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import {
  formatBuilderType,
  formatISTDateTime,
  formatRelativeLogin,
} from '../data/mock-builders-data';
import { useBuildersStore } from '../stores/builders-store';
import { AddBuilderCitiesModal, EditBuilderModal } from './builder-modals';

interface BuilderDetailPageProps {
  builderId: number;
}

export function BuilderDetailPage({ builderId }: BuilderDetailPageProps) {
  const builders = useBuildersStore((s) => s.builders);
  const auditLogs = useBuildersStore((s) => s.auditLogs);
  const loadBuilders = useBuildersStore((s) => s.loadBuilders);
  const updateBuilderAsync = useBuildersStore((s) => s.updateBuilderAsync);
  const addCitiesAsync = useBuildersStore((s) => s.addCitiesAsync);
  const removeCityAsync = useBuildersStore((s) => s.removeCityAsync);
  const uploadAgreementAsync = useBuildersStore((s) => s.uploadAgreementAsync);
  const removeAgreementAsync = useBuildersStore((s) => s.removeAgreementAsync);
  const forceLogoutAsync = useBuildersStore((s) => s.forceLogoutAsync);
  const loadCities = useCitiesStore((s) => s.loadCities);

  React.useEffect(() => {
    void loadCities(true);
    void loadBuilders(true);
  }, [loadCities, loadBuilders]);

  const [editOpen, setEditOpen] = React.useState(false);
  const [citiesOpen, setCitiesOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const showNotice = React.useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, message });
    setTimeout(() => setNotice(null), 3400);
  }, []);

  const builder = builders.find((b) => b.id === builderId);
  const builderLogs = React.useMemo(
    () => auditLogs.filter((l) => l.builder_id === builderId).slice(0, 15),
    [auditLogs, builderId],
  );

  if (!builder) {
    return (
      <PageContainer className="max-w-4xl space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link href="/super-admin/builders">
            <ArrowLeft className="h-4 w-4" />
            Back to Builders
          </Link>
        </Button>
        <Card className="p-10 text-center">
          <p className="text-base font-semibold">Builder not found</p>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="max-w-6xl space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
          <Link href="/super-admin/builders">
            <ArrowLeft className="h-4 w-4" />
            Back to Builders
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${builder.name} · ${builder.builder_code}`}
        description={`${formatBuilderType(builder.type)} Builder · ${builder.login_email}`}
        className="border-b-0 pb-0"
        actions={
          builder.status !== 'deleted' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setEditOpen(true)}
            >
              <Edit className="h-3.5 w-3.5" />
              Edit
            </Button>
          ) : null
        }
      />

      {notice ? (
        <div
          role="status"
          className={cn(
            'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium',
            notice.type === 'success'
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-destructive/30 bg-destructive/10 text-destructive',
          )}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.message}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Basic Info */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Basic Info</CardTitle>
              <CardDescription>Registration, contacts & portal access</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-border pt-2 text-sm">
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Builder Code</span>
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{builder.builder_code}</code>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Type</span>
              <span className="font-medium">{formatBuilderType(builder.type)}</span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">GSTIN</span>
              <code className="text-xs font-medium">{builder.gstin}</code>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">PAN</span>
              <code className="text-xs font-medium">{builder.pan}</code>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">RERA Number</span>
              <span className="text-xs">{builder.rera_number || '—'}</span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Authorized Contact</span>
              <span>
                {builder.authorized_contact} · {builder.contact_mobile}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Contact Email</span>
              <span className="text-xs">{builder.contact_email}</span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Login Email</span>
              <span className="text-xs font-medium">{builder.login_email}</span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">2FA</span>
              <span className="inline-flex items-center gap-1 font-medium">
                {builder.twofa_enabled ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-success" />
                    Enabled (mandatory)
                  </>
                ) : (
                  'Pending setup'
                )}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Last Login</span>
              <span className="text-xs tabular-nums">
                {formatRelativeLogin(builder.last_login_at)}
                {builder.last_login_ip ? ` · ${builder.last_login_ip}` : ''}
              </span>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {/* Agreement Document */}
          <Card>
            <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <CardTitle>Agreement Document</CardTitle>
                <CardDescription>Optional PDF agreement (max 10 MB)</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void uploadAgreementAsync(builder.id, file.name).then((res) => {
                    if (res.ok) showNotice(`Agreement uploaded: ${file.name}`);
                    else showNotice(res.error ?? 'Upload failed', 'error');
                  });
                }}
              />
              {builder.agreement_document_name ? (
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {builder.agreement_document_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Signed:{' '}
                      {builder.agreement_signed_at
                        ? formatISTDateTime(builder.agreement_signed_at)
                        : '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Replace
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => {
                        void removeAgreementAsync(builder.id).then((res) => {
                          if (res.ok) showNotice('Agreement removed');
                          else showNotice(res.error ?? 'Remove failed', 'error');
                        });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-5 text-center">
                  <p className="text-xs text-muted-foreground">No agreement uploaded yet</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Agreement (PDF)
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Cities Mapping */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
                  <MapPin className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Cities ({builder.cities.length})</CardTitle>
                  <CardDescription>Multi-city mappings</CardDescription>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1"
                onClick={() => setCitiesOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Cities
              </Button>
            </CardHeader>
            <CardContent className="space-y-2 pt-4">
              {builder.cities.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  No cities mapped yet.
                </p>
              ) : (
                builder.cities.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="font-medium text-foreground">
                        {c.name} ({c.state_code})
                      </span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {c.published_projects} published project(s)
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                      onClick={() => {
                        void removeCityAsync(builder.id, c.id).then((res) => {
                          if (!res.ok) {
                            showNotice(res.error ?? 'Cannot remove city', 'error');
                            return;
                          }
                          showNotice(`Removed ${c.name}`);
                        });
                      }}
                    >
                      <X className="mr-1 h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Active Sessions */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
                  <Monitor className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Active Sessions ({builder.active_sessions.length})</CardTitle>
                  <CardDescription>Builder Portal sessions</CardDescription>
                </div>
              </div>
              {builder.active_sessions.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="gap-1.5"
                  onClick={() => {
                    void forceLogoutAsync(builder.id).then((res) => {
                      if (res.ok) showNotice(`Revoked ${res.sessionsRevoked ?? 0} session(s)`);
                      else showNotice(res.error ?? 'Failed to revoke sessions', 'error');
                    });
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Force Logout
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="pt-3 text-sm">
              {builder.active_sessions.length === 0 ? (
                <p className="py-2 text-center text-xs text-muted-foreground">No active sessions</p>
              ) : (
                builder.active_sessions.map((s) => (
                  <div key={s.id} className="flex justify-between py-2">
                    <span>
                      {s.device} · <span className="text-xs text-muted-foreground">{s.ip_address}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatRelativeLogin(s.last_active_at)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Projects */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
            <FolderKanban className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Projects ({builder.projects.length})</CardTitle>
            <CardDescription>Projects created via Builder Portal</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-border pt-2 text-sm">
          {builder.projects.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">
              No projects yet — builder will create from Builder Portal
            </p>
          ) : (
            builder.projects.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium text-foreground">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.city_name}</p>
                </div>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize',
                    p.status === 'published'
                      ? 'bg-success/10 text-success'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {p.status}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Audit Log */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
            <History className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Recent Audit Log</CardTitle>
            <CardDescription>All onboarding, city, agreement, and status changes</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-border pt-2 text-sm">
          {builderLogs.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">No audit history</p>
          ) : (
            builderLogs.map((log) => (
              <div key={log.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-medium text-foreground">{log.summary}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {formatISTDateTime(log.timestamp)} · {log.actor}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <EditBuilderModal
        builder={editOpen ? builder : null}
        onOpenChange={setEditOpen}
        onSubmit={async (id, input) => {
          const res = await updateBuilderAsync(id, input);
          if (res.ok) showNotice('Builder updated');
          return res;
        }}
      />

      <AddBuilderCitiesModal
        builder={citiesOpen ? builder : null}
        onOpenChange={setCitiesOpen}
        onAddCities={(id, cityIds) => {
          void addCitiesAsync(id, cityIds).then((res) => {
            if (res.ok) showNotice('Cities added');
            else showNotice(res.error ?? 'Failed to add cities', 'error');
          });
        }}
      />
    </PageContainer>
  );
}
