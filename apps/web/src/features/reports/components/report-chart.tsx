'use client';

import * as React from 'react';
import { Card } from '@/components/ui/card';
import type { ReportChartConfig } from '../types';

const PALETTE = [
  'hsl(var(--primary))',
  '#10b981',
  '#f59e0b',
  '#3b82f6',
  '#ec4899',
  '#8b5cf6',
];

function formatCompact(val: number): string {
  if (val >= 10_000_000) return `${(val / 10_000_000).toFixed(2)}Cr`;
  if (val >= 100_000) return `${(val / 100_000).toFixed(1)}L`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  return String(val);
}

/**
 * Pure SVG/CSS chart renderer supporting all 4 Phase 1 chart types:
 * Bar, Line, Pie/Donut, and Funnel — zero external charting dependencies.
 */
export function ReportChart({ config }: { config: ReportChartConfig }): React.JSX.Element {
  const maxVal = Math.max(1, ...config.data.map((d) => d.value));
  const totalVal = Math.max(
    1,
    config.data.reduce((s, d) => s + Math.max(0, d.value), 0),
  );

  if (config.data.length === 0) {
    return (
      <Card className="p-6 text-center text-sm text-muted-foreground">
        No chart data available for selected filters.
      </Card>
    );
  }

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">{config.title}</h3>
        <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] capitalize text-muted-foreground">
          {config.type} chart
        </span>
      </div>

      {config.type === 'funnel' ? (
        <div className="space-y-2.5">
          {config.data.map((item, idx) => {
            const widthPct = Math.max(8, (item.value / maxVal) * 100);
            const pctOfTop = ((item.value / maxVal) * 100).toFixed(1);
            return (
              <div key={`${item.label}-${idx}`} className="flex items-center gap-3">
                <div className="w-28 shrink-0 text-right text-xs font-medium text-foreground">
                  {item.label}
                </div>
                <div className="relative h-8 flex-1 overflow-hidden rounded-md bg-muted/40">
                  <div
                    className="flex h-full items-center justify-end rounded-md pr-2.5 text-[11px] font-semibold text-primary-foreground transition-all"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: PALETTE[idx % PALETTE.length],
                    }}
                  >
                    {item.value.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {pctOfTop}%
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {config.type === 'bar' ? (
        <div className="space-y-3">
          {config.data.map((item, idx) => {
            const widthPct = Math.max(2, (item.value / maxVal) * 100);
            return (
              <div key={`${item.label}-${idx}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{item.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatCompact(item.value)}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-muted/50">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: PALETTE[idx % PALETTE.length],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {config.type === 'line' ? (
        <div className="space-y-2">
          <svg
            viewBox="0 0 400 160"
            className="h-44 w-full overflow-visible"
            role="img"
            aria-label={config.title}
          >
            {[0, 40, 80, 120, 140].map((y) => (
              <line
                key={y}
                x1="20"
                y1={y}
                x2="380"
                y2={y}
                stroke="currentColor"
                className="text-border"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            ))}
            <polyline
              fill="none"
              stroke="hsl(var(--primary))"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={config.data
                .map((d, i) => {
                  const x =
                    config.data.length === 1
                      ? 200
                      : 20 + (i / (config.data.length - 1)) * 360;
                  const y = 135 - (d.value / maxVal) * 115;
                  return `${x},${y}`;
                })
                .join(' ')}
            />
            {config.data.map((d, i) => {
              const x =
                config.data.length === 1
                  ? 200
                  : 20 + (i / (config.data.length - 1)) * 360;
              const y = 135 - (d.value / maxVal) * 115;
              return (
                <g key={`${d.label}-${i}`}>
                  <circle cx={x} cy={y} r="4" fill="hsl(var(--primary))" />
                  <text
                    x={x}
                    y={y - 9}
                    textAnchor="middle"
                    className="fill-foreground text-[10px] font-medium"
                  >
                    {formatCompact(d.value)}
                  </text>
                  <text
                    x={x}
                    y="156"
                    textAnchor="middle"
                    className="fill-muted-foreground text-[10px]"
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : null}

      {config.type === 'pie' ? (
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <svg
            viewBox="0 0 120 120"
            className="h-36 w-36 shrink-0"
            role="img"
            aria-label={config.title}
          >
            {(() => {
              let offset = 0;
              const radius = 42;
              const circumference = 2 * Math.PI * radius;
              return config.data.map((d, idx) => {
                const frac = Math.max(0, d.value) / totalVal;
                const dash = frac * circumference;
                const el = (
                  <circle
                    key={`${d.label}-${idx}`}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="transparent"
                    stroke={PALETTE[idx % PALETTE.length]}
                    strokeWidth="20"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={-offset}
                    transform="rotate(-90 60 60)"
                  />
                );
                offset += dash;
                return el;
              });
            })()}
          </svg>
          <div className="grid flex-1 gap-2 sm:grid-cols-2">
            {config.data.map((d, idx) => (
              <div key={`${d.label}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                  />
                  <span className="text-foreground">{d.label}</span>
                </div>
                <span className="tabular-nums text-muted-foreground">
                  {formatCompact(d.value)} ({((d.value / totalVal) * 100).toFixed(1)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
