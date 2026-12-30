'use client';

import * as React from 'react';
import { Check, Plus, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  AMENITIES_CATALOG,
  parseAmenitiesList,
} from './amenities-catalog';

interface AmenitiesPickerProps {
  value: string[];
  onChange: (next: string[]) => void;
  label?: string;
}

export function AmenitiesPicker({
  value,
  onChange,
  label = 'Project Amenities',
}: AmenitiesPickerProps) {
  const [customText, setCustomText] = React.useState('');
  const selectedLower = React.useMemo(
    () => new Set(value.map((v) => v.trim().toLowerCase())),
    [value],
  );

  const toggleAmenity = (name: string) => {
    const key = name.trim().toLowerCase();
    if (selectedLower.has(key)) {
      onChange(value.filter((v) => v.trim().toLowerCase() !== key));
    } else {
      onChange([...value, name]);
    }
  };

  const handleAddCustom = () => {
    const additions = parseAmenitiesList(customText);
    if (additions.length === 0) return;
    const next = [...value];
    for (const item of additions) {
      if (!selectedLower.has(item.toLowerCase())) {
        next.push(item);
      }
    }
    onChange(next);
    setCustomText('');
  };

  const customSelected = value.filter(
    (v) => !AMENITIES_CATALOG.some((p) => p.name.toLowerCase() === v.trim().toLowerCase()),
  );

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface-low/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label className="text-sm font-semibold">{label}</Label>
          <p className="text-xs text-muted-foreground">
            Click cards to select amenities shown on the property page.
          </p>
        </div>
        <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-gold-tint-foreground">
          {value.length} Selected
        </span>
      </div>

      {/* Icon Card Grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {AMENITIES_CATALOG.map((preset) => {
          const Icon = preset.icon;
          const isSelected = selectedLower.has(preset.name.toLowerCase());
          return (
            <button
              key={preset.name}
              type="button"
              onClick={() => toggleAmenity(preset.name)}
              className={cn(
                'relative flex flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-3 text-center transition-all duration-150',
                isSelected
                  ? 'border-gold bg-gold-tint/70 text-foreground shadow-sm ring-1 ring-gold/40'
                  : 'border-border bg-card text-muted-foreground hover:border-gold/50 hover:text-foreground',
              )}
            >
              {preset.isTop ? (
                <span
                  title="Top Amenity"
                  className="absolute top-1.5 left-1.5 inline-flex h-4 w-4 items-center justify-center rounded-sm bg-gold-bronze text-white"
                >
                  <Star className="h-2.5 w-2.5 fill-current" />
                </span>
              ) : null}
              {isSelected ? (
                <span className="absolute top-1.5 right-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="h-2.5 w-2.5" />
                </span>
              ) : null}
              <Icon
                className={cn(
                  'h-5 w-5',
                  isSelected ? 'text-gold-bronze' : 'text-foreground/70',
                )}
              />
              <span className="line-clamp-2 text-[11px] font-medium leading-tight">
                {preset.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Optional Custom Amenity Chips */}
      {customSelected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {customSelected.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold-tint/60 px-2.5 py-1 text-[11px] font-medium text-foreground"
            >
              {item}
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => toggleAmenity(item)}
                className="rounded-full p-0.5 hover:bg-black/10"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {/* Add Custom Amenity */}
      <div className="flex gap-2 pt-1">
        <Input
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom();
            }
          }}
          placeholder="Add custom amenity (e.g. Helipad, Golf Course)..."
          className="h-8 bg-card text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 shrink-0"
          onClick={handleAddCustom}
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>
    </div>
  );
}
