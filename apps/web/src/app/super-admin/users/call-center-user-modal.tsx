'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import type { ApiSuccessResponse, CallCenterSystemRoleSlug } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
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
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface CityOption {
  id: number;
  name: string;
}

interface ManagerOption {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  cities: Array<{ id: number; name: string; state_code: string | null }>;
}

export interface EditableCallCenterUser {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  role_slug: CallCenterSystemRoleSlug;
  city_ids: number[];
  manager_id: number | null;
}

interface CallCenterUserModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cities: CityOption[];
  editUser: EditableCallCenterUser | null;
  onSuccess: () => Promise<void>;
}

export function CallCenterUserModal({
  open,
  onOpenChange,
  cities,
  editUser,
  onSuccess,
}: CallCenterUserModalProps) {
  const isEdit = Boolean(editUser);
  const [role, setRole] = React.useState<CallCenterSystemRoleSlug>('call_center_manager');
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [managerId, setManagerId] = React.useState<string>('');
  const [selectedCityIds, setSelectedCityIds] = React.useState<number[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  const managersQuery = useQuery({
    queryKey: ['sa-users', 'cc-managers'],
    enabled: open && role === 'call_center_executive',
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<ManagerOption[]>>(
          '/super-admin/users/call-center/managers',
        )
      ).data,
  });

  const managers = managersQuery.data ?? [];
  const selectedManager = React.useMemo(
    () => managers.find((m) => String(m.id) === managerId) ?? null,
    [managers, managerId],
  );

  const allowedCityIdSet = React.useMemo(() => {
    if (role !== 'call_center_executive') return null;
    if (!selectedManager) return new Set<number>();
    return new Set(selectedManager.cities.map((c) => c.id));
  }, [role, selectedManager]);

  React.useEffect(() => {
    if (!open) return;
    if (editUser) {
      setRole(editUser.role_slug);
      setFirstName(editUser.first_name);
      setLastName(editUser.last_name);
      setEmail(editUser.email);
      setMobile(editUser.mobile);
      setManagerId(editUser.manager_id ? String(editUser.manager_id) : '');
      setSelectedCityIds(editUser.city_ids);
    } else {
      setRole('call_center_manager');
      setFirstName('');
      setLastName('');
      setEmail('');
      setMobile('');
      setManagerId('');
      setSelectedCityIds([]);
    }
  }, [open, editUser]);

  const handleManagerChange = (nextManagerId: string) => {
    setManagerId(nextManagerId);
    const mgr = managers.find((m) => String(m.id) === nextManagerId);
    if (mgr) {
      const allowed = new Set(mgr.cities.map((c) => c.id));
      setSelectedCityIds((prev) => prev.filter((id) => allowed.has(id)));
    } else {
      setSelectedCityIds([]);
    }
  };

  const toggleCity = (cityId: number) => {
    if (allowedCityIdSet && !allowedCityIdSet.has(cityId)) return;
    setSelectedCityIds((prev) =>
      prev.includes(cityId) ? prev.filter((id) => id !== cityId) : [...prev, cityId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCityIds.length === 0) {
      feedbackModal.error({
        title: 'Cities Required',
        description: 'Select at least one city for this call center user.',
      });
      return;
    }
    if (role === 'call_center_executive' && !managerId) {
      feedbackModal.error({
        title: 'Manager Required',
        description: 'A Call Center Executive must be assigned to a Call Center Manager.',
      });
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && editUser) {
        await apiClient.patch(`/super-admin/users/call-center/${editUser.id}`, {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          mobile: mobile.trim(),
          city_ids: selectedCityIds,
          manager_id: role === 'call_center_executive' ? Number(managerId) : null,
        });
        feedbackModal.success({
          title: 'Call Center User Updated',
          description: `${firstName.trim()} ${lastName.trim()}`.trim() + ' has been updated.',
        });
      } else {
        await apiClient.post('/super-admin/users/call-center', {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          mobile: mobile.trim(),
          role,
          city_ids: selectedCityIds,
          manager_id: role === 'call_center_executive' ? Number(managerId) : null,
        });
        feedbackModal.success({
          title: 'Call Center User Created',
          description: `Invite sent to ${email.trim()}.`,
        });
      }
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      feedbackModal.error({
        title: isEdit ? 'Update Failed' : 'Creation Failed',
        description:
          err instanceof ApiClientError ? err.message : 'Unable to save call center user.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? 'Edit Call Center User' : 'Add Call Center User'}
          </DialogTitle>
          <DialogDescription>
            System-level role managed by Super Admin with multi-city access.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {!isEdit ? (
            <div className="space-y-1.5">
              <Label className="text-xs">Role</Label>
              <StaticDropdown
                options={[
                  { value: 'call_center_manager', label: 'Call Center Manager' },
                  { value: 'call_center_executive', label: 'Call Center Executive' },
                ]}
                value={role}
                onChange={(v) => {
                  if (v === 'call_center_manager' || v === 'call_center_executive') {
                    setRole(v);
                    setManagerId('');
                    setSelectedCityIds([]);
                  }
                }}
                searchable={false}
                clearable={false}
                className="h-9 text-xs"
              />
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">First Name</Label>
              <Input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Last Name</Label>
              <Input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Mobile</Label>
              <Input
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile"
                required
                className="h-9 text-xs"
              />
            </div>
          </div>

          {role === 'call_center_executive' ? (
            <div className="space-y-1.5">
              <Label className="text-xs">
                Assigned Call Center Manager <span className="text-destructive">*</span>
              </Label>
              <StaticDropdown
                options={managers.map((m) => ({
                  value: String(m.id),
                  label: `${m.name} (${m.cities.map((c) => c.name).join(', ') || 'No cities'})`,
                }))}
                value={managerId}
                onChange={(v) => {
                  if (typeof v === 'string') handleManagerChange(v);
                }}
                placeholder={managersQuery.isLoading ? 'Loading managers...' : 'Select manager'}
                searchable
                clearable={false}
                className="h-9 text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                Executive cities must be a subset of the selected manager&apos;s assigned cities.
              </p>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label className="text-xs">
              Assigned Cities ({selectedCityIds.length} selected)
            </Label>
            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-md border border-border bg-muted/20 p-3">
              {cities.map((city) => {
                const selected = selectedCityIds.includes(city.id);
                const disabled = allowedCityIdSet !== null && !allowedCityIdSet.has(city.id);
                return (
                  <button
                    key={city.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleCity(city.id)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-[11px] font-medium transition-colors',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-foreground hover:bg-muted',
                      disabled && 'cursor-not-allowed opacity-40',
                    )}
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting} className="gap-1.5">
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {isEdit ? 'Save Changes' : 'Create & Send Invite'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
