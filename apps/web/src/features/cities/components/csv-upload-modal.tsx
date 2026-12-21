'use client';

import * as React from 'react';
import { AlertCircle, CheckCircle2, Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  CSV_TEMPLATE_CONTENT,
  MAX_CSV_ROWS,
  validateCitiesCsv,
} from '../data/mock-cities-data';
import type { CityRecord, CsvValidRow, CsvValidationResult } from '../types';

interface CsvUploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingCities: CityRecord[];
  onConfirm: (rows: CsvValidRow[]) => { created: number } | Promise<{ created: number }>;
}

export function CsvUploadModal({
  open,
  onOpenChange,
  existingCities,
  onConfirm,
}: CsvUploadModalProps) {
  const [step, setStep] = React.useState<'upload' | 'preview'>('upload');
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [rawText, setRawText] = React.useState('');
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [preview, setPreview] = React.useState<CsvValidationResult | null>(null);
  const [createValidOnly, setCreateValidOnly] = React.useState(true);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (open) {
      setStep('upload');
      setFileName(null);
      setRawText('');
      setParseError(null);
      setPreview(null);
      setCreateValidOnly(true);
    }
  }, [open]);

  const handleDownloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cities_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setParseError(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      setRawText(text);
    } catch {
      setParseError('Could not read the selected file.');
    }
  };

  const handleValidate = () => {
    if (!rawText.trim()) {
      setParseError('Please upload a CSV file first.');
      return;
    }
    const result = validateCitiesCsv(rawText, existingCities);
    if ('error' in result) {
      setParseError(result.error);
      return;
    }
    setParseError(null);
    setPreview(result);
    setStep('preview');
  };

  const handleConfirm = async () => {
    if (!preview || preview.valid_rows.length === 0) return;
    await onConfirm(preview.valid_rows);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={step === 'preview' ? 'sm:max-w-2xl' : 'sm:max-w-md'}>
        <DialogHeader>
          <DialogTitle>
            {step === 'upload' ? 'Upload Cities CSV' : 'Preview CSV Data'}
          </DialogTitle>
          <DialogDescription>
            {step === 'upload'
              ? `Two-step import: validate rows first, then confirm. Max ${MAX_CSV_ROWS} rows.`
              : 'Review valid and invalid rows before confirming import.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'upload' ? (
          <div className="space-y-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={handleDownloadTemplate}
            >
              <Download className="h-4 w-4" />
              Download Template
            </Button>

            <div
              className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-muted/20 p-6 text-center transition-colors hover:border-primary/50"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFileSelected(e.dataTransfer.files[0]);
              }}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Upload className="h-5 w-5" />
              </span>
              <div className="space-y-1 text-sm">
                <p className="font-medium text-foreground">
                  {fileName ?? 'Drag & drop CSV file here'}
                </p>
                <p className="text-xs text-muted-foreground">Format: state_code,city_name,status</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose File
              </Button>
            </div>

            {parseError ? (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{parseError}</span>
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={handleValidate} disabled={!rawText.trim()}>
                Validate
              </Button>
            </DialogFooter>
          </div>
        ) : preview ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl border border-border bg-muted/40 p-2.5">
                <p className="text-muted-foreground">Total Rows</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums">{preview.summary.total_rows}</p>
              </div>
              <div className="rounded-xl border border-success/30 bg-success/10 p-2.5">
                <p className="text-success">Valid</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-success">
                  {preview.summary.valid}
                </p>
              </div>
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-2.5">
                <p className="text-destructive">Invalid</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-destructive">
                  {preview.summary.invalid}
                </p>
              </div>
            </div>

            {preview.valid_rows.length > 0 ? (
              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Valid Rows ({preview.valid_rows.length})
                </p>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Code</th>
                        <th className="px-3 py-2">City</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {preview.valid_rows.map((row) => (
                        <tr key={row.row_number}>
                          <td className="px-3 py-1.5 tabular-nums text-muted-foreground">
                            {row.row_number}
                          </td>
                          <td className="px-3 py-1.5 font-medium">{row.state_code}</td>
                          <td className="px-3 py-1.5">{row.city_name}</td>
                          <td className="px-3 py-1.5 capitalize">{row.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {preview.invalid_rows.length > 0 ? (
              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-destructive">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Invalid Rows ({preview.invalid_rows.length})
                </p>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-destructive/30">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-destructive/20 bg-destructive/5 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Code</th>
                        <th className="px-3 py-2">City</th>
                        <th className="px-3 py-2">Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {preview.invalid_rows.map((row) => (
                        <tr key={row.row_number}>
                          <td className="px-3 py-1.5 tabular-nums text-muted-foreground">
                            {row.row_number}
                          </td>
                          <td className="px-3 py-1.5 font-medium">{row.state_code}</td>
                          <td className="px-3 py-1.5">{row.city_name}</td>
                          <td className="px-3 py-1.5 text-destructive">{row.error}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {preview.valid_rows.length > 0 && preview.invalid_rows.length > 0 ? (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="create-valid-only"
                  checked={createValidOnly}
                  onCheckedChange={(checked) => setCreateValidOnly(Boolean(checked))}
                />
                <Label htmlFor="create-valid-only" className="text-xs font-normal">
                  Create only valid rows ({preview.valid_rows.length})
                </Label>
              </div>
            ) : null}

            {preview.valid_rows.length === 0 ? (
              <p className="text-center text-xs font-medium text-destructive">
                No valid rows to create. Fix errors and upload again.
              </p>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStep('upload')}>
                Back
              </Button>
              <Button
                type="button"
                disabled={
                  preview.valid_rows.length === 0 ||
                  (preview.invalid_rows.length > 0 && !createValidOnly)
                }
                onClick={handleConfirm}
              >
                Create {preview.valid_rows.length} Cities
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
