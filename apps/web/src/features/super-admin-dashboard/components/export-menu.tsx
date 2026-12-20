'use client';

import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type ExportScope = 'dashboard' | 'city-performance' | 'top-partners';
export type ExportFormat = 'pdf' | 'excel';

interface ExportMenuProps {
  onExport: (scope: ExportScope, format: ExportFormat) => void;
  scope?: ExportScope;
  compact?: boolean;
}

/**
 * Reusable Export dropdown matching RESPONSIBILITY-02 §10:
 * - Full menu in top bar (Full Dashboard, City Performance, Top Partners × PDF/Excel)
 * - Compact per-widget icon menu for table/chart widgets
 */
export function ExportMenu({ onExport, scope, compact = false }: ExportMenuProps) {
  if (compact && scope) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-full"
            aria-label={`Export ${scope}`}
          >
            <Download className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onClick={() => onExport(scope, 'pdf')}>
            <FileText className="mr-2 h-4 w-4" />
            Export PDF
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onExport(scope, 'excel')}>
            <FileSpreadsheet className="mr-2 h-4 w-4" />
            Export Excel
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5">
          <Download className="h-3.5 w-3.5" />
          <span>Export</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Full Dashboard
        </DropdownMenuLabel>
        <DropdownMenuItem onClick={() => onExport('dashboard', 'pdf')}>
          <FileText className="mr-2 h-4 w-4" />
          Full Dashboard (PDF)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onExport('dashboard', 'excel')}>
          <FileSpreadsheet className="mr-2 h-4 w-4" />
          Full Dashboard (Excel)
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          City Performance
        </DropdownMenuLabel>
        <DropdownMenuItem onClick={() => onExport('city-performance', 'pdf')}>
          <FileText className="mr-2 h-4 w-4" />
          City Performance (PDF)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onExport('city-performance', 'excel')}>
          <FileSpreadsheet className="mr-2 h-4 w-4" />
          City Performance (Excel)
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Top Partners
        </DropdownMenuLabel>
        <DropdownMenuItem onClick={() => onExport('top-partners', 'pdf')}>
          <FileText className="mr-2 h-4 w-4" />
          Top Partners (PDF)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onExport('top-partners', 'excel')}>
          <FileSpreadsheet className="mr-2 h-4 w-4" />
          Top Partners (Excel)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
