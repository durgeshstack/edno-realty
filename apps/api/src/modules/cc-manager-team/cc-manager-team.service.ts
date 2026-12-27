import { withTransaction } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import { getDefaultCcmDateRange } from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import type { CcmScope } from '../cc-manager-dashboard/cc-manager-dashboard.types.js';
import {
  CCM_TEAM_SORT_OPTIONS,
  CCM_TEAM_STATUS_OPTIONS,
  CCM_TEAM_TERMINAL_STATUSES,
} from './cc-manager-team.constants.js';
import {
  ccManagerTeamRepository,
  type CcManagerTeamRepository,
} from './cc-manager-team.repository.js';
import type {
  CcmExecutiveCallsQuery,
  CcmExecutiveFollowupsQuery,
  CcmTeamListQuery,
} from './cc-manager-team.schema.js';
import type {
  CcmExecutiveDetailResponse,
  CcmTeamListResponse,
  CcmTeamSummaryResponse,
} from './cc-manager-team.types.js';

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

function fullName(first: unknown, last: unknown, fallback = 'Executive'): string {
  const s = `${String(first ?? '')} ${String(last ?? '')}`.trim();
  return s || fallback;
}

export class CcManagerTeamService {
  constructor(private readonly repo: CcManagerTeamRepository = ccManagerTeamRepository) {}

  private async assertTeamExecutive(executiveId: number, scope: CcmScope) {
    const exec = await this.repo.findExecutiveRaw(executiveId);
    if (!exec) throw new NotFoundError('Team member not found');
    const scopeCityIds = scope.cityIds && scope.cityIds.length > 0 ? scope.cityIds : [scope.cityId];
    if (
      exec.city_id !== null &&
      exec.city_id !== undefined &&
      !scopeCityIds.includes(Number(exec.city_id))
    ) {
      throw new ForbiddenError('Cannot access executives outside your assigned cities');
    }
    if (
      String(exec.role_slug) !== 'call_center_executive' ||
      Number(exec.manager_id) !== scope.managerId
    ) {
      throw new ForbiddenError('You can only access Call Center Executives in your own team');
    }
    return exec;
  }

  private resolvePeriod(from?: string, to?: string) {
    const def = getDefaultCcmDateRange();
    return {
      from: from || def.from,
      to: to || def.to,
    };
  }

  async listTeam(scope: CcmScope, query: CcmTeamListQuery): Promise<CcmTeamListResponse> {
    const settings = await this.repo.getLeadSettings();
    const period = this.resolvePeriod(query.date_from, query.date_to);
    const { items, total } = await this.repo.listTeamMetrics({
      managerId: scope.managerId,
      cityId: scope.cityId,
      from: period.from,
      to: period.to,
      maxPerExecutive: settings.maxPerExecutive,
      query,
    });

    return {
      data: items,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
      filters: {
        search: query.search ?? null,
        status: query.status,
        date_from: period.from,
        date_to: period.to,
        sort_by: query.sort_by,
        sort_order: query.sort_order,
      },
    };
  }

  async getSummary(scope: CcmScope, from?: string, to?: string): Promise<CcmTeamSummaryResponse> {
    const settings = await this.repo.getLeadSettings();
    const period = this.resolvePeriod(from, to);
    const { items } = await this.repo.listTeamMetrics({
      managerId: scope.managerId,
      cityId: scope.cityId,
      from: period.from,
      to: period.to,
      maxPerExecutive: settings.maxPerExecutive,
      exportAll: true,
    });

    const teamSize = items.length;
    const activeExecs = items.filter((e) => e.status === 'active').length;
    const totalActiveLeads = items.reduce((s, e) => s + e.active_leads, 0);
    const totalCapacity = activeExecs * settings.maxPerExecutive;
    const totalAssigned = items.reduce((s, e) => s + e.leads_assigned_period, 0);
    const totalContacted = items.reduce((s, e) => s + e.contacted_period, 0);
    const totalConverted = items.reduce((s, e) => s + e.converted_period, 0);
    const totalSlaBreached = items.reduce((s, e) => s + e.sla_breached_period, 0);

    return {
      team_size: teamSize,
      active_executives: activeExecs,
      total_active_leads: totalActiveLeads,
      total_capacity: totalCapacity,
      team_capacity_percent:
        totalCapacity > 0 ? Math.min(100, Math.round((totalActiveLeads / totalCapacity) * 100)) : 0,
      period,
      total_leads_assigned: totalAssigned,
      total_contacted: totalContacted,
      total_converted: totalConverted,
      team_conversion_percent:
        totalAssigned > 0 ? Number(((totalConverted / totalAssigned) * 100).toFixed(2)) : 0,
      total_sla_breached: totalSlaBreached,
    };
  }

  getFilters() {
    return {
      statuses: CCM_TEAM_STATUS_OPTIONS,
      sort_options: CCM_TEAM_SORT_OPTIONS,
    };
  }

  async getExecutivesDropdown(scope: CcmScope, excludeId?: number) {
    const settings = await this.repo.getLeadSettings();
    const executives = await this.repo.getExecutivesDropdown(
      scope.managerId,
      scope.cityId,
      settings.maxPerExecutive,
      excludeId,
    );
    return {
      executives,
      total_executives: executives.length,
    };
  }

  async getExecutiveDetail(executiveId: number, scope: CcmScope): Promise<CcmExecutiveDetailResponse> {
    const exec = await this.assertTeamExecutive(executiveId, scope);
    const settings = await this.repo.getLeadSettings();
    const activeLeads = await this.repo.countExecutiveActiveLeads(executiveId, scope.cityId);

    return {
      id: Number(exec.id),
      employee_code: String(exec.employee_code ?? ''),
      first_name: String(exec.first_name ?? ''),
      last_name: String(exec.last_name ?? ''),
      email: String(exec.email ?? ''),
      role: String(exec.role_name ?? 'Call Center Executive'),
      manager: { id: scope.managerId, name: scope.managerName },
      city: { id: scope.cityId, name: scope.cityName },
      status: String(exec.status ?? 'active'),
      last_login_at: exec.last_login_at instanceof Date ? exec.last_login_at.toISOString() : (exec.last_login_at ? String(exec.last_login_at) : null),
      last_login_ip: exec.last_login_ip ? String(exec.last_login_ip) : null,
      joined_at: exec.created_at instanceof Date ? exec.created_at.toISOString() : String(exec.created_at),
      active_leads: activeLeads,
      max_capacity: settings.maxPerExecutive,
      capacity_percent:
        settings.maxPerExecutive > 0
          ? Math.min(100, Math.round((activeLeads / settings.maxPerExecutive) * 100))
          : 0,
      actions_available: {
        can_reassign_all_leads: activeLeads > 0,
        can_view_leads: true,
        can_view_calls: true,
        can_view_followups: true,
        can_edit_profile: false,
        can_deactivate: false,
        can_reset_password: false,
      },
    };
  }

  async getExecutivePerformance(executiveId: number, scope: CcmScope, from?: string, to?: string) {
    await this.assertTeamExecutive(executiveId, scope);
    const settings = await this.repo.getLeadSettings();
    const period = this.resolvePeriod(from, to);
    return this.repo.getExecutivePerformanceData(
      executiveId,
      scope.cityId,
      period.from,
      period.to,
      settings.maxPerExecutive,
    );
  }

  async getExecutiveActivity(executiveId: number, scope: CcmScope) {
    await this.assertTeamExecutive(executiveId, scope);
    const events = await this.repo.getExecutiveActivity(executiveId, scope.cityId);
    return { executive_id: executiveId, events, total: events.length };
  }

  async getExecutiveCalls(executiveId: number, scope: CcmScope, query: CcmExecutiveCallsQuery) {
    await this.assertTeamExecutive(executiveId, scope);
    const { items, total } = await this.repo.listExecutiveCalls(executiveId, scope.cityId, query);
    return {
      data: items,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getExecutiveFollowups(
    executiveId: number,
    scope: CcmScope,
    query: CcmExecutiveFollowupsQuery,
  ) {
    await this.assertTeamExecutive(executiveId, scope);
    const { items, total } = await this.repo.listExecutiveFollowups(executiveId, scope.cityId, query);
    return {
      data: items,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async reassignAllLeads(
    sourceExecutiveId: number,
    input: { target_executive_id: number; reason: string },
    scope: CcmScope,
    meta: AuditMeta,
  ) {
    if (sourceExecutiveId === input.target_executive_id) {
      throw new ConflictError('Cannot reassign to the same executive.');
    }

    const settings = await this.repo.getLeadSettings();

    const result = await withTransaction(async (trx) => {
      const [source, target] = await Promise.all([
        this.repo.findExecutiveRaw(sourceExecutiveId, trx),
        this.repo.findExecutiveRaw(input.target_executive_id, trx),
      ]);

      if (!source) throw new NotFoundError('Source executive not found');
      if (
        Number(source.city_id) !== scope.cityId ||
        Number(source.manager_id) !== scope.managerId ||
        String(source.role_slug) !== 'call_center_executive'
      ) {
        throw new ForbiddenError('Source executive does not belong to your team');
      }

      if (!target) throw new NotFoundError('Target executive not found');
      if (
        Number(target.city_id) !== scope.cityId ||
        Number(target.manager_id) !== scope.managerId ||
        String(target.role_slug) !== 'call_center_executive'
      ) {
        throw new ForbiddenError('Target executive must belong to your own team');
      }
      if (target.status !== 'active') {
        throw new ConflictError('Target executive is not active');
      }

      const activeLeads = await trx('leads')
        .where({ current_assigned_to: sourceExecutiveId, city_id: scope.cityId })
        .whereNull('deleted_at')
        .whereNotIn('status', [...CCM_TEAM_TERMINAL_STATUSES])
        .select('id', 'lead_code', 'status');

      if (activeLeads.length === 0) {
        throw new ValidationError('No active leads to reassign for this executive');
      }

      const leadIds = activeLeads.map((l) => Number(l.id));
      const targetBefore = await this.repo.countExecutiveActiveLeads(input.target_executive_id, scope.cityId, trx);
      const sourceName = fullName(source.first_name, source.last_name);
      const targetName = fullName(target.first_name, target.last_name);
      const actionDeadline = new Date(Date.now() + settings.slaFirstCallMinutes * 60_000);

      await trx('leads')
        .whereIn('id', leadIds)
        .update({ current_assigned_to: input.target_executive_id, updated_at: trx.fn.now() });

      await trx('lead_assignments')
        .whereIn('lead_id', leadIds)
        .whereNull('reassigned_at')
        .update({ reassigned_at: trx.fn.now(), reassign_reason: input.reason });

      await trx('lead_assignments').insert(
        leadIds.map((lid) => ({
          lead_id: lid,
          assigned_to: input.target_executive_id,
          assigned_by: scope.managerId,
          assignment_type: 'bulk_reassignment',
          action_deadline: actionDeadline,
          reassign_reason: input.reason,
        })),
      );

      await trx('lead_status_history').insert(
        activeLeads.map((l) => ({
          lead_id: Number(l.id),
          from_status: String(l.status),
          to_status: String(l.status),
          changed_by: scope.managerId,
          notes: `Bulk reassigned from ${sourceName} to ${targetName}: ${input.reason}`,
        })),
      );

      // Notify BOTH target (aggregated) and source executives (BR-16)
      await trx('notifications').insert([
        {
          user_id: input.target_executive_id,
          recipient_type: 'user',
          recipient_id: input.target_executive_id,
          channel: 'in_app',
          type: 'lead_bulk_assigned',
          title: `${leadIds.length} active leads reassigned to you`,
          message: `${scope.managerName} reassigned ${leadIds.length} active lead(s) from ${sourceName} to you. Reason: ${input.reason}`,
          reference_type: 'user',
          reference_id: sourceExecutiveId,
          data: JSON.stringify({ lead_ids: leadIds, count: leadIds.length, reason: input.reason }),
          is_read: false,
        },
        {
          user_id: sourceExecutiveId,
          recipient_type: 'user',
          recipient_id: sourceExecutiveId,
          channel: 'in_app',
          type: 'lead_bulk_reassigned',
          title: `${leadIds.length} leads reassigned from your queue`,
          message: `${scope.managerName} reassigned ${leadIds.length} active lead(s) to ${targetName}. Reason: ${input.reason}`,
          reference_type: 'user',
          reference_id: input.target_executive_id,
          data: JSON.stringify({ lead_ids: leadIds, count: leadIds.length, reason: input.reason }),
          is_read: false,
        },
      ]);

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'user',
          entity_id: sourceExecutiveId,
          entity_label: sourceName,
          city_id: scope.cityId,
          action: 'bulk_reassign_leads',
          old_value: { executive_id: sourceExecutiveId, lead_count: leadIds.length },
          new_value: {
            target_executive_id: input.target_executive_id,
            lead_ids: leadIds,
            reason: input.reason,
          },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      const newCount = targetBefore + leadIds.length;
      const newPercent =
        settings.maxPerExecutive > 0
          ? Math.round((newCount / settings.maxPerExecutive) * 100)
          : 0;
      const capacityWarning =
        newPercent > 80
          ? `${targetName} is now at ${newCount}/${settings.maxPerExecutive} (${newPercent}%) capacity.`
          : null;

      return {
        reassigned_count: leadIds.length,
        from_executive: { id: sourceExecutiveId, name: sourceName },
        to_executive: { id: input.target_executive_id, name: targetName },
        reason: input.reason,
        target_new_capacity: {
          current: newCount,
          max: settings.maxPerExecutive,
          percent: newPercent,
        },
        capacity_warning: capacityWarning,
        message: `${leadIds.length} lead(s) reassigned to ${targetName}`,
      };
    });

    try {
      await cacheInvalidatePattern(`ccm:dash:${scope.managerId}:*`);
    } catch {
      // Non-fatal
    }

    return result;
  }

  async exportTeamExcel(scope: CcmScope, query: CcmTeamListQuery, meta: AuditMeta) {
    const settings = await this.repo.getLeadSettings();
    const period = this.resolvePeriod(query.date_from, query.date_to);
    const { items } = await this.repo.listTeamMetrics({
      managerId: scope.managerId,
      cityId: scope.cityId,
      from: period.from,
      to: period.to,
      maxPerExecutive: settings.maxPerExecutive,
      query,
      exportAll: true,
    });

    const headers = [
      'Employee Code',
      'Name',
      'Email',
      'Status',
      'Active Leads',
      'Capacity %',
      'Leads Assigned (Period)',
      'Contacted',
      'Converted',
      'Conversion %',
      'SLA Breached',
      'Last Login',
    ];
    const headerRow = `<Row>${headers
      .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
      .join('')}</Row>`;
    const bodyRows = items
      .map((item) => {
        const vals = [
          item.employee_code,
          item.name,
          item.email,
          item.status,
          String(item.active_leads),
          `${item.capacity_percent}%`,
          String(item.leads_assigned_period),
          String(item.contacted_period),
          String(item.converted_period),
          `${item.conversion_percent}%`,
          String(item.sla_breached_period),
          item.last_login_at ? item.last_login_at.slice(0, 16).replace('T', ' ') : 'Never',
        ];
        return `<Row>${vals
          .map((v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`)
          .join('')}</Row>`;
      })
      .join('');

    const xml =
      `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
      `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
      `<Worksheet ss:Name="CC Team"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;

    const buffer = Buffer.from(xml, 'utf-8');
    const safeCity = scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_');
    const today = new Date().toISOString().slice(0, 10);
    const fileName = `CC_Team_${safeCity}_${today}.xlsx`;

    await logAudit({
      user_type: 'user',
      user_id: scope.managerId,
      entity_type: 'report_export',
      entity_id: scope.managerId,
      entity_label: fileName,
      city_id: scope.cityId,
      action: 'export',
      old_value: null,
      new_value: { file_name: fileName, row_count: items.length, period },
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
    });

    return {
      fileName,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
  }
}

export const ccManagerTeamService = new CcManagerTeamService();
