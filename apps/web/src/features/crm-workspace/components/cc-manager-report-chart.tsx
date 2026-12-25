'use client';

import * as React from 'react';
import type { CcmReportChart } from '../api/cc-manager-reports.api';

const PIE_COLORS = ['#B8925A', '#10B981', '#0EA5E9', '#F59E0B', '#64748B', '#EF4444'];

export function CcmReportChart({ chart }: { chart: CcmReportChart }) {
  if (!chart.data || chart.data.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-muted-foreground">
        No chart data for the selected filters.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...chart.data.map((d) => Math.max(d.value, d.secondaryValue ?? 0)),
  );

  if (chart.type === 'funnel') {
    const base = Math.max(1, chart.data[0]?.value ?? 1);
    return (
      <div className="space-y-3 py-2">
        {chart.data.map((pt, idx) => {
          const widthPct = Math.max(pt.value > 0 ? 6 : 0, (pt.value / base) * 100);
          return (
            <div key={pt.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">{pt.label}</span>
                <span className="font-mono font-bold tabular-nums text-muted-foreground">
                  {pt.value} ({((pt.value / base) * 100).toFixed(1)}%)
                </span>
              </div>
              <div className="h-7 w-full overflow-hidden rounded-lg bg-portal-surface-low">
                <div
                  className="flex h-full items-center justify-end rounded-lg px-2 text-[10px] font-bold text-slate-950 transition-all"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (chart.type === 'pie') {
    const total = Math.max(
      1,
      chart.data.reduce((sum, d) => sum + d.value, 0),
    );
    let offset = 0;
    const segments = chart.data.map((d, idx) => {
      const pct = (d.value / total) * 100;
      const start = offset;
      offset += pct;
      return { ...d, pct, start, end: offset, color: PIE_COLORS[idx % PIE_COLORS.length]! };
    });
    const gradient = segments
      .map((s) => `${s.color} ${s.start.toFixed(2)}% ${s.end.toFixed(2)}%`)
      .join(', ');

    return (
      <div className="flex flex-col items-center gap-6 py-4 sm:flex-row sm:justify-center">
        <div
          className="relative h-44 w-44 shrink-0 rounded-full"
          style={{ background: `conic-gradient(${gradient})` }}
          role="img"
          aria-label={chart.label}
        >
          <div className="absolute inset-7 flex flex-col items-center justify-center rounded-full bg-card">
            <span className="text-xl font-bold tabular-nums text-foreground">
              {chart.data.reduce((s, d) => s + d.value, 0)}
            </span>
            <span className="text-[10px] uppercase text-muted-foreground">Total</span>
          </div>
        </div>
        <div className="grid gap-2 text-xs">
          {segments.map((s) => (
            <div key={s.label} className="flex items-center gap-2.5">
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: s.color }} />
              <span className="capitalize font-medium text-foreground">{s.label}</span>
              <span className="ml-auto font-mono font-bold tabular-nums text-muted-foreground">
                {s.value} ({s.pct.toFixed(1)}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (chart.type === 'line') {
    const w = 640;
    const h = 220;
    const padX = 36;
    const padY = 24;
    const innerW = w - padX * 2;
    const innerH = h - padY * 2;
    const step = chart.data.length > 1 ? innerW / (chart.data.length - 1) : 0;

    const toPoints = (getter: (d: (typeof chart.data)[number]) => number) =>
      chart.data
        .map((d, i) => {
          const x = chart.data.length === 1 ? padX + innerW / 2 : padX + i * step;
          const y = padY + innerH - (getter(d) / maxVal) * innerH;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');

    const primaryPoints = toPoints((d) => d.value);
    const hasSecondary = chart.data.some((d) => d.secondaryValue !== undefined);
    const secondaryPoints = hasSecondary ? toPoints((d) => d.secondaryValue ?? 0) : '';

    return (
      <div className="space-y-2 py-2">
        <div className="flex flex-wrap gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span className="h-2.5 w-2.5 rounded-full bg-gold" /> {chart.label}
          </span>
          {hasSecondary && chart.secondaryLabel ? (
            <span className="inline-flex items-center gap-1.5 text-foreground">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-verified" /> {chart.secondaryLabel}
            </span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${w} ${h}`} className="h-56 w-full min-w-[360px]" role="img" aria-label={chart.label}>
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padY + innerH - frac * innerH;
              return (
                <g key={frac}>
                  <line x1={padX} y1={y} x2={w - padX} y2={y} className="stroke-border" strokeDasharray="3 3" />
                  <text x={padX - 6} y={y + 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
                    {Math.round(maxVal * frac)}
                  </text>
                </g>
              );
            })}
            <polyline fill="none" stroke="#B8925A" strokeWidth="2.5" points={primaryPoints} />
            {hasSecondary ? (
              <polyline fill="none" stroke="#10B981" strokeWidth="2.5" points={secondaryPoints} />
            ) : null}
            {chart.data.map((d, i) => {
              const x = chart.data.length === 1 ? padX + innerW / 2 : padX + i * step;
              const y = padY + innerH - (d.value / maxVal) * innerH;
              return <circle key={d.label} cx={x} cy={y} r="3.5" fill="#B8925A" />;
            })}
            {chart.data
              .filter((_, i) => chart.data.length <= 8 || i === 0 || i === chart.data.length - 1 || i % Math.ceil(chart.data.length / 6) === 0)
              .map((d) => {
                const idx = chart.data.indexOf(d);
                const x = chart.data.length === 1 ? padX + innerW / 2 : padX + idx * step;
                return (
                  <text key={`lbl-${d.label}`} x={x} y={h - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
                    {d.label.slice(5)}
                  </text>
                );
              })}
          </svg>
        </div>
      </div>
    );
  }

  // Bar chart
  return (
    <div className="space-y-3 py-2">
      <div className="flex flex-wrap gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5 text-foreground">
          <span className="h-2.5 w-2.5 rounded-sm bg-gold" /> {chart.label}
        </span>
        {chart.secondaryLabel ? (
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-verified" /> {chart.secondaryLabel}
          </span>
        ) : null}
      </div>
      <div className="space-y-3">
        {chart.data.map((pt) => (
          <div key={pt.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-medium text-foreground">{pt.label}</span>
              <span className="font-mono font-bold tabular-nums text-muted-foreground">
                {pt.value}
                {pt.secondaryValue !== undefined ? ` / ${pt.secondaryValue}` : ''}
              </span>
            </div>
            <div className="space-y-1">
              <div className="h-3 overflow-hidden rounded bg-portal-surface-low">
                <div
                  className="h-full rounded bg-gold transition-all"
                  style={{ width: `${Math.max(pt.value > 0 ? 3 : 0, (pt.value / maxVal) * 100)}%` }}
                />
              </div>
              {pt.secondaryValue !== undefined ? (
                <div className="h-2 overflow-hidden rounded bg-portal-surface-low">
                  <div
                    className="h-full rounded bg-emerald-verified transition-all"
                    style={{
                      width: `${Math.max(pt.secondaryValue > 0 ? 3 : 0, (pt.secondaryValue / maxVal) * 100)}%`,
                    }}
                  />
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
