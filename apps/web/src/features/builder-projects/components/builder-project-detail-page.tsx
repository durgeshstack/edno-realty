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
import { cn } from '@/lib/utils';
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
  { value: 'image', label: 'Project Images (JPG, PNG, WEBP · max 5 MB)' },
  { value: 'floor_plan', label: 'Floor Plans (PDF, JPG, PNG · max 10 MB)' },
  { value: 'brochure', label: 'Brochures (PDF · max 10 MB)' },
  { value: 'price_list', label: 'Price Lists (PDF, XLSX · max 10 MB)' },
  { value: 'video', label: 'Videos (MP4, MOV · max 50 MB)' },
];

const UNIT_TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: '1 BHK', label: '1 BHK' },
  { value: '2 BHK', label: '2 BHK' },
  { value: '3 BHK', label: '3 BHK' },
  { value: '4 BHK', label: '4 BHK' },
  { value: 'Villa', label: 'Villa' },
  { value: 'Plot', label: 'Plot' },
  { value: 'Commercial', label: 'Commercial' },
];

const UNIT_STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'available', label: 'Available' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'blocked', label: 'Blocked' },
];

type TabKey = 'basic' | 'media' | 'units' | 'history';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function BuilderProjectDetailPage(): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = Number(params.id);

  const [project, setProject] = React.useState<BuilderProjectDetail | null>(null);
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
  const [editDesc, setEditDesc] = React.useState('');
  const [editRera, setEditRera] = React.useState('');
  const [editFloors, setEditFloors] = React.useState('');
  const [editAmenities, setEditAmenities] = React.useState('');
  const [editParking, setEditParking] = React.useState('');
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
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [uploading, setUploading] = React.useState(false);

  // Single unit modal (add / edit)
  const [unitModalOpen, setUnitModalOpen] = React.useState(false);
  const [editingUnit, setEditingUnit] = React.useState<BuilderProjectUnitItem | null>(null);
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
    setEditDesc(p.description);
    setEditRera(p.rera_number ?? '');
    setEditFloors(p.total_floors !== null ? String(p.total_floors) : '');
    setEditAmenities(p.amenities ?? '');
    setEditParking(p.parking ?? '');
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
  const canEditUnits =
    project !== null && (project.status === 'draft' || project.status === 'rejected');
  const canSubmit =
    project !== null && (project.status === 'draft' || project.status === 'rejected');
  const canDelete =
    project !== null && (project.status === 'draft' || project.status === 'rejected');

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      const res = await builderProjectsApi.update(project.id, {
        name: editName.trim(),
        city_id: Number(editCityId),
        project_type: editType,
        location: editMapLoc.location.trim(),
        latitude: editMapLoc.latitude,
        longitude: editMapLoc.longitude,
        place_id: editMapLoc.place_id ?? null,
        description: editDesc.trim(),
        rera_number: editRera.trim() || null,
        total_floors: editFloors ? Number(editFloors) : null,
        amenities: editAmenities.trim() || null,
        parking: editParking.trim() || null,
      });
      setProject(res);
      syncEditFields(res);
      setEditing(false);
      showToast(res.message || 'Project updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save changes.');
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

  const openAddUnitModal = () => {
    setEditingUnit(null);
    setUnitNumber('');
    setUnitFloor('');
    setUnitType('2 BHK');
    setUnitArea('1200');
    setUnitPrice('4500000');
    setUnitStatus('available');
    setUnitModalOpen(true);
  };

  const openEditUnitModal = (u: BuilderProjectUnitItem) => {
    setEditingUnit(u);
    setUnitNumber(u.unit_number);
    setUnitFloor(u.floor ?? '');
    setUnitType(u.unit_type);
    setUnitArea(String(u.area_sqft));
    setUnitPrice(String(u.price));
    setUnitStatus(u.status);
    setUnitModalOpen(true);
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

  const handleDeleteUnit = async (unitId: number) => {
    if (!project) return;
    setErrorMsg(null);
    try {
      await builderProjectsApi.deleteUnit(project.id, unitId);
      showToast('Unit deleted.');
      await loadDetail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete unit.');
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
  const hasUnits = project.units.length > 0;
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
            <PageHeader title={`${project.name} (${project.project_code})`} />
            <span
              className={cn(
                'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize',
                STATUS_BADGE[project.status],
              )}
            >
              {project.status.replace('_', ' ')}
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
            { key: 'units', label: `Units (${project.units.length})`, icon: Layers },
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
                <div className="space-y-1.5">
                  <Label>Project Type *</Label>
                  <StaticDropdown<string>
                    options={[
                      { value: 'residential', label: 'Residential' },
                      { value: 'commercial', label: 'Commercial' },
                    ]}
                    value={editType}
                    onChange={(val) =>
                      setEditType((val === 'commercial' ? 'commercial' : 'residential') as BuilderProjectType)
                    }
                  />
                </div>
              </div>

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
                <div className="space-y-1.5">
                  <Label htmlFor="edit-rera">RERA Number</Label>
                  <Input
                    id="edit-rera"
                    value={editRera}
                    onChange={(e) => setEditRera(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-floors">Total Floors</Label>
                  <Input
                    id="edit-floors"
                    type="number"
                    value={editFloors}
                    onChange={(e) => setEditFloors(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-parking">Parking</Label>
                  <Input
                    id="edit-parking"
                    value={editParking}
                    onChange={(e) => setEditParking(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-amenities">Amenities</Label>
                <Input
                  id="edit-amenities"
                  value={editAmenities}
                  onChange={(e) => setEditAmenities(e.target.value)}
                />
              </div>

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
                    id="media-files-input"
                    type="file"
                    multiple
                    onChange={(e) => setSelectedFiles(Array.from(e.target.files ?? []))}
                  />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={uploading || selectedFiles.length === 0} className="w-full">
                    <Upload className="mr-1.5 h-4 w-4" />
                    {uploading ? 'Uploading...' : `Upload (${selectedFiles.length})`}
                  </Button>
                </div>
              </form>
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
                    {m.media_type === 'image' ? (
                      <img src={resolveMediaUrl(m.url)} alt={m.file_name ?? 'Project image'} className="h-full w-full object-cover" />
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

      {/* Tab 3: Units */}
      {activeTab === 'units' ? (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Project Units ({project.units.length})</h2>
              {!canEditUnits ? (
                <p className="text-xs text-muted-foreground">
                  Post-publish unit additions or price/status updates must go through Inventory verification (BB-03).
                </p>
              ) : null}
            </div>
            {canEditUnits ? (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setBulkModalOpen(true)}>
                  Bulk Add Units
                </Button>
                <Button size="sm" onClick={openAddUnitModal}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Unit
                </Button>
              </div>
            ) : null}
          </div>

          {project.units.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No units added yet. Add at least 1 unit before submitting for approval.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3">Unit #</th>
                    <th className="py-2 pr-3">Floor</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Area (sqft)</th>
                    <th className="py-2 pr-3">Price</th>
                    <th className="py-2 pr-3">Status</th>
                    {canEditUnits ? <th className="py-2 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {project.units.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3 font-mono font-medium">{u.unit_number}</td>
                      <td className="py-2.5 pr-3">{u.floor || '—'}</td>
                      <td className="py-2.5 pr-3">{u.unit_type}</td>
                      <td className="py-2.5 pr-3 tabular-nums">{u.area_sqft}</td>
                      <td className="py-2.5 pr-3 font-medium tabular-nums">{formatInr(u.price)}</td>
                      <td className="py-2.5 pr-3 capitalize">{u.status.replace('_', ' ')}</td>
                      {canEditUnits ? (
                        <td className="py-2.5 text-right">
                          <div className="inline-flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => openEditUnitModal(u)}
                              aria-label="Edit unit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive"
                              onClick={() => void handleDeleteUnit(u.id)}
                              aria-label="Delete unit"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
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
              <span>At least 1 initial unit added ({project.units.length} added)</span>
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
              Are you sure you want to delete <strong>{project.name}</strong>? This action cannot be undone.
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
                  options={UNIT_TYPE_OPTIONS}
                  value={unitType}
                  onChange={(val) => setUnitType(typeof val === 'string' ? val : '2 BHK')}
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
                      options={UNIT_TYPE_OPTIONS}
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
    </PageContainer>
  );
}
