'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Edit,
  History,
  MapPin,
  Power,
  RotateCcw,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatISTDateTime } from '../data/mock-cities-data';
import { useCitiesStore } from '../stores/cities-store';
import {
  AssignAdminModal,
  DeleteCityModal,
  EditCityModal,
  StatusBlockedModal,
} from './city-modals';

interface CityDetailPageProps {
  cityId: number;
}

export function CityDetailPage({ cityId }: CityDetailPageProps) {
  const cities = useCitiesStore((s) => s.cities);
  const admins = useCitiesStore((s) => s.admins);
  const auditLogs = useCitiesStore((s) => s.auditLogs);
  const loadCityDetail = useCitiesStore((s) => s.loadCityDetail);
  const updateCityAsync = useCitiesStore((s) => s.updateCityAsync);
  const changeCityStatusAsync = useCitiesStore((s) => s.changeCityStatusAsync);
  const softDeleteCityAsync = useCitiesStore((s) => s.softDeleteCityAsync);
  const restoreCityAsync = useCitiesStore((s) => s.restoreCityAsync);
  const assignCityAdminAsync = useCitiesStore((s) => s.assignCityAdminAsync);
  const unassignCityAdminAsync = useCitiesStore((s) => s.unassignCityAdminAsync);

  React.useEffect(() => {
    void loadCityDetail(cityId);
  }, [cityId, loadCityDetail]);

  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [statusBlockedOpen, setStatusBlockedOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const showNotice = React.useCallback((msg: string) => {
    setNotice(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  }, []);

  const city = cities.find((c) => c.id === cityId);
  const currentAdmin =
    city?.city_admin_id ? (admins.find((a) => a.id === city.city_admin_id) ?? null) : null;
  const unassignedAdmins = React.useMemo(() => admins.filter((a) => a.city_id === null), [admins]);
  const cityLogs = React.useMemo(
    () => auditLogs.filter((l) => l.city_id === cityId).slice(0, 10),
    [auditLogs, cityId],
  );

  if (!city) {
    return (
      <PageContainer className="max-w-4xl space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link href="/super-admin/cities">
            <ArrowLeft className="h-4 w-4" />
            Back to Cities
          </Link>
        </Button>
        <Card className="p-10 text-center">
          <p className="text-base font-semibold text-foreground">City not found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            This city may have been removed or the ID is invalid.
          </p>
        </Card>
      </PageContainer>
    );
  }

  const statItems = [
    { label: 'Active Partners', value: city.stats.active_partners },
    { label: 'Active Builders', value: city.stats.active_builders },
    { label: 'Active Projects', value: city.stats.active_projects },
    { label: 'Total Leads', value: city.stats.total_leads },
    { label: 'Total Bookings', value: city.stats.total_bookings },
    { label: 'Leads This Month', value: city.stats.leads_this_month },
    { label: 'Bookings This Month', value: city.stats.bookings_this_month },
  ];

  return (
    <PageContainer className="max-w-6xl space-y-5">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
          <Link href="/super-admin/cities">
            <ArrowLeft className="h-4 w-4" />
            Back to Cities
          </Link>
        </Button>
      </div>

      <PageHeader
        title={city.name}
        description={`${city.state.name} (${city.state.code}) · Slug: /${city.slug}`}
        className="border-b-0 pb-0"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {city.is_deleted ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  void restoreCityAsync(city.id).then((res) => {
                    if (res.ok) showNotice('City restored');
                  });
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore City
              </Button>
            ) : (
              <>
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => {
                    const nextStatus = city.status === 'active' ? 'inactive' : 'active';
                    void changeCityStatusAsync(city.id, nextStatus).then((res) => {
                      if (!res.ok && res.blocked) {
                        setStatusBlockedOpen(true);
                        return;
                      }
                      if (res.ok) showNotice(`Status updated to ${nextStatus}`);
                    });
                  }}
                >
                  <Power className="h-3.5 w-3.5" />
                  {city.status === 'active' ? 'Deactivate' : 'Activate'}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </>
            )}
          </div>
        }
      />

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-xs font-medium text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Basic Info */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
              <MapPin className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Basic Info</CardTitle>
              <CardDescription>Location and lifecycle details</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-border pt-2 text-sm">
            <div className="flex justify-between py-3">
              <span className="text-muted-foreground">State</span>
              <span className="font-medium text-foreground">
                {city.state.name} ({city.state.code})
              </span>
            </div>
            <div className="flex justify-between py-3">
              <span className="text-muted-foreground">Slug</span>
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{city.slug}</code>
            </div>
            <div className="flex justify-between py-3">
              <span className="text-muted-foreground">Status</span>
              <span
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
                  city.is_deleted
                    ? 'bg-destructive/10 text-destructive'
                    : city.status === 'active'
                      ? 'bg-success/10 text-success'
                      : 'bg-muted text-muted-foreground',
                )}
              >
                {city.is_deleted ? 'Deleted' : city.status === 'active' ? 'Active' : 'Inactive'}
              </span>
            </div>
            <div className="flex justify-between py-3">
              <span className="text-muted-foreground">Created</span>
              <span className="tabular-nums text-foreground">
                {formatISTDateTime(city.created_at)} · by {city.created_by}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* City Admin */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
              <UserCheck className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>City Admin</CardTitle>
              <CardDescription>1 active city admin per city</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col justify-between gap-4 pt-5">
            {currentAdmin ? (
              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <p className="text-base font-semibold text-foreground">{currentAdmin.name}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {currentAdmin.email} · {currentAdmin.mobile}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                No city admin assigned yet.
              </div>
            )}

            {!city.is_deleted ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setAssignOpen(true)}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {currentAdmin ? 'Reassign Admin' : 'Assign Admin'}
                </Button>
                {currentAdmin ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => {
                      void unassignCityAdminAsync(city.id).then((res) => {
                        if (res.ok) showNotice('Admin unassigned');
                      });
                    }}
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                    Unassign
                  </Button>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* 7 Stats Cards */}
      <section aria-label="City statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {statItems.map((stat) => (
          <Card key={stat.label} className="p-4">
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums tracking-tight text-foreground">
              {new Intl.NumberFormat('en-IN').format(stat.value)}
            </p>
          </Card>
        ))}
      </section>

      {/* Recent Activity (Audit log — last 10) */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
            <History className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Last 10 audit log events for {city.name}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-border pt-2">
          {cityLogs.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No activity recorded yet.</p>
          ) : (
            cityLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-medium text-foreground">{log.summary}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {formatISTDateTime(log.timestamp)} · {log.actor}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <EditCityModal
        city={editOpen ? city : null}
        onOpenChange={setEditOpen}
        onSubmit={async (id, input) => {
          const res = await updateCityAsync(id, input);
          if (res.ok) showNotice('City updated');
          return res;
        }}
      />

      <DeleteCityModal
        city={deleteOpen ? city : null}
        onOpenChange={setDeleteOpen}
        onConfirmDelete={(id) => {
          void softDeleteCityAsync(id).then((res) => {
            if (res.ok) showNotice('City deleted');
          });
        }}
      />

      <StatusBlockedModal
        city={statusBlockedOpen ? city : null}
        onOpenChange={setStatusBlockedOpen}
      />

      <AssignAdminModal
        city={assignOpen ? city : null}
        currentAdmin={currentAdmin}
        unassignedAdmins={unassignedAdmins}
        onOpenChange={setAssignOpen}
        onAssign={async (id, adminId) => {
          const res = await assignCityAdminAsync(id, adminId);
          if (res.ok) showNotice('Admin reassigned');
          return res;
        }}
      />
    </PageContainer>
  );
}
