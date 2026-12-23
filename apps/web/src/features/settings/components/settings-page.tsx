'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Download,
  History,
  Lock,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import {
  ENCRYPTED_PLACEHOLDER,
  SETTINGS_CATEGORIES,
  SETTINGS_DEFINITIONS,
  canEditSettings,
  canViewSettingsCategory,
  type DropdownOption,
  type SettingCategory,
  type SettingDefinition,
  type SettingPrimitive,
} from '@real-estate/shared';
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
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { citySettingsApi } from '../api/settings-api';
import { SETTINGS_PERSONAS, formatSettingsIST } from '../data/mock-settings-data';
import { useSettingsStore } from '../stores/settings-store';
import type { SettingsPersona } from '../types';

const PERSONA_OPTIONS: DropdownOption<string>[] = SETTINGS_PERSONAS.map((p) => ({
  value: p.role,
  label: p.label,
}));

export function SettingsPage(): React.JSX.Element {
  const authUser = useAuthStore((s) => s.user);
  const isCityAdmin = authUser?.role === 'city_admin';
  const activePersona = useSettingsStore((s) => s.activePersona);
  const setActivePersona = useSettingsStore((s) => s.setActivePersona);
  const values = useSettingsStore((s) => s.values);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const saveCategoryAsync = useSettingsStore((s) => s.saveCategoryAsync);
  const resetSettingAsync = useSettingsStore((s) => s.resetSettingAsync);
  const exportJson = useSettingsStore((s) => s.exportJson);
  const lastUpdatedAt = useSettingsStore((s) => s.lastUpdatedAt);
  const lastUpdatedBy = useSettingsStore((s) => s.lastUpdatedBy);

  const [cityMeta, setCityMeta] = React.useState<{ cityName: string; updatedAt: string } | null>(null);

  React.useEffect(() => {
    if (!isCityAdmin) {
      void loadSettings(true);
      return;
    }
    let active = true;
    void citySettingsApi
      .getAllSettings()
      .then((res) => {
        if (!active) return;
        setDraft((prev) => {
          const merged: Record<string, SettingPrimitive> = { ...prev };
          Object.values(res.categories).forEach((catMap) => {
            Object.entries(catMap).forEach(([k, v]) => {
              merged[k] = v;
            });
          });
          return merged;
        });
        setCityMeta({ cityName: res.city.name, updatedAt: res.metadata.last_updated_at });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isCityAdmin, loadSettings]);

  const effectiveRole = isCityAdmin ? 'city_admin' : activePersona.role;
  const visibleCategories = React.useMemo(
    () => SETTINGS_CATEGORIES.filter((c) => canViewSettingsCategory(c.key, { role: effectiveRole })),
    [effectiveRole],
  );
  const [activeCategory, setActiveCategory] = React.useState<SettingCategory>('company');
  const [search, setSearch] = React.useState('');
  const [draft, setDraft] = React.useState<Record<string, SettingPrimitive>>(values);
  const [confirmPayload, setConfirmPayload] = React.useState<{
    updates: Record<string, SettingPrimitive>;
    criticalKeys: string[];
    weakenedPassword: boolean;
  } | null>(null);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    setDraft(values);
  }, [values]);

  React.useEffect(() => {
    if (!visibleCategories.some((c) => c.key === activeCategory) && visibleCategories[0]) {
      setActiveCategory(visibleCategories[0].key);
    }
  }, [visibleCategories, activeCategory]);

  const editable = canEditSettings({ role: effectiveRole });
  const activeMeta = SETTINGS_CATEGORIES.find((c) => c.key === activeCategory);

  const displayedDefs = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) {
      return SETTINGS_DEFINITIONS.filter((def) => {
        if (!canViewSettingsCategory(def.category, { role: effectiveRole })) return false;
        return (
          def.label.toLowerCase().includes(q) ||
          def.key.toLowerCase().includes(q) ||
          def.description.toLowerCase().includes(q)
        );
      });
    }
    return SETTINGS_DEFINITIONS.filter(
      (def) => def.category === activeCategory && (!def.is_encrypted || !isCityAdmin),
    );
  }, [search, activeCategory, effectiveRole, isCityAdmin]);

  function handleExport(): void {
    const json = exportJson();
    const fileName = 'settings_backup_2026-12-21.json';
    const blob = new Blob([json], { type: 'application/json' });
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
    setNotice({ ok: true, text: `Exported ${fileName} (encrypted credentials redacted).` });
  }

  async function submitDraft(confirmed: boolean): Promise<void> {
    const updates: Record<string, SettingPrimitive> = {};
    for (const def of displayedDefs) {
      updates[def.key] = draft[def.key] ?? def.default_value;
    }
    const criticalKeys = displayedDefs
      .filter(
        (d) =>
          d.is_critical && JSON.stringify(values[d.key]) !== JSON.stringify(updates[d.key]),
      )
      .map((d) => d.key);
    if (!confirmed && criticalKeys.length > 0) {
      setConfirmPayload({ updates, criticalKeys, weakenedPassword: false });
      return;
    }
    setConfirmPayload(null);
    const res = await saveCategoryAsync(activeCategory, updates, confirmed);
    setNotice(
      res.ok
        ? { ok: true, text: 'Settings updated. Cache invalidated & change audit-logged.' }
        : { ok: false, text: res.error ?? 'Failed to save settings.' },
    );
  }

  function renderField(def: SettingDefinition): React.JSX.Element {
    const val = draft[def.key] ?? def.default_value;
    const disabled = !editable || Boolean(def.phase2);

    return (
      <div
        key={def.key}
        className="flex flex-col justify-between gap-3 rounded-lg border border-border/70 p-3.5 sm:flex-row sm:items-center"
      >
        <div className="space-y-0.5 sm:max-w-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <Label htmlFor={`set-${def.key}`} className="text-sm font-medium text-foreground">
              {def.label}
            </Label>
            {def.is_critical ? (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                Critical
              </span>
            ) : null}
            {def.is_encrypted ? (
              <span className="inline-flex items-center gap-0.5 rounded-full border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                <Lock className="h-2.5 w-2.5" /> Encrypted
              </span>
            ) : null}
            {def.phase2 ? (
              <span className="rounded-full border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                Phase 2
              </span>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">{def.description}</p>
          <p className="font-mono text-[10px] text-muted-foreground/80">{def.key}</p>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2 sm:max-w-xs">
          {def.value_type === 'boolean' ? (
            <Switch
              id={`set-${def.key}`}
              checked={Boolean(val)}
              disabled={disabled}
              onCheckedChange={(checked) => setDraft((d) => ({ ...d, [def.key]: checked }))}
            />
          ) : def.value_type === 'enum' && def.options ? (
            <div className="w-full">
              <StaticDropdown<string>
                options={def.options}
                value={typeof val === 'string' ? val : String(def.default_value ?? '')}
                disabled={disabled}
                onChange={(v) =>
                  setDraft((d) => ({ ...d, [def.key]: typeof v === 'string' ? v : def.default_value }))
                }
              />
            </div>
          ) : def.value_type === 'number' ? (
            <Input
              id={`set-${def.key}`}
              type="number"
              disabled={disabled}
              min={def.min}
              max={def.max}
              value={val === null ? '' : String(val)}
              onChange={(e) => setDraft((d) => ({ ...d, [def.key]: Number(e.target.value) }))}
            />
          ) : def.value_type === 'date' ? (
            <Input
              id={`set-${def.key}`}
              type="date"
              disabled={disabled}
              value={typeof val === 'string' ? val : ''}
              onChange={(e) => setDraft((d) => ({ ...d, [def.key]: e.target.value || null }))}
            />
          ) : def.value_type === 'array' ? (
            <Input
              id={`set-${def.key}`}
              disabled={disabled}
              value={Array.isArray(val) ? val.join(', ') : ''}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  [def.key]: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                }))
              }
            />
          ) : def.value_type === 'encrypted' ? (
            <Input
              id={`set-${def.key}`}
              type="password"
              disabled={disabled}
              value={typeof val === 'string' ? val : ''}
              placeholder={ENCRYPTED_PLACEHOLDER}
              onChange={(e) => setDraft((d) => ({ ...d, [def.key]: e.target.value }))}
            />
          ) : (
            <Input
              id={`set-${def.key}`}
              disabled={disabled}
              value={typeof val === 'string' ? val : ''}
              onChange={(e) => setDraft((d) => ({ ...d, [def.key]: e.target.value }))}
            />
          )}

          {editable && !def.phase2 ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Reset ${def.label}`}
              onClick={() => {
                void resetSettingAsync(def.key).then((res) => {
                  setNotice(
                    res.ok
                      ? { ok: true, text: `Reset ${def.label} to default.` }
                      : { ok: false, text: res.error ?? 'Reset failed.' },
                  );
                });
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={isCityAdmin && cityMeta ? `Settings · ${cityMeta.cityName}` : 'Settings & Configuration'}
        description={`Single source of truth for platform configuration. Last updated ${formatSettingsIST(cityMeta?.updatedAt ?? lastUpdatedAt)} by ${lastUpdatedBy}.`}
        actions={
          !isCityAdmin ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-60">
                <StaticDropdown<string>
                  options={PERSONA_OPTIONS}
                  value={activePersona.role}
                  onChange={(v) =>
                    setActivePersona((typeof v === 'string' ? v : 'super_admin') as SettingsPersona['role'])
                  }
                />
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/admin/settings/history">
                  <History className="mr-1.5 h-4 w-4" /> History
                </Link>
              </Button>
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="mr-1.5 h-4 w-4" /> Export JSON
              </Button>
            </div>
          ) : null
        }
      />

      {!editable ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          {isCityAdmin
            ? 'Settings are managed by Super Admin. You can view city-relevant settings below.'
            : 'View-only mode: Accountant can inspect finance-related settings (Tax & Business) only.'}
        </div>
      ) : null}

      {notice ? (
        <div
          className={
            notice.ok
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {notice.text}
        </div>
      ) : null}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search settings across all categories..."
          className="pl-9"
          aria-label="Search settings"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <Card className="h-fit space-y-1 p-2">
          {visibleCategories.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => {
                setSearch('');
                setActiveCategory(cat.key);
              }}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors',
                !search && activeCategory === cat.key
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Settings className="h-3.5 w-3.5" />
              {cat.label}
            </button>
          ))}
        </Card>

        <Card className="space-y-4 p-5">
          {!search && activeCategory === 'notifications' ? (
            <div className="space-y-3 py-6 text-center">
              <h2 className="text-base font-semibold text-foreground">Notification Templates</h2>
              <p className="text-sm text-muted-foreground">
                {isCityAdmin
                  ? 'Inspect platform notification templates and preview sample renderings (read-only).'
                  : 'Manage 18 configurable email templates and inspect locked OTP system templates.'}
              </p>
              <Button asChild size="sm">
                <Link href="/admin/settings/notifications">
                  {isCityAdmin ? 'View Templates' : 'Open Template Manager'}
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {search ? `Search Results (${displayedDefs.length})` : activeMeta?.label}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {search
                      ? 'Matching settings across your permitted categories.'
                      : activeMeta?.description}
                  </p>
                </div>
                {!search && activeCategory === 'integrations' ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/admin/settings/integrations">
                      {isCityAdmin ? 'View Integration Status' : 'Open Connection Tester'}
                    </Link>
                  </Button>
                ) : null}
              </div>

              {!search && activeMeta?.warning ? (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {activeMeta.warning}
                </div>
              ) : null}

              {displayedDefs.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No settings found matching search.
                </p>
              ) : (
                <div className="space-y-3">{displayedDefs.map(renderField)}</div>
              )}

              {editable && displayedDefs.length > 0 ? (
                <div className="flex justify-end gap-2 border-t border-border pt-4">
                  <Button variant="outline" size="sm" onClick={() => setDraft(values)}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={() => submitDraft(false)}>
                    <Save className="mr-1.5 h-4 w-4" /> Save Changes
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </Card>
      </div>

      {/* Critical Setting Confirmation Modal */}
      <Dialog open={Boolean(confirmPayload)} onOpenChange={(o) => !o && setConfirmPayload(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Confirm Critical Changes
            </DialogTitle>
            <DialogDescription>
              These changes impact future transactions, security policy, or billing behavior.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
            {confirmPayload?.weakenedPassword ? (
              <p className="font-semibold text-destructive">
                Warning: Proposed changes weaken the password policy.
              </p>
            ) : null}
            <p className="font-medium text-foreground">Critical keys being updated:</p>
            <ul className="list-disc space-y-1 pl-4 font-mono text-[11px] text-muted-foreground">
              {confirmPayload?.criticalKeys.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmPayload(null)}>
              Cancel
            </Button>
            <Button onClick={() => submitDraft(true)}>Confirm &amp; Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
