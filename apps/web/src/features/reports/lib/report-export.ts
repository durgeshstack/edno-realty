import type { ReportExportFormat } from '@real-estate/shared';
import type { ReportDataPayload, ReportFilterState } from '../types';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeHtml(value: string): string {
  return escapeXml(value);
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace(/\.00$/, '');
}

export function formatISTDateTime(iso: string): string {
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export function formatCellValue(
  value: string | number | null | undefined,
  format?: 'text' | 'number' | 'currency' | 'percent' | 'date' | 'status',
): string {
  if (value === null || value === undefined || value === '') return '—';
  if (format === 'currency' && typeof value === 'number') return formatINR(value);
  if (format === 'number' && typeof value === 'number') return value.toLocaleString('en-IN');
  if (format === 'percent' && typeof value === 'number') return `${value.toFixed(2)}%`;
  if (format === 'status' && typeof value === 'string') return value.replace(/_/g, ' ');
  return String(value);
}

/**
 * Generates multi-sheet Excel XML (Sheet 1: Summary, Sheet 2: Data, Sheet 3: Chart Data)
 * matching RESPONSIBILITY-14 §8.4 without adding unauthorized dependencies.
 */
export function buildExcelExportBlob(
  payload: ReportDataPayload,
  filters: ReportFilterState,
): Blob {
  const sheetSummaryRows = [
    `<Row><Cell><Data ss:Type="String">Company</Data></Cell><Cell><Data ss:Type="String">Edno Realty Platform</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Report</Data></Cell><Cell><Data ss:Type="String">${escapeXml(payload.report_name)}</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Date Range</Data></Cell><Cell><Data ss:Type="String">${escapeXml(`${filters.from} to ${filters.to}`)}</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Generated (IST)</Data></Cell><Cell><Data ss:Type="String">${escapeXml(formatISTDateTime(payload.generated_at))}</Data></Cell></Row>`,
    `<Row></Row>`,
    ...payload.summary.map(
      (s) =>
        `<Row><Cell><Data ss:Type="String">${escapeXml(s.label)}</Data></Cell><Cell><Data ss:Type="String">${escapeXml(s.value)}</Data></Cell></Row>`,
    ),
  ].join('');

  const dataHeader = `<Row>${payload.columns
    .map((c) => `<Cell><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`)
    .join('')}</Row>`;
  const dataBody = payload.rows
    .map(
      (row) =>
        `<Row>${payload.columns
          .map((c) => {
            const raw = row[c.key];
            if (typeof raw === 'number' && c.format !== 'currency' && c.format !== 'percent') {
              return `<Cell><Data ss:Type="Number">${raw}</Data></Cell>`;
            }
            return `<Cell><Data ss:Type="String">${escapeXml(formatCellValue(raw, c.format))}</Data></Cell>`;
          })
          .join('')}</Row>`,
    )
    .join('');

  const chartSheet =
    payload.charts.length > 0
      ? `<Worksheet ss:Name="ChartData"><Table>${payload.charts
          .map(
            (ch) =>
              `<Row><Cell><Data ss:Type="String">${escapeXml(ch.title)}</Data></Cell></Row>` +
              `<Row><Cell><Data ss:Type="String">Label</Data></Cell><Cell><Data ss:Type="String">${escapeXml(ch.value_label)}</Data></Cell></Row>` +
              ch.data
                .map(
                  (d) =>
                    `<Row><Cell><Data ss:Type="String">${escapeXml(d.label)}</Data></Cell><Cell><Data ss:Type="Number">${d.value}</Data></Cell></Row>`,
                )
                .join(''),
          )
          .join('')}</Table></Worksheet>`
      : '';

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Summary"><Table>${sheetSummaryRows}</Table></Worksheet>
  <Worksheet ss:Name="Data"><Table>${dataHeader}${dataBody}</Table></Worksheet>
  ${chartSheet}
</Workbook>`;

  return new Blob([xml], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/**
 * Generates a print-ready HTML/PDF export document with company header, applied filters,
 * summary cards, tabular data, and IST timestamp.
 */
export function buildPdfExportBlob(
  payload: ReportDataPayload,
  filters: ReportFilterState,
): Blob {
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(payload.report_name)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .meta { color: #4b5563; font-size: 12px; margin-bottom: 16px; }
    .summary { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 20px; }
    .card { border: 1px solid #d1d5db; border-radius: 6px; padding: 10px 14px; min-width: 140px; }
    .card .lbl { font-size: 11px; color: #6b7280; }
    .card .val { font-size: 16px; font-weight: bold; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; }
  </style>
</head>
<body>
  <h1>Edno Realty — ${escapeHtml(payload.report_name)}</h1>
  <div class="meta">Date Range: ${escapeHtml(filters.from)} to ${escapeHtml(filters.to)} · Generated: ${escapeHtml(formatISTDateTime(payload.generated_at))}</div>
  <div class="summary">${payload.summary
    .map(
      (s) =>
        `<div class="card"><div class="lbl">${escapeHtml(s.label)}</div><div class="val">${escapeHtml(s.value)}</div></div>`,
    )
    .join('')}</div>
  <table>
    <thead><tr>${payload.columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${payload.rows
      .map(
        (r) =>
          `<tr>${payload.columns
            .map((c) => `<td>${escapeHtml(formatCellValue(r[c.key], c.format))}</td>`)
            .join('')}</tr>`,
      )
      .join('')}</tbody>
  </table>
</body>
</html>`;

  return new Blob([html], { type: 'application/pdf' });
}

export function triggerDownload(
  payload: ReportDataPayload,
  filters: ReportFilterState,
  format: ReportExportFormat,
  fileName: string,
): number {
  const blob =
    format === 'excel'
      ? buildExcelExportBlob(payload, filters)
      : buildPdfExportBlob(payload, filters);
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
  return blob.size;
}
