'use client';

import * as React from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FIELD_ERROR_CLASS, FIELD_INVALID_BORDER_CLASS } from '@/lib/form-errors';
import { cn } from '@/lib/utils';

export const MAX_KEY_HIGHLIGHTS = 8;

const QUICK_SUGGESTIONS = [
  '5 km away from Metro',
  'Near to Mall',
  '2 km from Hospital',
  'Near International School',
];

interface KeyHighlightsEditorProps {
  value: string[];
  onChange: (next: string[]) => void;
  error?: string | null;
  maxItems?: number;
}

export function KeyHighlightsEditor({
  value,
  onChange,
  error,
  maxItems = MAX_KEY_HIGHLIGHTS,
}: KeyHighlightsEditorProps): React.JSX.Element {
  const [draft, setDraft] = React.useState('');

  const addPoint = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (value.length >= maxItems) return;
    if (value.some((v) => v.toLowerCase() === trimmed.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...value, trimmed]);
    setDraft('');
  };

  const removePoint = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx));
  };

  const remainingSuggestions = QUICK_SUGGESTIONS.filter(
    (s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()),
  );

  const atLimit = value.length >= maxItems;

  return (
    <div className="space-y-2" data-field="key_highlights">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="key-highlight-input" className="text-xs font-semibold">
          Key Highlights (Optional)
        </Label>
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {value.length} / {maxItems}
        </span>
      </div>

      <div className="flex gap-2">
        <Input
          id="key-highlight-input"
          value={draft}
          disabled={atLimit}
          maxLength={120}
          aria-invalid={Boolean(error)}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addPoint(draft);
            }
          }}
          placeholder={
            atLimit
              ? `Maximum ${maxItems} points added`
              : 'e.g. 5 km away from Metro, Near to Mall'
          }
          className={cn('h-9 flex-1 text-xs', error && FIELD_INVALID_BORDER_CLASS)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={atLimit || !draft.trim()}
          onClick={() => addPoint(draft)}
          className="h-9 shrink-0 gap-1 px-3 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>

      {!atLimit && remainingSuggestions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {remainingSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addPoint(s)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-muted/40 px-2.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
            >
              <Plus className="h-2.5 w-2.5" />
              {s}
            </button>
          ))}
        </div>
      ) : null}

      {value.length > 0 ? (
        <ul className="space-y-1.5 pt-1">
          {value.map((point, idx) => (
            <li
              key={`${point}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-1.5 text-xs text-foreground"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                <span className="truncate">{point}</span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${point}`}
                onClick={() => removePoint(idx)}
                className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <p className={FIELD_ERROR_CLASS}>{error}</p> : null}
    </div>
  );
}
