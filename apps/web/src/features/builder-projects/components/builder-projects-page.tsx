'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Building2,
  FolderKanban,
  Image as ImageIcon,
  Layers,
  MapPin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import {
  sanitizeProjectAttributes,
  validateReraNumber,
  type FieldConfigMap,
} from '@real-estate/validation';
import {
  getCityDefaultCoordinates,
  MapLocationPicker,
  type MapLocationValue,
} from '@/components/common/map-location-picker';
import { ProjectCategoryPicker } from '@/components/common/project-category-picker';
import { KeyHighlightsEditor } from '@/components/common/key-highlights-editor';
import { AmenitiesPicker } from '@/components/common/amenities-picker';
import { serializeAmenitiesList } from '@/components/common/amenities-catalog';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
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
import { resolveMediaUrl } from '@/lib/api-client';
import { formatProjectName } from '@/lib/utils';
import {
  extractFieldErrors,
  FIELD_ERROR_CLASS,
  FIELD_INVALID_BORDER_CLASS,
  scrollToFirstFieldError,
} from '@/lib/form-errors';
import { cn } from '@/lib/utils';
import {
  builderProjectsApi,
  type BuilderProjectFiltersResponse,
  type BuilderProjectListItem,
  type BuilderProjectStatsResponse,
  type BuilderProjectStatus,
} from '../api/builder-projects-api';

const STATUS_BADGE: Record<BuilderProjectStatus, string> = {
  draft: 'bg-muted text-muted-foreground border-border',
  pending_approval: 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-400',
  published: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-400',
  rejected: 'bg-destructive/15 text-destructive border-destructive/30',
  archived: 'bg-slate-500/15 text-slate-600 border-slate-500/30 dark:text-slate-400',
};

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'pending_approval', label: 'Pending Approval' },
  { value: 'published', label: 'Published' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'archived', label: 'Archived' },
];

const TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Types' },
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'industrial', label: 'Industrial' },
];

export function BuilderProjectsPage(): React.JSX.Element {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [status, setStatus] = React.useState(searchParams.get('status') || 'all');
  const [projectType, setProjectType] = React.useState(searchParams.get('project_type') || 'all');
  const [cityId, setCityId] = React.useState(searchParams.get('city_id') || 'all');
  const [search, setSearch] = React.useState(searchParams.get('search') || '');
  const [page, setPage] = React.useState(1);

  const [projects, setProjects] = React.useState<BuilderProjectListItem[]>([]);
  const [totalPages, setTotalPages] = React.useState(1);
  const [total, setTotal] = React.useState(0);
  const [stats, setStats] = React.useState<BuilderProjectStatsResponse | null>(null);
  const [filtersData, setFiltersData] = React.useState<BuilderProjectFiltersResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const createFormRef = React.useRef<HTMLFormElement | null>(null);
  const [name, setName] = React.useState('');
  const [formCityId, setFormCityId] = React.useState('');
  const [subCategoryIds, setSubCategoryIds] = React.useState<number[]>([]);
  const [subCategoryCodes, setSubCategoryCodes] = React.useState<string[]>([]);
  const [fieldConfigMap, setFieldConfigMap] = React.useState<FieldConfigMap>({});
  const [attributes, setAttributes] = React.useState<Record<string, unknown>>({});
  const [description, setDescription] = React.useState('');
  const [reraNumber, setReraNumber] = React.useState('');
  const [possessionDate, setPossessionDate] = React.useState('');
  const [launchDate, setLaunchDate] = React.useState('');
  const [totalTowers, setTotalTowers] = React.useState('');
  const [billingModel, setBillingModel] = React.useState<'commission' | 'lead_sale'>('commission');
  const [expectedLeadPrice, setExpectedLeadPrice] = React.useState('');
  const [keyHighlights, setKeyHighlights] = React.useState<string[]>([]);
  const [selectedAmenities, setSelectedAmenities] = React.useState<string[]>([]);
  const [mapLoc, setMapLoc] = React.useState<MapLocationValue>({
    location: '',
    latitude: 26.9124,
    longitude: 75.7873,
    place_id: null,
  });

  const clearFieldError = React.useCallback((field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = React.useState<BuilderProjectListItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [listRes, statsRes, filtersRes] = await Promise.all([
        builderProjectsApi.list({
          status,
          project_type: projectType,
          city_id: cityId,
          search,
          page,
          limit: 20,
        }),
        builderProjectsApi.getStats(),
        builderProjectsApi.getFilters(),
      ]);
      setProjects(listRes.projects);
      setTotalPages(listRes.pagination.total_pages);
      setTotal(listRes.pagination.total);
      setStats(statsRes);
      setFiltersData(filtersRes);
      if (!formCityId && filtersRes.cities.length > 0) {
        const firstCity = filtersRes.cities[0]!;
        setFormCityId(String(firstCity.id));
        const coords = getCityDefaultCoordinates(firstCity.name);
        setMapLoc((prev) => ({ ...prev, latitude: coords.lat, longitude: coords.lng }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load builder projects.');
    } finally {
      setLoading(false);
    }
  }, [cityId, formCityId, page, projectType, search, status]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const cityOptions = React.useMemo<DropdownOption<string>[]>(() => {
    return [
      { value: 'all', label: 'All Cities' },
      ...(filtersData?.cities.map((c) => ({ value: String(c.id), label: `${c.name} (${c.state_code})` })) ?? []),
    ];
  }, [filtersData]);

  const mappedCityOptions = React.useMemo<DropdownOption<string>[]>(() => {
    return (
      filtersData?.cities.map((c) => ({
        value: String(c.id),
        label: `${c.name} (${c.state_code})`,
      })) ?? []
    );
  }, [filtersData]);

  const selectedCityName = React.useMemo(() => {
    return filtersData?.cities.find((c) => String(c.id) === formCityId)?.name;
  }, [filtersData, formCityId]);

  const handleCitySelect = (val: string) => {
    setFormCityId(val);
    clearFieldError('city_id');
    const city = filtersData?.cities.find((c) => String(c.id) === val);
    if (city) {
      const coords = getCityDefaultCoordinates(city.name);
      setMapLoc((prev) => ({ ...prev, latitude: coords.lat, longitude: coords.lng }));
    }
  };

  const FIELD_ORDER = [
    'name',
    'city_id',
    'sub_category_ids',
    'possession_date',
    'launch_date',
    'total_towers',
    'location',
    'latitude',
    'longitude',
    'description',
    'rera_number',
  ];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) {
      nextErrors.name = 'Project name must be at least 2 characters.';
    }
    if (!formCityId) {
      nextErrors.city_id = 'Please select a mapped city.';
    }
    if (subCategoryIds.length === 0) {
      nextErrors.sub_category_ids = 'Please select at least one project sub-category.';
    }
    if (!possessionDate.trim()) {
      nextErrors.possession_date = 'Possession date is required.';
    }
    if (totalTowers.trim()) {
      const towersNum = Number(totalTowers);
      if (!Number.isInteger(towersNum) || towersNum < 1) {
        nextErrors.total_towers = 'Total towers must be a positive whole number.';
      }
    }
    if (reraNumber.trim()) {
      const reraCheck = validateReraNumber(reraNumber);
      if (!reraCheck.valid) {
        nextErrors.rera_number = reraCheck.error ?? 'Invalid RERA format.';
      }
    }
    if (mapLoc.location.trim().length < 5) {
      nextErrors.location = 'Please enter or select a project location (min 5 characters).';
    }
    if (description.trim().length < 10) {
      nextErrors.description = 'Description must be at least 10 characters.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      scrollToFirstFieldError(createFormRef.current, nextErrors, FIELD_ORDER);
      return;
    }

    setFieldErrors({});

    const cleanedAttrs = sanitizeProjectAttributes(attributes, subCategoryCodes, fieldConfigMap);
    const floorsVal =
      typeof cleanedAttrs.total_floors === 'number'
        ? cleanedAttrs.total_floors
        : null;
    const parkingVal =
      cleanedAttrs.parking !== undefined && cleanedAttrs.parking !== null
        ? String(cleanedAttrs.parking)
        : null;
    const amenitiesVal = Array.isArray(cleanedAttrs.amenities)
      ? cleanedAttrs.amenities.join(', ')
      : typeof cleanedAttrs.amenities === 'string'
        ? cleanedAttrs.amenities
        : null;

    setCreating(true);
    try {
      const created = await builderProjectsApi.create({
        name: name.trim(),
        city_id: Number(formCityId),
        sub_category_ids: subCategoryIds,
        attributes: cleanedAttrs,
        location: mapLoc.location.trim(),
        latitude: mapLoc.latitude,
        longitude: mapLoc.longitude,
        place_id: mapLoc.place_id ?? null,
        description: description.trim(),
        rera_number: reraNumber.trim() || null,
        possession_date: possessionDate.trim(),
        launch_date: launchDate.trim() || null,
        total_towers: totalTowers.trim() ? Number(totalTowers) : null,
        billing_model: billingModel,
        expected_lead_price:
          billingModel === 'lead_sale' && expectedLeadPrice.trim()
            ? Number(expectedLeadPrice)
            : null,
        total_floors: floorsVal,
        amenities: serializeAmenitiesList(selectedAmenities) ?? amenitiesVal,
        parking: parkingVal,
        key_highlights: keyHighlights,
      });
      setCreateOpen(false);
      router.push(`/builder/projects/${created.id}`);
    } catch (err) {
      const parsed = extractFieldErrors(err);
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setFieldErrors(parsed.fieldErrors);
        scrollToFirstFieldError(createFormRef.current, parsed.fieldErrors, FIELD_ORDER);
      }
      setFormError(parsed.generalError);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await builderProjectsApi.remove(deleteTarget.id);
      const msg = `Deleted project ${deleteTarget.project_code}`;
      setToastMsg(msg);
      showFeedbackFromNotice(msg, 'success');
      setDeleteTarget(null);
      setTimeout(() => setToastMsg(null), 4000);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="My Projects"
          description="Create draft projects, pin exact coordinates on the map, upload media galleries, add initial units, and submit for approval."
        />
        <Button onClick={() => setCreateOpen(true)} disabled={!filtersData || filtersData.cities.length === 0}>
          <Plus className="mr-1.5 h-4 w-4" />
          Create Project
        </Button>
      </div>

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="flex items-center justify-between border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <span>{errorMsg}</span>
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            Retry
          </Button>
        </Card>
      ) : null}

      {filtersData && filtersData.cities.length === 0 ? (
        <Card className="border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
          No active cities are mapped to your builder account yet. Contact Super Admin to map cities before creating projects.
        </Card>
      ) : null}

      {/* Stats Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            { key: 'all', label: 'All Projects', val: stats?.all ?? 0 },
            { key: 'draft', label: 'Draft', val: stats?.draft ?? 0 },
            { key: 'pending_approval', label: 'Pending Approval', val: stats?.pending_approval ?? 0 },
            { key: 'published', label: 'Published', val: stats?.published ?? 0 },
            { key: 'rejected', label: 'Rejected', val: stats?.rejected ?? 0 },
            { key: 'archived', label: 'Archived', val: stats?.archived ?? 0 },
          ] as const
        ).map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => {
              setStatus(s.key);
              setPage(1);
            }}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors hover:border-primary/40',
              status === s.key ? 'border-primary bg-primary/5' : 'border-border bg-card',
            )}
          >
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{s.val}</p>
          </button>
        ))}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, code, location..."
              className="pl-9"
            />
          </div>
          <StaticDropdown<string>
            options={STATUS_OPTIONS}
            value={status}
            onChange={(val) => {
              setStatus(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <StaticDropdown<string>
            options={TYPE_OPTIONS}
            value={projectType}
            onChange={(val) => {
              setProjectType(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <StaticDropdown<string>
            options={cityOptions}
            value={cityId}
            onChange={(val) => {
              setCityId(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
        </div>
      </Card>

      {/* Project List */}
      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading projects...</Card>
      ) : projects.length === 0 ? (
        <Card className="space-y-3 p-10 text-center">
          <FolderKanban className="mx-auto h-10 w-10 text-muted-foreground/60" />
          <p className="text-sm font-medium text-foreground">No projects found</p>
          <p className="text-xs text-muted-foreground">
            Create your first draft project with map coordinates, images, and initial units.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {projects.map((p) => {
            const canDelete = p.status === 'draft' || p.status === 'rejected';
            return (
              <Card key={p.id} className="flex flex-col justify-between gap-4 p-4">
                <div className="flex gap-4">
                  <div className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                    {p.cover_image_url ? (
                      <img
                        src={resolveMediaUrl(p.cover_image_url)}
                        alt={formatProjectName(p.name)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Building2 className="h-6 w-6 text-muted-foreground" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {p.project_code}
                      </span>
                      <span
                        className={cn(
                          'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize',
                          STATUS_BADGE[p.status],
                        )}
                      >
                        {p.status.replace('_', ' ')}
                      </span>
                    </div>
                    <Link
                      href={`/builder/projects/${p.id}`}
                      className="block truncate text-base font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {formatProjectName(p.name)}
                    </Link>
                    <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {p.city.name} · {p.location}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
                      <span className="capitalize">{p.project_type}</span>
                      <span className="inline-flex items-center gap-1">
                        <Layers className="h-3.5 w-3.5" /> {p.units_count} units
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ImageIcon className="h-3.5 w-3.5" /> {p.media_count} media
                      </span>
                    </div>
                  </div>
                </div>

                {p.status === 'rejected' && p.rejection_reason ? (
                  <div className="rounded border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                    <strong>Rejected:</strong> {p.rejection_reason}
                  </div>
                ) : null}

                <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                  {canDelete ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(p)}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Delete
                    </Button>
                  ) : null}
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/builder/projects/${p.id}`}>Manage Project</Link>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages} ({total} projects)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}

      {/* Create Project Modal */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setFieldErrors({});
            setFormError(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Project (Draft)</DialogTitle>
            <DialogDescription>
              Pin the exact project location on the map, fill basic details, and save as draft to add images &amp; units.
            </DialogDescription>
          </DialogHeader>

          <form
            ref={createFormRef}
            noValidate
            onSubmit={(e) => void handleCreate(e)}
            className="space-y-4"
          >
            {formError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2" data-field="name">
                <Label htmlFor="create-name">Project Name *</Label>
                <Input
                  id="create-name"
                  value={name}
                  aria-invalid={Boolean(fieldErrors.name)}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                  }}
                  placeholder="Green Valley Residency"
                  className={cn(fieldErrors.name && FIELD_INVALID_BORDER_CLASS)}
                />
                {fieldErrors.name ? (
                  <p className={FIELD_ERROR_CLASS}>{fieldErrors.name}</p>
                ) : null}
              </div>

              <div className="space-y-1.5" data-field="city_id">
                <Label htmlFor="create-city">City *</Label>
                <StaticDropdown<string>
                  id="create-city"
                  options={mappedCityOptions}
                  value={formCityId}
                  invalid={Boolean(fieldErrors.city_id)}
                  onChange={(val) => handleCitySelect(typeof val === 'string' ? val : '')}
                  placeholder="Select mapped city"
                />
                {fieldErrors.city_id ? (
                  <p className={FIELD_ERROR_CLASS}>{fieldErrors.city_id}</p>
                ) : null}
              </div>
            </div>

            <ProjectCategoryPicker
              selectedSubCategoryIds={subCategoryIds}
              onSubCategoryChange={(ids, codes, cfg) => {
                setSubCategoryIds(ids);
                setSubCategoryCodes(codes);
                setFieldConfigMap(cfg);
                clearFieldError('sub_category_ids');
              }}
              attributes={attributes}
              onAttributesChange={setAttributes}
              error={fieldErrors.sub_category_ids}
              attributeErrors={fieldErrors}
              onAttributeErrorClear={(key) => {
                clearFieldError(key);
                clearFieldError(`attributes.${key}`);
              }}
            />

            <MapLocationPicker
              value={mapLoc}
              onChange={(next) => {
                setMapLoc(next);
                if (next.location !== mapLoc.location) clearFieldError('location');
                if (next.latitude !== mapLoc.latitude) clearFieldError('latitude');
                if (next.longitude !== mapLoc.longitude) clearFieldError('longitude');
              }}
              cityName={selectedCityName}
              locationError={fieldErrors.location}
              latitudeError={fieldErrors.latitude}
              longitudeError={fieldErrors.longitude}
            />

            <div className="space-y-1.5" data-field="description">
              <Label htmlFor="create-desc">Description *</Label>
              <textarea
                id="create-desc"
                rows={3}
                value={description}
                aria-invalid={Boolean(fieldErrors.description)}
                onChange={(e) => {
                  setDescription(e.target.value);
                  clearFieldError('description');
                }}
                placeholder="Describe the project, key highlights, nearby landmarks..."
                className={cn(
                  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  fieldErrors.description && FIELD_INVALID_BORDER_CLASS,
                )}
              />
              {fieldErrors.description ? (
                <p className={FIELD_ERROR_CLASS}>{fieldErrors.description}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5" data-field="possession_date">
                <Label htmlFor="create-possession-date">Possession Date *</Label>
                <Input
                  id="create-possession-date"
                  type="date"
                  value={possessionDate}
                  aria-invalid={Boolean(fieldErrors.possession_date)}
                  onChange={(e) => {
                    setPossessionDate(e.target.value);
                    clearFieldError('possession_date');
                  }}
                  className={cn(fieldErrors.possession_date && FIELD_INVALID_BORDER_CLASS)}
                />
                {fieldErrors.possession_date ? (
                  <p className={FIELD_ERROR_CLASS}>{fieldErrors.possession_date}</p>
                ) : null}
              </div>

              <div className="space-y-1.5" data-field="launch_date">
                <Label htmlFor="create-launch-date">Launch Date</Label>
                <Input
                  id="create-launch-date"
                  type="date"
                  value={launchDate}
                  aria-invalid={Boolean(fieldErrors.launch_date)}
                  onChange={(e) => {
                    setLaunchDate(e.target.value);
                    clearFieldError('launch_date');
                  }}
                  className={cn(fieldErrors.launch_date && FIELD_INVALID_BORDER_CLASS)}
                />
                {fieldErrors.launch_date ? (
                  <p className={FIELD_ERROR_CLASS}>{fieldErrors.launch_date}</p>
                ) : null}
              </div>

              <div className="space-y-1.5" data-field="total_towers">
                <Label htmlFor="create-total-towers">Total Towers</Label>
                <Input
                  id="create-total-towers"
                  type="number"
                  min="1"
                  step="1"
                  value={totalTowers}
                  aria-invalid={Boolean(fieldErrors.total_towers)}
                  onChange={(e) => {
                    setTotalTowers(e.target.value);
                    clearFieldError('total_towers');
                  }}
                  placeholder="e.g. 4"
                  className={cn(fieldErrors.total_towers && FIELD_INVALID_BORDER_CLASS)}
                />
                {fieldErrors.total_towers ? (
                  <p className={FIELD_ERROR_CLASS}>{fieldErrors.total_towers}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-border bg-surface-low/60 p-4">
              <div className="space-y-1">
                <Label className="text-sm font-semibold">Preferred Billing Model *</Label>
                <p className="text-xs text-muted-foreground">
                  Choose how you want to pay EDNO Realty. Final pricing is confirmed by Super Admin
                  during approval.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setBillingModel('commission')}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors',
                    billingModel === 'commission'
                      ? 'border-gold bg-gold-tint/60 text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="text-xs font-bold text-foreground">Commission-Based</span>
                  <span className="text-[11px] leading-snug">
                    Pay per confirmed booking. Partners &amp; brokers can promote this project.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setBillingModel('lead_sale')}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors',
                    billingModel === 'lead_sale'
                      ? 'border-gold bg-gold-tint/60 text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="text-xs font-bold text-foreground">Lead Sale</span>
                  <span className="text-[11px] leading-snug">
                    Pay per qualified lead delivered directly to you. Hidden from Partners.
                  </span>
                </button>
              </div>
              {billingModel === 'lead_sale' ? (
                <div className="space-y-1.5 pt-1" data-field="expected_lead_price">
                  <Label htmlFor="create-expected-lead-price" className="text-xs">
                    Expected / Suggested Lead Price (₹) — Optional
                  </Label>
                  <Input
                    id="create-expected-lead-price"
                    type="number"
                    min="1"
                    step="1"
                    value={expectedLeadPrice}
                    onChange={(e) => setExpectedLeadPrice(e.target.value)}
                    placeholder="e.g. 2500 (Final rate set by Super Admin)"
                    className="h-9 bg-card text-xs"
                  />
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5" data-field="rera_number">
              <Label htmlFor="create-rera">RERA Number</Label>
              <Input
                id="create-rera"
                value={reraNumber}
                onChange={(e) => {
                  setReraNumber(e.target.value.toUpperCase());
                  clearFieldError('rera_number');
                }}
                onBlur={() => {
                  if (reraNumber.trim()) {
                    const check = validateReraNumber(reraNumber);
                    if (!check.valid) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        rera_number: check.error ?? 'Invalid RERA format',
                      }));
                    } else {
                      clearFieldError('rera_number');
                    }
                  } else {
                    clearFieldError('rera_number');
                  }
                }}
                aria-invalid={Boolean(fieldErrors.rera_number)}
                placeholder="RAJ/P/2023/12345"
                className={cn(
                  'font-mono uppercase',
                  fieldErrors.rera_number && FIELD_INVALID_BORDER_CLASS,
                )}
              />
              {fieldErrors.rera_number ? (
                <p className={FIELD_ERROR_CLASS}>{fieldErrors.rera_number}</p>
              ) : null}
            </div>

            <AmenitiesPicker
              value={selectedAmenities}
              onChange={setSelectedAmenities}
            />

            <KeyHighlightsEditor
              value={keyHighlights}
              onChange={(next) => {
                setKeyHighlights(next);
                clearFieldError('key_highlights');
              }}
              error={fieldErrors.key_highlights}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? 'Saving...' : 'Save as Draft'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Project?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{deleteTarget?.name}</strong> (
              {deleteTarget?.project_code})? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void handleDelete()}>
              {deleting ? 'Deleting...' : 'Delete Project'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
