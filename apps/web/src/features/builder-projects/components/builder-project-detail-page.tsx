'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  History,
  Image as ImageIcon,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Send,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import {
  MapLocationPicker,
  type MapLocationValue,
} from '@/components/common/map-location-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { ProjectCategoryPicker } from '@/components/common/project-category-picker';
import { KeyHighlightsEditor } from '@/components/common/key-highlights-editor';
import { AmenitiesPicker } from '@/components/common/amenities-picker';
import { parseAmenitiesList, serializeAmenitiesList } from '@/components/common/amenities-catalog';
import { ImageCropModal } from '@/components/common/image-crop-modal';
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
} from '@/lib/form-errors';
import {
  formatDisplayDate,
  formatPossessionStatus,
} from '@/features/discovery/utils/format';
import { cn } from '@/lib/utils';
import { ProjectConfigurationsTab } from './project-configurations-tab';
import { useQuery } from '@tanstack/react-query';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import {
  builderProjectsApi,
  type BuilderProjectDetail,
  type BuilderProjectFiltersResponse,
  type BuilderProjectStatus,
  type BuilderProjectType,
  type BuilderProjectUnitItem,
  type InitialUnitStatus,
  type ProjectMediaType,
  type UnitPayload,
} from '../api/builder-projects-api';

const STATUS_BADGE: Record<BuilderProjectStatus, string> = {
  draft: 'bg-muted text-muted-foreground border-border',
  pending_approval: 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-400',
  published: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-400',
  rejected: 'bg-destructive/15 text-destructive border-destructive/30',
  archived: 'bg-slate-500/15 text-slate-600 border-slate-500/30 dark:text-slate-400',
};

const MEDIA_TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'image', label: 'Project Cover Photo / Images (JPG, PNG, WEBP · max 5 MB)' },
  { value: 'brochure', label: 'Brochure (PDF · max 10 MB)' },
  { value: 'stilt_plan', label: 'Stilt Plan (PDF, JPG, PNG, WEBP · max 10 MB)' },
  { value: 'club_house', label: 'Club House (JPG, PNG, WEBP, PDF · max 10 MB)' },
  { value: 'floor_plan', label: 'Floor Plan (PDF, JPG, PNG, WEBP · max 10 MB)' },
  { value: 'price_list', label: 'Price List (PDF, XLSX · max 10 MB)' },
  { value: 'video', label: 'Video File (MP4, MOV · max 50 MB)' },
];

function getDynamicUnitTypeOptions(
  project: { unit_types?: string[] } | null,
): DropdownOption<string>[] {
  return (project?.unit_types ?? []).map((t) => ({ value: t, label: t }));
}

const UNIT_STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'available', label: 'Available' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'blocked', label: 'Blocked' },
];

type TabKey = 'basic' | 'media' | 'units' | 'history';

export function BuilderProjectDetailPage(): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = Number(params.id);

  const [project, setProject] = React.useState<BuilderProjectDetail | null>(null);
  const configsCountQuery = useQuery({
    queryKey: ['project-configurations', projectId],
    enabled: Number.isInteger(projectId) && projectId > 0,
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<Array<{ id: number }>>>(
          `/project-configurations/projects/${projectId}`,
        )
      ).data,
  });
  const configsCount = configsCountQuery.data?.length ?? 0;
  const [filtersData, setFiltersData] = React.useState<BuilderProjectFiltersResponse | null>(null);
  const [activeTab, setActiveTab] = React.useState<TabKey>('basic');
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // Edit mode state
  const [editing, setEditing] = React.useState(false);
  const [publishedWarnOpen, setPublishedWarnOpen] = React.useState(false);
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editCityId, setEditCityId] = React.useState('');
  const [editType, setEditType] = React.useState<BuilderProjectType>('residential');
  const [editSubCategoryIds, setEditSubCategoryIds] = React.useState<number[]>([]);
  const [editAttributes, setEditAttributes] = React.useState<Record<string, unknown>>({});
  const [editDesc, setEditDesc] = React.useState('');
  const [editRera, setEditRera] = React.useState('');
  const [editPossessionDate, setEditPossessionDate] = React.useState('');
  const [editLaunchDate, setEditLaunchDate] = React.useState('');
  const [editTotalTowers, setEditTotalTowers] = React.useState('');
  const [editFieldErrors, setEditFieldErrors] = React.useState<Record<string, string>>({});
  const [editKeyHighlights, setEditKeyHighlights] = React.useState<string[]>([]);
  const [editAmenities, setEditAmenities] = React.useState<string[]>([]);
  const [editMapLoc, setEditMapLoc] = React.useState<MapLocationValue>({
    location: '',
    latitude: 26.9124,
    longitude: 75.7873,
    place_id: null,
  });

  // Submit & Delete modals
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  // Media upload modal
  const [mediaType, setMediaType] = React.useState<ProjectMediaType>('image');
  const [videoLinkUrl, setVideoLinkUrl] = React.useState('');
  const [cropQueue, setCropQueue] = React.useState<File[]>([]);
  const [croppedBatch, setCroppedBatch] = React.useState<File[]>([]);
  const [cropIndex, setCropIndex] = React.useState(0);
  const mediaInputRef = React.useRef<HTMLInputElement | null>(null);
  const [videoLinkLabel, setVideoLinkLabel] = React.useState('');
  const [addingVideoLink, setAddingVideoLink] = React.useState(false);
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [uploading, setUploading] = React.useState(false);

  // Single unit modal (add / edit)
  const [unitModalOpen, setUnitModalOpen] = React.useState(false);
  const [editingUnit] = React.useState<BuilderProjectUnitItem | null>(null);
  const [unitNumber, setUnitNumber] = React.useState('');
  const [unitFloor, setUnitFloor] = React.useState('');
  const [unitType, setUnitType] = React.useState('2 BHK');
  const [unitArea, setUnitArea] = React.useState('1200');
  const [unitPrice, setUnitPrice] = React.useState('4500000');
  const [unitStatus, setUnitStatus] = React.useState<InitialUnitStatus>('available');
  const [savingUnit, setSavingUnit] = React.useState(false);

  // Bulk unit modal
  const [bulkModalOpen, setBulkModalOpen] = React.useState(false);
  const [bulkRows, setBulkRows] = React.useState<UnitPayload[]>([
    { unit_number: '', floor: '', unit_type: '2 BHK', area_sqft: 1200, price: 4500000, status: 'available' },
  ]);
  const [savingBulk, setSavingBulk] = React.useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const syncEditFields = (p: BuilderProjectDetail) => {
    setEditName(p.name);
    setEditCityId(String(p.city.id));
    setEditType(p.project_type);
    setEditSubCategoryIds((p.sub_categories ?? []).map((sc) => sc.id));
    setEditAttributes((p.attributes ?? {}) as Record<string, unknown>);
    setEditDesc(p.description);
    setEditRera(p.rera_number ?? '');
    setEditPossessionDate(p.possession_date ? p.possession_date.slice(0, 10) : '');
    setEditLaunchDate(p.launch_date ? p.launch_date.slice(0, 10) : '');
    setEditTotalTowers(
      p.total_towers !== null && p.total_towers !== undefined ? String(p.total_towers) : '',
    );
    setEditFieldErrors({});
    setEditKeyHighlights(Array.isArray(p.key_highlights) ? p.key_highlights : []);
    setEditAmenities(parseAmenitiesList(p.amenities));
    setEditMapLoc({
      location: p.location,
      latitude: p.latitude ?? 26.9124,
      longitude: p.longitude ?? 75.7873,
      place_id: p.place_id,
    });
  };

  const loadDetail = React.useCallback(async () => {
    if (!Number.isInteger(projectId) || projectId <= 0) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [detail, filters] = await Promise.all([
        builderProjectsApi.getDetail(projectId),
        builderProjectsApi.getFilters(),
      ]);
      setProject(detail);
      setFiltersData(filters);
      syncEditFields(detail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load project details.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const canEditProject =
    project !== null &&
    project.status !== 'pending_approval' &&
    project.status !== 'archived';
  const canSubmit =
    project !== null && (project.status === 'draft' || project.status === 'rejected');
  const canDelete =
    project !== null && (project.status === 'draft' || project.status === 'rejected');

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setErrorMsg(null);
    const nextErrors: Record<string, string> = {};
    if (editTotalTowers.trim()) {
      const towersNum = Number(editTotalTowers);
      if (!Number.isInteger(towersNum) || towersNum < 1) {
        nextErrors.total_towers = 'Total towers must be a positive whole number.';
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setEditFieldErrors(nextErrors);
      return;
    }
    setEditFieldErrors({});
    setSavingEdit(true);
    try {
      const floorsVal =
        typeof editAttributes.total_floors === 'number'
          ? editAttributes.total_floors
          : editAttributes.total_floors !== undefined &&
              editAttributes.total_floors !== null &&
              String(editAttributes.total_floors).trim() !== ''
            ? Number(editAttributes.total_floors)
            : null;
      const parkingVal =
        editAttributes.parking !== undefined && editAttributes.parking !== null && String(editAttributes.parking).trim() !== ''
          ? String(editAttributes.parking)
          : null;
      const amenitiesVal = Array.isArray(editAttributes.amenities)
        ? editAttributes.amenities.join(', ')
        : typeof editAttributes.amenities === 'string' && editAttributes.amenities.trim() !== ''
          ? editAttributes.amenities.trim()
          : null;

      const res = await builderProjectsApi.update(project.id, {
        name: editName.trim(),
        city_id: Number(editCityId),
        project_type: editType,
        sub_category_ids: editSubCategoryIds,
        attributes: editAttributes,
        location: editMapLoc.location.trim(),
        latitude: editMapLoc.latitude,
        longitude: editMapLoc.longitude,
        place_id: editMapLoc.place_id ?? null,
        description: editDesc.trim(),
        rera_number: editRera.trim() || null,
        possession_date: editPossessionDate.trim() || null,
        launch_date: editLaunchDate.trim() || null,
        total_towers: editTotalTowers.trim() ? Number(editTotalTowers) : null,
        total_floors: floorsVal !== null && Number.isFinite(floorsVal) ? floorsVal : null,
        amenities: serializeAmenitiesList(editAmenities) ?? amenitiesVal,
        parking: parkingVal,
        key_highlights: editKeyHighlights,
      });
      setProject(res);
      syncEditFields(res);
      setEditing(false);
      showToast(res.message || 'Project updated.');
    } catch (err) {
      const parsed = extractFieldErrors(err);
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setEditFieldErrors(parsed.fieldErrors);
      }
      if (parsed.generalError) {
        setErrorMsg(parsed.generalError);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSubmitForApproval = async () => {
    if (!project) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await builderProjectsApi.submit(project.id);
      setSubmitOpen(false);
      showToast(res.message);
      await loadDetail();
    } catch (err) {
      setSubmitOpen(false);
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit project.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    setDeleting(true);
    try {
      await builderProjectsApi.remove(project.id);
      router.push('/builder/projects');
    } catch (err) {
      setDeleteOpen(false);
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const handleAddVideoLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !videoLinkUrl.trim()) return;
    setAddingVideoLink(true);
    setErrorMsg(null);
    try {
      await builderProjectsApi.addMediaLink(project.id, {
        url: videoLinkUrl.trim(),
        label: videoLinkLabel.trim() || undefined,
      });
      setVideoLinkUrl('');
      setVideoLinkLabel('');
      showToast('Project video link added.');
      await loadDetail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add video link.');
    } finally {
      setAddingVideoLink(false);
    }
  };

  const handleUploadMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || selectedFiles.length === 0) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const res = await builderProjectsApi.uploadMedia(project.id, mediaType, selectedFiles);
      setSelectedFiles([]);
      showToast(
        res.auto_unpublished
          ? `Uploaded ${res.uploaded.length} file(s). Project auto-unpublished to draft.`
          : `Uploaded ${res.uploaded.length} file(s).`,
      );
      await loadDetail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload media.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteMedia = async (mediaId: number) => {
    if (!project) return;
    setErrorMsg(null);
    try {
      await builderProjectsApi.deleteMedia(project.id, mediaId);
      showToast('Media deleted.');
      await loadDetail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete media.');
    }
  };

  const handleSetPrimaryMedia = async (mediaId: number) => {
    if (!project) return;
    setErrorMsg(null);
    try {
      const res = await builderProjectsApi.setPrimaryMedia(project.id, mediaId);
      showToast(
        res.auto_unpublished
          ? 'Primary cover image updated. Project auto-unpublished to draft.'
          : 'Primary cover image updated.',
      );
      await loadDetail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to set primary image.');
    }
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingUnit(true);
    setErrorMsg(null);
    try {
      const payload: UnitPayload = {
        unit_number: unitNumber.trim(),
        floor: unitFloor.trim() || null,
        unit_type: unitType,
        area_sqft: Number(unitArea),
        price: Number(unitPrice),
        status: unitStatus,
      };
      if (editingUnit) {
        await builderProjectsApi.updateUnit(project.id, editingUnit.id, payload);
        showToast(`Updated unit ${payload.unit_number}`);
      } else {
        await builderProjectsApi.addUnit(project.id, payload);
        showToast(`Added unit ${payload.unit_number}`);
      }
      setUnitModalOpen(false);
      await loadDetail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save unit.');
    } finally {
      setSavingUnit(false);
    }
  };

  const handleSaveBulkUnits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    const validRows = bulkRows.filter((r) => r.unit_number.trim().length > 0);
    if (validRows.length === 0) {
      setErrorMsg('Enter at least one valid unit row.');
      return;
    }
    setSavingBulk(true);
    setErrorMsg(null);
    try {
      const res = await builderProjectsApi.bulkAddUnits(project.id, validRows);
      setBulkModalOpen(false);
      setBulkRows([
        { unit_number: '', floor: '', unit_type: '2 BHK', area_sqft: 1200, price: 4500000, status: 'available' },
      ]);
      showToast(`Added ${res.created_count} unit(s).`);
      await loadDetail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to bulk add units.');
    } finally {
      setSavingBulk(false);
    }
  };

  if (loading && !project) {
    return (
      <PageContainer>
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading project...</Card>
      </PageContainer>
    );
  }

  if (!project) {
    return (
      <PageContainer className="space-y-4">
        <Card className="p-6 text-sm text-destructive">{errorMsg || 'Project not found.'}</Card>
        <Button variant="outline" asChild>
          <Link href="/builder/projects">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Projects
          </Link>
        </Button>
      </PageContainer>
    );
  }

  const hasCoords = project.latitude !== null && project.longitude !== null;
  const hasUnits = configsCount > 0 || project.units.length > 0;
  const hasImage = project.media.some((m) => m.media_type === 'image');

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <Link
            href="/builder/projects"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <PageHeader title={`${formatProjectName(project.name)} (${project.project_code})`} />
            <span
              className={cn(
                'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize',
                STATUS_BADGE[project.status],
              )}
            >
              {project.status.replace('_', ' ')}
            </span>
            <span className="inline-flex items-center rounded-full border border-gold/40 bg-gold-tint px-2.5 py-0.5 text-xs font-semibold text-gold-tint-foreground">
              {project.billing_model === 'lead_sale' ? 'Lead Sale' : 'Commission-Based'}
              {project.billing_model === 'lead_sale'
                ? project.lead_price
                  ? ` · ₹${project.lead_price.toLocaleString('en-IN')}/lead`
                  : project.expected_lead_price
                    ? ` · Suggested ₹${project.expected_lead_price.toLocaleString('en-IN')}`
                    : ' · Rate Pending Approval'
                : project.builder_commission_percent
                  ? ` · ${project.builder_commission_percent}%`
                  : ' · Rate Pending Approval'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canDelete ? (
            <Button variant="outline" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5 text-destructive" />
              Delete
            </Button>
          ) : null}
          {canSubmit ? (
            <Button size="sm" onClick={() => setSubmitOpen(true)}>
              <Send className="mr-1.5 h-3.5 w-3.5" />
              {project.status === 'rejected' ? 'Resubmit for Approval' : 'Submit for Approval'}
            </Button>
          ) : null}
        </div>
      </div>

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errorMsg}
        </Card>
      ) : null}

      {project.status === 'rejected' && project.rejection_reason ? (
        <Card className="border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <p className="font-semibold">Project Rejected by Reviewer</p>
          <p className="mt-1 text-xs">{project.rejection_reason}</p>
        </Card>
      ) : null}

      {project.status === 'pending_approval' ? (
        <Card className="border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
          This project is currently <strong>Pending Approval</strong> and is read-only until reviewed.
        </Card>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {(
          [
            { key: 'basic', label: 'Basic Info & Map', icon: MapPin },
            { key: 'media', label: `Media Gallery (${project.media.length}/20)`, icon: ImageIcon },
            { key: 'units', label: 'Configurations / Variants', icon: Layers },
            { key: 'history', label: `Review History (${project.history.length})`, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <Button
              key={tab.key}
              variant={activeTab === tab.key ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon className="mr-1.5 h-3.5 w-3.5" />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {/* Tab 1: Basic Info & Map */}
      {activeTab === 'basic' ? (
        <Card className="space-y-5 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Project Details &amp; Geolocation</h2>
            {canEditProject && !editing ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (project.status === 'published') {
                    setPublishedWarnOpen(true);
                  } else {
                    setEditing(true);
                  }
                }}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit Project
              </Button>
            ) : null}
          </div>

          {editing ? (
            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="edit-name">Project Name *</Label>
                  <Input
                    id="edit-name"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>City *</Label>
                  <StaticDropdown<string>
                    options={
                      filtersData?.cities.map((c) => ({
                        value: String(c.id),
                        label: `${c.name} (${c.state_code})`,
                      })) ?? []
                    }
                    value={editCityId}
                    onChange={(val) => setEditCityId(typeof val === 'string' ? val : '')}
                  />
                </div>
              </div>

              <ProjectCategoryPicker
                selectedSubCategoryIds={editSubCategoryIds}
                onSubCategoryChange={(ids) => {
                  setEditSubCategoryIds(ids);
                  setErrorMsg(null);
                }}
                attributes={editAttributes}
                onAttributesChange={setEditAttributes}
              />

              <MapLocationPicker
                value={editMapLoc}
                onChange={setEditMapLoc}
                cityName={project.city.name}
              />

              <div className="space-y-1.5">
                <Label htmlFor="edit-desc">Description *</Label>
                <textarea
                  id="edit-desc"
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5" data-field="possession_date">
                  <Label htmlFor="edit-possession-date">Possession Date</Label>
                  <Input
                    id="edit-possession-date"
                    type="date"
                    value={editPossessionDate}
                    aria-invalid={Boolean(editFieldErrors.possession_date)}
                    onChange={(e) => {
                      setEditPossessionDate(e.target.value);
                      setEditFieldErrors((prev) => ({ ...prev, possession_date: '' }));
                    }}
                    className={cn(editFieldErrors.possession_date && FIELD_INVALID_BORDER_CLASS)}
                  />
                  {editFieldErrors.possession_date ? (
                    <p className={FIELD_ERROR_CLASS}>{editFieldErrors.possession_date}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5" data-field="launch_date">
                  <Label htmlFor="edit-launch-date">Launch Date</Label>
                  <Input
                    id="edit-launch-date"
                    type="date"
                    value={editLaunchDate}
                    aria-invalid={Boolean(editFieldErrors.launch_date)}
                    onChange={(e) => {
                      setEditLaunchDate(e.target.value);
                      setEditFieldErrors((prev) => ({ ...prev, launch_date: '' }));
                    }}
                    className={cn(editFieldErrors.launch_date && FIELD_INVALID_BORDER_CLASS)}
                  />
                  {editFieldErrors.launch_date ? (
                    <p className={FIELD_ERROR_CLASS}>{editFieldErrors.launch_date}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5" data-field="total_towers">
                  <Label htmlFor="edit-total-towers">Total Towers</Label>
                  <Input
                    id="edit-total-towers"
                    type="number"
                    min="1"
                    step="1"
                    value={editTotalTowers}
                    aria-invalid={Boolean(editFieldErrors.total_towers)}
                    onChange={(e) => {
                      setEditTotalTowers(e.target.value);
                      setEditFieldErrors((prev) => ({ ...prev, total_towers: '' }));
                    }}
                    placeholder="e.g. 4"
                    className={cn(editFieldErrors.total_towers && FIELD_INVALID_BORDER_CLASS)}
                  />
                  {editFieldErrors.total_towers ? (
                    <p className={FIELD_ERROR_CLASS}>{editFieldErrors.total_towers}</p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-rera">RERA Number</Label>
                <Input
                  id="edit-rera"
                  value={editRera}
                  onChange={(e) => setEditRera(e.target.value)}
                />
              </div>

              <KeyHighlightsEditor
                value={editKeyHighlights}
                onChange={setEditKeyHighlights}
              />

              <AmenitiesPicker
                value={editAmenities}
                onChange={setEditAmenities}
              />

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    syncEditFields(project);
                    setEditing(false);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">City &amp; Type</p>
                  <p className="font-medium capitalize">
                    {project.city.name} · {project.project_type}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Location Address</p>
                  <p className="font-medium">{project.location}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Coordinates (Lat, Lng)</p>
                  <p className="font-mono text-xs">
                    {hasCoords ? `${project.latitude}, ${project.longitude}` : 'Not pinned'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Description</p>
                  <p className="whitespace-pre-line text-foreground/90">{project.description}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Possession Status</p>
                    <p className="font-medium text-emerald-verified">
                      {formatPossessionStatus(project.possession_date) ?? '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Launch Date</p>
                    <p className="font-medium">{formatDisplayDate(project.launch_date) ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Total Towers</p>
                    <p className="font-medium">{project.total_towers ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">RERA Number</p>
                    <p className="font-medium">{project.rera_number || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Total Floors</p>
                    <p className="font-medium">{project.total_floors ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Parking</p>
                    <p className="font-medium">{project.parking || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Amenities</p>
                    <p className="font-medium">{project.amenities || '—'}</p>
                  </div>
                </div>
                {project.key_highlights && project.key_highlights.length > 0 ? (
                  <div className="pt-2">
                    <p className="mb-1.5 text-xs text-muted-foreground">Key Highlights</p>
                    <ul className="space-y-1.5">
                      {project.key_highlights.map((point, idx) => (
                        <li
                          key={`${point}-${idx}`}
                          className="flex items-start gap-2 text-sm text-foreground"
                        >
                          <span
                            className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold"
                            aria-hidden="true"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Map Preview</p>
                <MapLocationPicker
                  readOnly
                  value={{
                    location: project.location,
                    latitude: project.latitude ?? 26.9124,
                    longitude: project.longitude ?? 75.7873,
                    place_id: project.place_id,
                  }}
                />
              </div>
            </div>
          )}
        </Card>
      ) : null}

      {/* Tab 2: Media Gallery */}
      {activeTab === 'media' ? (
        <div className="space-y-4">
          {canEditProject ? (
            <Card className="space-y-4 p-5">
              <h2 className="text-base font-semibold">Upload Project Images &amp; Media</h2>
              <form onSubmit={(e) => void handleUploadMedia(e)} className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Media Type</Label>
                  <StaticDropdown<string>
                    options={MEDIA_TYPE_OPTIONS}
                    value={mediaType}
                    onChange={(val) => setMediaType((val || 'image') as ProjectMediaType)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="media-files-input">Select Files (Multiple allowed)</Label>
                  <Input
                    ref={mediaInputRef}
                    id="media-files-input"
                    type="file"
                    multiple
                    accept={mediaType === 'image' ? 'image/*' : undefined}
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      if (files.length === 0) {
                        setSelectedFiles([]);
                        return;
                      }
                      if (mediaType === 'image') {
                        const imageFiles = files.filter((f) => f.type.startsWith('image/'));
                        if (imageFiles.length > 0) {
                          setCroppedBatch([]);
                          setCropIndex(0);
                          setCropQueue(imageFiles);
                          return;
                        }
                      }
                      setSelectedFiles(files);
                    }}
                  />
                  {mediaType === 'image' ? (
                    <p className="text-[11px] text-muted-foreground">
                      Recommended: Landscape 4:3 (1200 × 900 px). Selected photos open in a crop preview.
                    </p>
                  ) : null}
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={uploading || selectedFiles.length === 0} className="w-full">
                    <Upload className="mr-1.5 h-4 w-4" />
                    {uploading ? 'Uploading...' : `Upload (${selectedFiles.length})`}
                  </Button>
                </div>
              </form>

              <div className="border-t border-border pt-4">
                <h3 className="mb-3 text-sm font-semibold">Add Project Video Link (YouTube / Vimeo / URL)</h3>
                <form onSubmit={(e) => void handleAddVideoLink(e)} className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <Input
                    type="url"
                    required
                    value={videoLinkUrl}
                    onChange={(e) => setVideoLinkUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                  />
                  <Input
                    value={videoLinkLabel}
                    onChange={(e) => setVideoLinkLabel(e.target.value)}
                    placeholder="Label (optional, e.g. Project Walkthrough)"
                  />
                  <Button type="submit" variant="outline" disabled={addingVideoLink || !videoLinkUrl.trim()}>
                    {addingVideoLink ? 'Saving...' : 'Add Video Link'}
                  </Button>
                </form>
              </div>
            </Card>
          ) : null}

          {project.media.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              No media uploaded yet. Upload project images, floor plans, brochures, or videos.
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {project.media.map((m) => (
                <Card key={m.id} className="overflow-hidden">
                  <div className="relative flex h-40 items-center justify-center bg-muted">
                    {m.media_type === 'image' ||
                    m.mime_type?.startsWith('image/') ||
                    (/\.(jpe?g|png|webp)$/i.test(m.file_name || m.url || '') &&
                      m.media_type !== 'video_link') ? (
                      <img src={resolveMediaUrl(m.url)} alt={m.file_name ?? 'Project media'} className="h-full w-full object-contain" />
                    ) : m.media_type === 'video_link' ? (
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 text-center text-xs font-semibold text-primary underline"
                      >
                        Open Video Link
                      </a>
                    ) : (
                      <FileText className="h-10 w-10 text-muted-foreground" />
                    )}
                    {m.is_primary ? (
                      <span className="absolute top-2 left-2 rounded bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                        Primary Cover
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-2 p-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{m.file_name || m.media_type}</p>
                      <p className="capitalize text-muted-foreground">
                        {m.media_type.replace('_', ' ')}
                      </p>
                    </div>
                    {canEditProject ? (
                      <div className="flex shrink-0 items-center gap-1">
                        {m.media_type === 'image' && !m.is_primary ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => void handleSetPrimaryMedia(m.id)}
                          >
                            <Star className="mr-1 h-3 w-3" />
                            Set Primary
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive"
                          onClick={() => void handleDeleteMedia(m.id)}
                          aria-label="Delete media"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Tab 3: Configurations / Variants */}
      {activeTab === 'units' ? (
        <ProjectConfigurationsTab
          projectId={project.id}
          canEdit={canEditProject}
          unitTypeSuggestions={project.unit_types ?? []}
        />
      ) : null}

      {/* Tab 4: Review History */}
      {activeTab === 'history' ? (
        <Card className="space-y-4 p-5">
          <h2 className="text-base font-semibold">Review History</h2>
          {project.history.length === 0 ? (
            <p className="text-xs text-muted-foreground">No history events recorded yet.</p>
          ) : (
            <ul className="space-y-3 text-xs">
              {project.history.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-4 border-b border-border pb-3 last:border-0">
                  <div className="space-y-0.5">
                    <p className="font-medium capitalize">
                      {h.action.replace(/_/g, ' ')} · {h.from_status} → {h.to_status}
                    </p>
                    <p className="text-muted-foreground">
                      By {h.actor_label}
                      {h.reason ? ` · ${h.reason}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-muted-foreground">
                    {new Date(h.created_at).toLocaleString('en-IN')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {/* Published Edit Warning Modal */}
      <Dialog open={publishedWarnOpen} onOpenChange={setPublishedWarnOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Editing Published Project
            </DialogTitle>
            <DialogDescription>
              Saving changes to a published project will <strong>auto-unpublish</strong> it back to{' '}
              <code>draft</code> status. You will need to submit it for admin approval again before it becomes visible to customers and partners.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPublishedWarnOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setPublishedWarnOpen(false);
                setEditing(true);
              }}
            >
              Continue to Edit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Submit for Approval Modal */}
      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Project for Approval</DialogTitle>
            <DialogDescription>
              Once submitted, you cannot edit the project until an admin reviews it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-md border border-border p-3 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className={cn('h-4 w-4', hasCoords ? 'text-emerald-600' : 'text-destructive')} />
              <span>Map coordinates pinned ({hasCoords ? `${project.latitude}, ${project.longitude}` : 'Missing'})</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className={cn('h-4 w-4', hasUnits ? 'text-emerald-600' : 'text-destructive')} />
              <span>At least 1 configuration / variant added ({configsCount} added)</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className={cn('h-4 w-4', hasImage ? 'text-emerald-600' : 'text-amber-500')} />
              <span>
                Project cover image {hasImage ? 'uploaded' : '(recommended — none uploaded yet)'}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSubmitOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={submitting || !hasCoords || !hasUnits}
              onClick={() => void handleSubmitForApproval()}
            >
              {submitting ? 'Submitting...' : 'Confirm & Submit'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Project Modal */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Project?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{formatProjectName(project.name)}</strong>? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void handleDeleteProject()}>
              {deleting ? 'Deleting...' : 'Delete Project'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Single Unit Modal */}
      <Dialog open={unitModalOpen} onOpenChange={setUnitModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingUnit ? 'Edit Unit' : 'Add Initial Unit'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveUnit(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="unit-number">Unit Number *</Label>
                <Input
                  id="unit-number"
                  value={unitNumber}
                  onChange={(e) => setUnitNumber(e.target.value)}
                  placeholder="A-101"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit-floor">Floor</Label>
                <Input
                  id="unit-floor"
                  value={unitFloor}
                  onChange={(e) => setUnitFloor(e.target.value)}
                  placeholder="1"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unit Type *</Label>
                <StaticDropdown<string>
                  options={getDynamicUnitTypeOptions(project)}
                  value={unitType}
                  onChange={(val) => setUnitType(typeof val === 'string' ? val : '')}
                  placeholder="Select unit type"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status *</Label>
                <StaticDropdown<string>
                  options={UNIT_STATUS_OPTIONS}
                  value={unitStatus}
                  onChange={(val) => setUnitStatus((val || 'available') as InitialUnitStatus)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit-area">Area (sqft) *</Label>
                <Input
                  id="unit-area"
                  type="number"
                  min={100}
                  max={10000}
                  value={unitArea}
                  onChange={(e) => setUnitArea(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit-price">Price (₹) *</Label>
                <Input
                  id="unit-price"
                  type="number"
                  min={1}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUnitModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingUnit}>
                {savingUnit ? 'Saving...' : 'Save Unit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Add Units Modal */}
      <Dialog open={bulkModalOpen} onOpenChange={setBulkModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bulk Add Initial Units</DialogTitle>
            <DialogDescription>Add multiple unit rows at once while the project is in draft/rejected status.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveBulkUnits(e)} className="space-y-4">
            <div className="space-y-2">
              {bulkRows.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <Input
                    className="col-span-2"
                    placeholder="A-101"
                    value={row.unit_number}
                    onChange={(e) => {
                      const next = [...bulkRows];
                      next[idx] = { ...row, unit_number: e.target.value };
                      setBulkRows(next);
                    }}
                  />
                  <Input
                    className="col-span-2"
                    placeholder="Floor"
                    value={row.floor ?? ''}
                    onChange={(e) => {
                      const next = [...bulkRows];
                      next[idx] = { ...row, floor: e.target.value };
                      setBulkRows(next);
                    }}
                  />
                  <div className="col-span-2">
                    <StaticDropdown<string>
                      options={getDynamicUnitTypeOptions(project)}
                      value={row.unit_type}
                      onChange={(val) => {
                        const next = [...bulkRows];
                        next[idx] = { ...row, unit_type: typeof val === 'string' ? val : '2 BHK' };
                        setBulkRows(next);
                      }}
                    />
                  </div>
                  <Input
                    className="col-span-2"
                    type="number"
                    placeholder="Area"
                    value={row.area_sqft}
                    onChange={(e) => {
                      const next = [...bulkRows];
                      next[idx] = { ...row, area_sqft: Number(e.target.value) || 0 };
                      setBulkRows(next);
                    }}
                  />
                  <Input
                    className="col-span-3"
                    type="number"
                    placeholder="Price"
                    value={row.price}
                    onChange={(e) => {
                      const next = [...bulkRows];
                      next[idx] = { ...row, price: Number(e.target.value) || 0 };
                      setBulkRows(next);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="col-span-1 text-destructive"
                    disabled={bulkRows.length <= 1}
                    onClick={() => setBulkRows(bulkRows.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setBulkRows([
                  ...bulkRows,
                  { unit_number: '', floor: '', unit_type: '2 BHK', area_sqft: 1200, price: 4500000, status: 'available' },
                ])
              }
            >
              <Plus className="mr-1 h-3.5 w-3.5" /> Add Row
            </Button>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBulkModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingBulk}>
                {savingBulk ? 'Saving...' : `Save All (${bulkRows.length})`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {/* Image Crop Modal for 4:3 uniform project cards */}
      <ImageCropModal
        open={cropQueue.length > 0 && cropIndex < cropQueue.length}
        file={cropQueue[cropIndex] ?? null}
        aspect={4 / 3}
        outputWidth={1200}
        outputHeight={900}
        progressLabel={
          cropQueue.length > 1 ? `Image ${cropIndex + 1} of ${cropQueue.length}` : undefined
        }
        onCancel={() => {
          setCropQueue([]);
          setCroppedBatch([]);
          setCropIndex(0);
          if (mediaInputRef.current) mediaInputRef.current.value = '';
        }}
        onConfirm={(croppedFile) => {
          const nextBatch = [...croppedBatch, croppedFile];
          if (cropIndex + 1 < cropQueue.length) {
            setCroppedBatch(nextBatch);
            setCropIndex((i) => i + 1);
          } else {
            setSelectedFiles(nextBatch);
            setCropQueue([]);
            setCroppedBatch([]);
            setCropIndex(0);
          }
        }}
      />
    </PageContainer>
  );
}
