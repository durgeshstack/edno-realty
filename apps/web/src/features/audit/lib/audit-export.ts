import { buildAuditExcelFileName, buildAuditSummary } from '@real-estate/shared';
import type { AuditLogItem, LoginHistoryItem } from '../types';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatAuditIST(iso: string): string {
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

function downloadExcelXml(xml: string, fileName: string): number {
  const blob = new Blob([xml], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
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

export function exportAuditLogsExcel(
  rows: readonly AuditLogItem[],
  filtersSummary: string,
  isoDate = '2026-12-21',
): string {
  const fileName = buildAuditExcelFileName('AuditLogs', isoDate);
  const metaRows = [
    `<Row><Cell><Data ss:Type="String">Export</Data></Cell><Cell><Data ss:Type="String">Audit Logs (Phase 1 Excel)</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Filters</Data></Cell><Cell><Data ss:Type="String">${escapeXml(filtersSummary)}</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Rows</Data></Cell><Cell><Data ss:Type="Number">${rows.length}</Data></Cell></Row>`,
    `<Row><Cell><Data ss:Type="String">Generated (IST)</Data></Cell><Cell><Data ss:Type="String">${escapeXml(formatAuditIST(new Date().toISOString()))}</Data></Cell></Row>`,
  ].join('');

  const headers = ['ID', 'Date/Time (IST)', 'User Type', 'User', 'Entity Type', 'Entity', 'Action', 'IP', 'Impersonator', 'Summary'];
  const headerXml = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${h}</Data></Cell>`).join('')}</Row>`;
  const bodyXml = rows
    .map((r) => {
      const summary = buildAuditSummary({
        action: r.action,
        entity_type: r.entity_type,
        old_value: r.old_value,
        new_value: r.new_value,
        impersonator_id: r.impersonator_id,
      });
      const vals = [
        String(r.id),
        formatAuditIST(r.created_at),
        r.user_type,
        r.user_name,
        r.entity_type,
        r.entity_label,
        r.action,
        r.ip_address,
        r.impersonator_name ?? '—',
        summary,
      ];
      return `<Row>${vals.map((v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`).join('')}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Metadata"><Table>${metaRows}</Table></Worksheet>
  <Worksheet ss:Name="Data"><Table>${headerXml}${bodyXml}</Table></Worksheet>
</Workbook>`;

  downloadExcelXml(xml, fileName);
  return fileName;
}

export function exportLoginHistoryExcel(
  rows: readonly LoginHistoryItem[],
  isoDate = '2026-12-21',
): string {
  const fileName = buildAuditExcelFileName('LoginHistory', isoDate);
  const headers = ['ID', 'Date/Time (IST)', 'User Type', 'User', 'Email', 'Status', 'IP', 'Failure Reason'];
  const headerXml = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${h}</Data></Cell>`).join('')}</Row>`;
  const bodyXml = rows
    .map((r) => {
      const vals = [
        String(r.id),
        formatAuditIST(r.created_at),
        r.user_type,
        r.user_name,
        r.user_email,
        r.status,
        r.ip_address,
        r.failure_reason ?? '—',
      ];
      return `<Row>${vals.map((v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`).join('')}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="LoginHistory"><Table>${headerXml}${bodyXml}</Table></Worksheet>
</Workbook>`;

  downloadExcelXml(xml, fileName);
  return fileName;
}
