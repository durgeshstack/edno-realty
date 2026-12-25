import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { getRedisClient } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import { validateCcmDateRange } from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import type { CcmScope } from '../cc-manager-dashboard/cc-manager-dashboard.types.js';
import {
  CCM_REPORT_CATALOG,
  CCM_REPORT_CATEGORIES,
  CCM_REPORTS_EXPORT_MAX_ROWS,
  type CcmReportMeta,
} from './cc-manager-reports.constants.js';
import {
  ccManagerReportsRepository,
  type CcManagerReportsRepository,
  type ReportDataBundle,
} from './cc-manager-reports.repository.js';
import type { CcmReportQuery } from './cc-manager-reports.schema.js';
import type { CcmReportResponse } from './cc-manager-reports.types.js';

interface AuditMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function findReportMeta(codeOrSlug: string): CcmReportMeta {
  const normalized = codeOrSlug.trim().toLowerCase();
  const found = CCM_REPORT_CATALOG.find(
    (r) => r.code.toLowerCase() === normalized || r.slug.toLowerCase() === normalized,
  );
  if (!found) {
    throw new NotFoundError(`Report "${codeOrSlug}" not found or not permitted`);
  }
  return found;
}

export class CcManagerReportsService {
  constructor(private readonly repo: CcManagerReportsRepository = ccManagerReportsRepository) {}

  getCatalog() {
    return {
      categories: CCM_REPORT_CATEGORIES.map((cat) => ({
        category: cat.category,
        label: cat.label,
        reports: CCM_REPORT_CATALOG.filter((r) => r.category === cat.category).map((r) => ({
          code: r.code,
          slug: r.slug,
          name: r.name,
          description: r.description,
          url: `/crm/cc-manager/reports/${r.slug}`,
          supports_chart: r.supports_chart,
          chart_type: r.chart_type,
          requires_executive: r.requires_executive,
          supports_export: ['excel'],
        })),
      })),
    };
  }

  async getFilters(scope: CcmScope) {
    const [executives, projects] = await Promise.all([
      this.repo.getTeamExecutives(scope.managerId, scope.cityId),
      this.repo.getCityProjects(scope.cityId),
    ]);
    return {
      executives,
      projects,
      statuses: [
        { value: 'new', label: 'New' },
        { value: 'assigned', label: 'Assigned' },
        { value: 'first_call_completed', label: 'First Call Completed' },
        { value: 'interested', label: 'Interested' },
        { value: 'follow_up', label: 'Follow-up' },
        { value: 'site_visit_scheduled', label: 'Site Visit Scheduled' },
        { value: 'site_visit_completed', label: 'Site Visit Completed' },
        { value: 'booking_completed', label: 'Booking Completed' },
        { value: 'booking_verified', label: 'Booking Verified' },
        { value: 'lost', label: 'Lost' },
        { value: 'not_interested', label: 'Not Interested' },
        { value: 'invalid', label: 'Invalid' },
      ],
      sources: [
        { value: 'partner', label: 'Partner' },
        { value: 'customer_portal', label: 'Customer Portal' },
        { value: 'company_customer', label: 'Company' },
        { value: 'marketing', label: 'Marketing' },
        { value: 'walk_in', label: 'Walk-in' },
      ],
      sla_options: [
        { value: 'breached', label: 'Breached' },
        { value: 'at_risk', label: 'At Risk' },
        { value: 'on_track', label: 'On Track' },
      ],
      followup_options: [
        { value: 'overdue', label: 'Overdue' },
        { value: 'today', label: 'Today' },
        { value: 'upcoming', label: 'Upcoming' },
        { value: 'none', label: 'No Follow-up' },
      ],
    };
  }

  private async validateScopeFilters(
    scope: CcmScope,
    meta: CcmReportMeta,
    query: CcmReportQuery,
  ) {
    const [executives, projects] = await Promise.all([
      this.repo.getTeamExecutives(scope.managerId, scope.cityId),
      this.repo.getCityProjects(scope.cityId),
    ]);

    if (query.executive_id && !executives.some((e) => e.id === query.executive_id)) {
      throw new ForbiddenError('Selected executive does not belong to your team');
    }
    if (query.project_id && !projects.some((p) => p.id === query.project_id)) {
      throw new ForbiddenError('Selected project does not belong to your city');
    }

    const selectedExec = query.executive_id
      ? executives.find((e) => e.id === query.executive_id) ?? null
      : meta.requires_executive
        ? executives[0] ?? null
        : null;

    return { executives, projects, selectedExec };
  }

  private async executeReport(
    meta: CcmReportMeta,
    scope: CcmScope,
    from: string,
    to: string,
    query: CcmReportQuery,
    executives: Array<{ id: number; employee_code: string; name: string }>,
    selectedExec: { id: number; employee_code: string; name: string } | null,
  ): Promise<ReportDataBundle> {
    const teamIds = executives.map((e) => e.id);
    const maxCap = await this.repo.getLeadMaxCapacity();

    switch (meta.code) {
      case 'CC_LEAD_FUNNEL':
        return this.repo.buildLeadFunnel(scope.cityId, teamIds, from, to, query);
      case 'CC_LEAD_SOURCE':
        return this.repo.buildLeadSource(scope.cityId, teamIds, from, to, query);
      case 'CC_LEAD_DETAIL':
        return this.repo.buildLeadDetail(scope.cityId, teamIds, from, to, query);
      case 'CC_TEAM_PERFORMANCE':
        return this.repo.buildTeamPerformance(scope.managerId, scope.cityId, from, to, maxCap);
      case 'CC_EXECUTIVE_PERFORMANCE':
        if (!selectedExec) {
          return {
            summary: [{ key: 'team', label: 'Executive', value: 'None assigned' }],
            chart: { type: 'line', label: 'Leads', data: [] },
            columns: [{ key: 'period', label: 'Date', sortable: true }],
            rows: [],
          };
        }
        return this.repo.buildExecutivePerformance(scope.cityId, selectedExec, from, to, maxCap);
      case 'CC_DAILY_ACTIVITY':
        return this.repo.buildDailyActivity(scope.cityId, teamIds, from, to, query.executive_id);
      case 'CC_SLA_BREACH':
        return this.repo.buildSlaBreach(scope.cityId, teamIds, from, to, query);
      case 'CC_FOLLOWUP_COMPLIANCE':
        return this.repo.buildFollowupCompliance(scope.cityId, teamIds, from, to, query);
      case 'CC_CALL_ACTIVITY':
        return this.repo.buildCallActivity(scope.cityId, teamIds, from, to, query);
      case 'CC_CONVERSION_ANALYSIS':
        return this.repo.buildConversionAnalysis(scope.managerId, scope.cityId, from, to, query.executive_id);
    }
  }

  async getReport(
    codeOrSlug: string,
    scope: CcmScope,
    query: CcmReportQuery,
  ): Promise<CcmReportResponse> {
    const meta = findReportMeta(codeOrSlug);
    const { from, to } = validateCcmDateRange(query.from, query.to);
    const { executives, selectedExec } = await this.validateScopeFilters(scope, meta, query);

    const cacheKey = `ccm:rpt:${scope.managerId}:${scope.cityId}:${meta.code}:${from}:${to}:${query.executive_id ?? 'all'}:${query.project_id ?? 'all'}:${query.status}:${query.source}:${query.sla}:${query.followup_due}:${query.search ?? ''}`;

    let bundle: ReportDataBundle | null = null;
    let source: 'cache' | 'live' = 'live';

    if (meta.cache_ttl_seconds > 0 && !query.bypass_cache) {
      try {
        const cached = await getRedisClient().get(cacheKey);
        if (cached) {
          bundle = JSON.parse(cached) as ReportDataBundle;
          source = 'cache';
        }
      } catch {
        // Fallback to live DB
      }
    }

    if (!bundle) {
      bundle = await this.executeReport(meta, scope, from, to, query, executives, selectedExec);
      if (meta.cache_ttl_seconds > 0) {
        try {
          await getRedisClient().set(cacheKey, JSON.stringify(bundle), 'EX', meta.cache_ttl_seconds);
        } catch {
          // Non-fatal
        }
      }
    }

    const sortedRows = [...bundle.rows];
    if (query.sort_by) {
      const key = query.sort_by;
      const dir = query.sort_order === 'asc' ? 1 : -1;
      sortedRows.sort((a, b) => {
        const av = a[key];
        const bv = b[key];
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
      });
    }

    const total = sortedRows.length;
    const start = (query.page - 1) * query.limit;
    const pagedRows = sortedRows.slice(start, start + query.limit);

    return {
      report_code: meta.code,
      report_slug: meta.slug,
      report_name: meta.name,
      report_description: meta.description,
      scope: {
        city: { id: scope.cityId, name: scope.cityName },
        team_size: executives.length,
      },
      filters: {
        from,
        to,
        executive_id: selectedExec?.id ?? query.executive_id ?? null,
        project_id: query.project_id ?? null,
        status: query.status,
        source: query.source,
        sla: query.sla,
        followup_due: query.followup_due,
        search: query.search ?? null,
      },
      summary: bundle.summary,
      chart: bundle.chart,
      table: {
        columns: bundle.columns,
        rows: pagedRows,
      },
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
      generated_at: new Date().toISOString(),
      cache: {
        source,
        ttl_seconds: meta.cache_ttl_seconds,
      },
    };
  }

  async exportReportExcel(
    codeOrSlug: string,
    scope: CcmScope,
    query: CcmReportQuery,
    auditMeta: AuditMeta,
  ) {
    if (query.format && query.format.toLowerCase() !== 'excel') {
      throw new ValidationError('Only Excel export (format=excel) is supported.');
    }

    const meta = findReportMeta(codeOrSlug);
    const { from, to } = validateCcmDateRange(query.from, query.to);
    const { executives, selectedExec } = await this.validateScopeFilters(scope, meta, query);
    const bundle = await this.executeReport(meta, scope, from, to, query, executives, selectedExec);

    if (bundle.rows.length > CCM_REPORTS_EXPORT_MAX_ROWS) {
      throw new ValidationError(
        `Export exceeds maximum allowed limit of ${CCM_REPORTS_EXPORT_MAX_ROWS.toLocaleString()} rows.`,
      );
    }

    const summarySheet = `<Worksheet ss:Name="Summary"><Table>${[
      `<Row><Cell><Data ss:Type="String">Report</Data></Cell><Cell><Data ss:Type="String">${escapeXml(meta.name)}</Data></Cell></Row>`,
      `<Row><Cell><Data ss:Type="String">City</Data></Cell><Cell><Data ss:Type="String">${escapeXml(scope.cityName)}</Data></Cell></Row>`,
      `<Row><Cell><Data ss:Type="String">Date Range</Data></Cell><Cell><Data ss:Type="String">${escapeXml(`${from} to ${to}`)}</Data></Cell></Row>`,
      `<Row><Cell><Data ss:Type="String">Timezone / Currency</Data></Cell><Cell><Data ss:Type="String">IST / INR</Data></Cell></Row>`,
      ...bundle.summary.map(
        (s) =>
          `<Row><Cell><Data ss:Type="String">${escapeXml(s.label)}</Data></Cell><Cell><Data ss:Type="String">${escapeXml(String(s.value))}</Data></Cell></Row>`,
      ),
    ].join('')}</Table></Worksheet>`;

    const headerRow = `<Row>${bundle.columns
      .map((c) => `<Cell><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`)
      .join('')}</Row>`;
    const bodyRows = bundle.rows
      .map(
        (row) =>
          `<Row>${bundle.columns
            .map((c) => {
              const val = row[c.key];
              const isNum = typeof val === 'number' && Number.isFinite(val);
              return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(
                val === null || val === undefined ? '' : String(val),
              )}</Data></Cell>`;
            })
            .join('')}</Row>`,
      )
      .join('');
    const dataSheet = `<Worksheet ss:Name="Data"><Table>${headerRow}${bodyRows}</Table></Worksheet>`;

    const chartSheet = bundle.chart
      ? `<Worksheet ss:Name="Chart Data"><Table><Row><Cell><Data ss:Type="String">Label</Data></Cell><Cell><Data ss:Type="String">${escapeXml(bundle.chart.label)}</Data></Cell></Row>${bundle.chart.data
          .map(
            (pt) =>
              `<Row><Cell><Data ss:Type="String">${escapeXml(pt.label)}</Data></Cell><Cell><Data ss:Type="Number">${pt.value}</Data></Cell></Row>`,
          )
          .join('')}</Table></Worksheet>`
      : '';

    const xml =
      `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
      `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
      `${summarySheet}${dataSheet}${chartSheet}</Workbook>`;

    const buffer = Buffer.from(xml, 'utf-8');
    const safeCity = scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_');
    const today = new Date().toISOString().slice(0, 10);
    const fileName = `${meta.code}_${safeCity}_${today}.xlsx`;

    // Log to report_export_history and audit_logs (BR-13)
    await db('report_export_history')
      .insert({
        report_code: meta.code,
        user_id: scope.managerId,
        export_format: 'excel',
        filters: JSON.stringify({ from, to, executive_id: query.executive_id ?? null, project_id: query.project_id ?? null }),
        row_count: bundle.rows.length,
        file_name: fileName,
        file_size_bytes: buffer.byteLength,
        status: 'completed',
      })
      .catch(() => undefined);

    await logAudit({
      user_type: 'user',
      user_id: scope.managerId,
      entity_type: 'report_export',
      entity_id: scope.managerId,
      entity_label: fileName,
      city_id: scope.cityId,
      action: 'export',
      old_value: null,
      new_value: { report_code: meta.code, file_name: fileName, row_count: bundle.rows.length },
      ip_address: auditMeta.ipAddress,
      user_agent: auditMeta.userAgent,
    });

    return {
      fileName,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
  }
}

export const ccManagerReportsService = new CcManagerReportsService();
