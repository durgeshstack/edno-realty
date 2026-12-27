import { withTransaction } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { logAudit } from '../audit/audit.service.js';
import type { CcmScope } from '../cc-manager-dashboard/cc-manager-dashboard.types.js';
import {
  CCM_LEAD_FOLLOWUP_OPTIONS,
  CCM_LEAD_SLA_OPTIONS,
  CCM_LEAD_SOURCE_OPTIONS,
  CCM_LEAD_STATUS_DISPLAY,
  CCM_LEADS_ALLOWED_OVERRIDE_STATUSES,
  CCM_LEADS_EXPORT_MAX_ROWS,
  CCM_LEADS_FORBIDDEN_OVERRIDE_STATUSES,
  CCM_LEADS_TRANSFERABLE_STATUSES,
} from './cc-manager-leads.constants.js';
import {
  ccManagerLeadsRepository,
  type CcManagerLeadsRepository,
} from './cc-manager-leads.repository.js';
import type { CcmLeadsListQuery } from './cc-manager-leads.schema.js';
import type { CcmLeadsListResponse } from './cc-manager-leads.types.js';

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

export class CcManagerLeadsService {
  constructor(private readonly repo: CcManagerLeadsRepository = ccManagerLeadsRepository) {}

  private async invalidateDashboardCache(managerId: number) {
    try {
      await cacheInvalidatePattern(`ccm:dash:${managerId}:*`);
    } catch {
      // Non-fatal
    }
  }

  private getScopeCityIds(scope: CcmScope): number[] {
    return scope.cityIds && scope.cityIds.length > 0 ? scope.cityIds : [scope.cityId];
  }

  private async assertLeadAccess(
    leadId: number,
    scope: CcmScope,
    options?: { allowTransferred?: boolean },
  ) {
    const lead = await this.repo.findLeadRaw(leadId);
    if (!lead) throw new NotFoundError('Lead not found');
    const cityIds = this.getScopeCityIds(scope);
    if (!cityIds.includes(Number(lead.city_id))) {
      throw new ForbiddenError('You do not have access to leads outside your assigned cities');
    }

    const teamIds = await this.repo.getTeamExecutiveIds(scope.managerId, scope.cityId);
    const assignedId = lead.current_assigned_to ? Number(lead.current_assigned_to) : null;
    const isCcQueue = String(lead.assignment_queue) === 'call_center';

    if (isCcQueue && (assignedId === null || teamIds.includes(assignedId))) {
      return { lead, teamIds };
    }

    if (options?.allowTransferred && String(lead.assignment_queue) === 'sales') {
      const transferredByMgr = await this.repo.hasManagerTransferredLead(leadId, scope.managerId);
      if (transferredByMgr) {
        return { lead, teamIds };
      }
    }

    throw new ForbiddenError('You do not have access to this lead');
  }

  private async assertTargetTeamExecutive(execId: number, scope: CcmScope, trx = undefined as never) {
    const target = await this.repo.findExecutive(execId, trx);
    if (!target || target.status !== 'active') {
      throw new ValidationError('Selected executive is not active');
    }
    if (String(target.role_slug) !== 'call_center_executive') {
      throw new ValidationError('Leads can only be assigned to Call Center Executives');
    }
    if (Number(target.manager_id) !== scope.managerId) {
      throw new ForbiddenError('You can only assign leads to executives in your own team');
    }
    return target;
  }

  async listLeads(scope: CcmScope, query: CcmLeadsListQuery): Promise<CcmLeadsListResponse> {
    const teamIds = await this.repo.getTeamExecutiveIds(scope.managerId, scope.cityId);
    const { items, total, kpis } = await this.repo.listScopedLeads({
      cityId: scope.cityId,
      managerId: scope.managerId,
      teamIds,
      query,
    });
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    return {
      data: items,
      kpis,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: totalPages,
      },
      filters: {
        search: query.search,
        status: query.status,
        assignment: query.assignment,
        assigned_to: query.assigned_to,
        sla: query.sla,
        followup_due: query.followup_due,
        source: query.source,
        project_id: query.project_id,
        date_from: query.date_from,
        date_to: query.date_to,
        sort_by: query.sort_by,
        sort_order: query.sort_order,
      },
    };
  }

  async getFilterOptions(scope: CcmScope) {
    const projects = await this.repo.getFilterProjects(scope.cityId);
    return {
      statuses: CCM_LEADS_ALLOWED_OVERRIDE_STATUSES.map((value) => ({
        value,
        label: CCM_LEAD_STATUS_DISPLAY[value] ?? value,
      })),
      override_statuses: CCM_LEADS_ALLOWED_OVERRIDE_STATUSES.map((value) => ({
        value,
        label: CCM_LEAD_STATUS_DISPLAY[value] ?? value,
      })),
      sources: CCM_LEAD_SOURCE_OPTIONS,
      sla_options: CCM_LEAD_SLA_OPTIONS,
      followup_options: CCM_LEAD_FOLLOWUP_OPTIONS,
      projects,
    };
  }

  async getTeamExecutives(scope: CcmScope) {
    const settings = await this.repo.getLeadSettings();
    const executives = await this.repo.getTeamExecutivesWithCapacity(
      scope.managerId,
      scope.cityId,
      settings.maxPerExecutive,
    );
    return {
      executives,
      total_executives: executives.length,
    };
  }

  async getLeadDetail(leadId: number, scope: CcmScope) {
    await this.assertLeadAccess(leadId, scope, { allowTransferred: true });
    const detail = await this.repo.getLeadDetail(leadId);
    if (!detail) throw new NotFoundError('Lead not found');
    return detail;
  }

  async getLeadCalls(leadId: number, scope: CcmScope) {
    await this.assertLeadAccess(leadId, scope, { allowTransferred: true });
    const calls = await this.repo.getLeadCalls(leadId);
    return { lead_id: leadId, total: calls.length, calls };
  }

  async getLeadFollowups(leadId: number, scope: CcmScope) {
    await this.assertLeadAccess(leadId, scope, { allowTransferred: true });
    const followups = await this.repo.getLeadFollowups(leadId);
    return { lead_id: leadId, total: followups.length, followups };
  }

  async getLeadTimeline(leadId: number, scope: CcmScope) {
    await this.assertLeadAccess(leadId, scope, { allowTransferred: true });
    const events = await this.repo.getLeadTimeline(leadId);
    return { lead_id: leadId, events };
  }

  async assignLead(
    leadId: number,
    input: { assigned_to: number; reason?: string },
    scope: CcmScope,
    meta: AuditMeta,
  ) {
    const settings = await this.repo.getLeadSettings();
    const result = await withTransaction(async (trx) => {
      const lead = await this.repo.findLeadRaw(leadId, trx);
      if (!lead) throw new NotFoundError('Lead not found');
      if (Number(lead.city_id) !== scope.cityId) {
        throw new ForbiddenError('Cannot assign leads outside your assigned city');
      }
      if (String(lead.assignment_queue) !== 'call_center') {
        throw new ForbiddenError('Only call center queue leads can be assigned');
      }
      if (lead.current_assigned_to !== null) {
        throw new ConflictError('Lead is already assigned. Use Reassign instead.');
      }

      const target = await this.assertTargetTeamExecutive(input.assigned_to, scope, trx as never);
      const currentActive = await this.repo.countExecutiveActiveLeads(Number(target.id), trx);
      const targetName = fullName(target.first_name, target.last_name);

      if (currentActive >= settings.maxPerExecutive) {
        throw new ConflictError(
          `${targetName} is at max capacity (${currentActive}/${settings.maxPerExecutive}). Reassign or free up capacity.`,
        );
      }

      const actionDeadline = new Date(Date.now() + settings.slaFirstCallMinutes * 60_000);
      const reasonText = input.reason?.trim() || 'Assigned by Call Center Manager';
      const nextStatus = String(lead.status) === 'new' ? 'assigned' : String(lead.status);

      await trx('leads').where({ id: leadId }).update({
        current_assigned_to: Number(target.id),
        status: nextStatus,
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: Number(target.id),
        assigned_by: scope.managerId,
        assignment_type: 'manual',
        action_deadline: actionDeadline,
        reassign_reason: reasonText,
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: String(lead.status),
        to_status: nextStatus,
        changed_by: scope.managerId,
        notes: `Assigned to ${targetName}: ${reasonText}`,
      });

      await trx('notifications').insert({
        user_id: Number(target.id),
        recipient_type: 'user',
        recipient_id: Number(target.id),
        channel: 'in_app',
        type: 'lead_assigned',
        title: `Lead ${String(lead.lead_code)} assigned to you`,
        message: `${scope.managerName} assigned lead ${String(lead.lead_code)} to you.`,
        reference_type: 'lead',
        reference_id: leadId,
        data: JSON.stringify({ lead_id: leadId, lead_code: String(lead.lead_code), reason: reasonText }),
        is_read: false,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'assign',
          old_value: { current_assigned_to: null, status: String(lead.status) },
          new_value: { current_assigned_to: Number(target.id), status: nextStatus, reason: reasonText },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        assigned_to: { id: Number(target.id), name: targetName },
        action_deadline: actionDeadline.toISOString(),
        message: `Lead assigned to ${targetName}`,
      };
    });

    await this.invalidateDashboardCache(scope.managerId);
    return result;
  }

  async reassignLead(
    leadId: number,
    input: { assigned_to: number; reason: string },
    scope: CcmScope,
    meta: AuditMeta,
  ) {
    const settings = await this.repo.getLeadSettings();
    const result = await withTransaction(async (trx) => {
      const lead = await this.repo.findLeadRaw(leadId, trx);
      if (!lead) throw new NotFoundError('Lead not found');
      if (Number(lead.city_id) !== scope.cityId) {
        throw new ForbiddenError('Cannot reassign leads outside your assigned city');
      }
      if (String(lead.assignment_queue) !== 'call_center') {
        throw new ForbiddenError('Only call center queue leads can be reassigned');
      }
      if (!lead.current_assigned_to) {
        throw new ConflictError('Lead is currently unassigned. Use Assign instead.');
      }

      const prevExecId = Number(lead.current_assigned_to);
      if (prevExecId === input.assigned_to) {
        throw new ValidationError('Select a different executive to reassign this lead');
      }

      const teamIds = await this.repo.getTeamExecutiveIds(scope.managerId, scope.cityId);
      if (!teamIds.includes(prevExecId)) {
        throw new ForbiddenError('Cannot reassign leads belonging to another manager team');
      }

      const [prevExec, newExec] = await Promise.all([
        this.repo.findExecutive(prevExecId, trx),
        this.assertTargetTeamExecutive(input.assigned_to, scope, trx as never),
      ]);

      const newExecName = fullName(newExec.first_name, newExec.last_name);
      const prevExecName = prevExec ? fullName(prevExec.first_name, prevExec.last_name) : 'Previous Executive';
      const activeCount = await this.repo.countExecutiveActiveLeads(Number(newExec.id), trx);
      if (activeCount >= settings.maxPerExecutive) {
        throw new ConflictError(
          `${newExecName} is at max capacity (${activeCount}/${settings.maxPerExecutive}). Reassign or free up capacity.`,
        );
      }

      const reassignedAt = new Date();
      await trx('leads').where({ id: leadId }).update({
        current_assigned_to: Number(newExec.id),
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments')
        .where({ lead_id: leadId })
        .whereNull('reassigned_at')
        .update({ reassigned_at: reassignedAt, reassign_reason: input.reason });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: Number(newExec.id),
        assigned_by: scope.managerId,
        assignment_type: 'manager_reassign',
        action_deadline: new Date(Date.now() + settings.slaFirstCallMinutes * 60_000),
        reassign_reason: input.reason,
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: String(lead.status),
        to_status: String(lead.status),
        changed_by: scope.managerId,
        notes: `Reassigned from ${prevExecName} to ${newExecName}: ${input.reason}`,
      });

      // Notify BOTH executives (BR-23)
      await trx('notifications').insert([
        {
          user_id: prevExecId,
          recipient_type: 'user',
          recipient_id: prevExecId,
          channel: 'in_app',
          type: 'lead_reassigned',
          title: `Lead ${String(lead.lead_code)} reassigned`,
          message: `Lead ${String(lead.lead_code)} was reassigned to ${newExecName}. Reason: ${input.reason}`,
          reference_type: 'lead',
          reference_id: leadId,
          data: JSON.stringify({ lead_id: leadId, lead_code: String(lead.lead_code) }),
          is_read: false,
        },
        {
          user_id: Number(newExec.id),
          recipient_type: 'user',
          recipient_id: Number(newExec.id),
          channel: 'in_app',
          type: 'lead_assigned',
          title: `Lead ${String(lead.lead_code)} assigned to you`,
          message: `${scope.managerName} reassigned lead ${String(lead.lead_code)} from ${prevExecName} to you. Reason: ${input.reason}`,
          reference_type: 'lead',
          reference_id: leadId,
          data: JSON.stringify({ lead_id: leadId, lead_code: String(lead.lead_code) }),
          is_read: false,
        },
      ]);

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'reassign',
          old_value: { current_assigned_to: prevExecId },
          new_value: { current_assigned_to: Number(newExec.id), reason: input.reason },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        from_executive: { id: prevExecId, name: prevExecName },
        to_executive: { id: Number(newExec.id), name: newExecName },
        reason: input.reason,
        reassigned_at: reassignedAt.toISOString(),
        message: `Lead reassigned to ${newExecName}`,
      };
    });

    await this.invalidateDashboardCache(scope.managerId);
    return result;
  }

  async bulkAssign(
    input: { lead_ids: number[]; assigned_to: number; reason?: string },
    scope: CcmScope,
    meta: AuditMeta,
  ) {
    const uniqueIds = Array.from(new Set(input.lead_ids));
    const settings = await this.repo.getLeadSettings();

    const result = await withTransaction(async (trx) => {
      const target = await this.assertTargetTeamExecutive(input.assigned_to, scope, trx as never);
      const targetName = fullName(target.first_name, target.last_name);
      const currentActive = await this.repo.countExecutiveActiveLeads(Number(target.id), trx);
      const availableSlots = Math.max(0, settings.maxPerExecutive - currentActive);

      if (availableSlots <= 0) {
        throw new ConflictError(
          `${targetName} is at max capacity (${currentActive}/${settings.maxPerExecutive}).`,
        );
      }

      const leads = await trx('leads')
        .whereIn('id', uniqueIds)
        .whereNull('deleted_at')
        .select('id', 'lead_code', 'city_id', 'assignment_queue', 'current_assigned_to', 'status');

      const leadMap = new Map<number, (typeof leads)[number]>();
      for (const l of leads) leadMap.set(Number(l.id), l);

      const assignedIds: number[] = [];
      const skipped: Array<{ lead_id: number; reason: string }> = [];
      const actionDeadline = new Date(Date.now() + settings.slaFirstCallMinutes * 60_000);
      const reasonText = input.reason?.trim() || 'Bulk assigned by Call Center Manager';

      for (const lid of uniqueIds) {
        const lead = leadMap.get(lid);
        if (!lead) {
          skipped.push({ lead_id: lid, reason: 'not_found' });
          continue;
        }
        if (Number(lead.city_id) !== scope.cityId || String(lead.assignment_queue) !== 'call_center') {
          skipped.push({ lead_id: lid, reason: 'out_of_scope' });
          continue;
        }
        if (lead.current_assigned_to !== null) {
          skipped.push({ lead_id: lid, reason: 'already_assigned' });
          continue;
        }
        if (assignedIds.length >= availableSlots) {
          skipped.push({ lead_id: lid, reason: 'capacity_limit' });
          continue;
        }

        const nextStatus = String(lead.status) === 'new' ? 'assigned' : String(lead.status);
        await trx('leads').where({ id: lid }).update({
          current_assigned_to: Number(target.id),
          status: nextStatus,
          updated_at: trx.fn.now(),
        });

        await trx('lead_assignments').insert({
          lead_id: lid,
          assigned_to: Number(target.id),
          assigned_by: scope.managerId,
          assignment_type: 'manual',
          action_deadline: actionDeadline,
          reassign_reason: reasonText,
        });

        await trx('lead_status_history').insert({
          lead_id: lid,
          from_status: String(lead.status),
          to_status: nextStatus,
          changed_by: scope.managerId,
          notes: `Bulk assigned to ${targetName}: ${reasonText}`,
        });

        assignedIds.push(lid);
      }

      if (assignedIds.length > 0) {
        // Single aggregated notification (CCM-02 §7.3)
        await trx('notifications').insert({
          user_id: Number(target.id),
          recipient_type: 'user',
          recipient_id: Number(target.id),
          channel: 'in_app',
          type: 'lead_bulk_assigned',
          title: `${assignedIds.length} lead${assignedIds.length === 1 ? '' : 's'} assigned to you`,
          message: `${scope.managerName} bulk assigned ${assignedIds.length} lead(s) to you.`,
          reference_type: 'lead',
          reference_id: assignedIds[0]!,
          data: JSON.stringify({ lead_ids: assignedIds, count: assignedIds.length, reason: reasonText }),
          is_read: false,
        });

        await logAudit(
          {
            user_type: 'user',
            user_id: scope.managerId,
            entity_type: 'lead',
            entity_id: assignedIds[0]!,
            entity_label: `BULK:${assignedIds.length}`,
            city_id: scope.cityId,
            action: 'bulk_assign',
            old_value: { lead_ids: assignedIds },
            new_value: { assigned_to: Number(target.id), count: assignedIds.length, skipped },
            ip_address: meta.ipAddress,
            user_agent: meta.userAgent,
          },
          trx,
        );
      }

      const message =
        skipped.length > 0
          ? `${assignedIds.length} lead(s) assigned. ${skipped.length} skipped.`
          : `${assignedIds.length} lead(s) assigned to ${targetName}`;

      return {
        assigned_count: assignedIds.length,
        skipped,
        lead_ids: assignedIds,
        assigned_to: { id: Number(target.id), name: targetName },
        message,
      };
    });

    await this.invalidateDashboardCache(scope.managerId);
    return result;
  }

  async overrideStatus(
    leadId: number,
    input: { status: string; reason: string },
    scope: CcmScope,
    meta: AuditMeta,
  ) {
    if (CCM_LEADS_FORBIDDEN_OVERRIDE_STATUSES.has(input.status)) {
      throw new ValidationError(
        `Status "${input.status}" cannot be set manually by Call Center Manager`,
      );
    }

    await this.assertLeadAccess(leadId, scope);
    const result = await withTransaction(async (trx) => {
      const lead = await this.repo.findLeadRaw(leadId, trx);
      if (!lead) throw new NotFoundError('Lead not found');

      const fromStatus = String(lead.status);
      const changedAt = new Date();

      await trx('leads').where({ id: leadId }).update({
        status: input.status,
        updated_at: trx.fn.now(),
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: fromStatus,
        to_status: input.status,
        changed_by: scope.managerId,
        notes: `Manager override: ${input.reason}`,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'status_change',
          old_value: { status: fromStatus },
          new_value: { status: input.status, reason: input.reason },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        from_status: fromStatus,
        to_status: input.status,
        reason: input.reason,
        changed_at: changedAt.toISOString(),
        message: 'Status updated',
      };
    });

    await this.invalidateDashboardCache(scope.managerId);
    return result;
  }

  async transferToSales(
    leadId: number,
    input: { reason: string; notes?: string },
    scope: CcmScope,
    meta: AuditMeta,
  ) {
    await this.assertLeadAccess(leadId, scope);
    const result = await withTransaction(async (trx) => {
      const lead = await this.repo.findLeadRaw(leadId, trx);
      if (!lead) throw new NotFoundError('Lead not found');
      if (String(lead.assignment_queue) !== 'call_center') {
        throw new ConflictError('Lead is already outside the Call Center queue');
      }
      if (!CCM_LEADS_TRANSFERABLE_STATUSES.has(String(lead.status))) {
        throw new ValidationError(
          'Only leads in First Call Completed, Interested, or Follow-up status can be transferred to Sales',
        );
      }

      const prevAssignee = lead.current_assigned_to ? Number(lead.current_assigned_to) : null;
      await trx('leads').where({ id: leadId }).update({
        assignment_queue: 'sales',
        current_assigned_to: null,
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments')
        .where({ lead_id: leadId })
        .whereNull('reassigned_at')
        .update({ reassigned_at: trx.fn.now(), reassign_reason: `Transferred to Sales: ${input.reason}` });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: scope.managerId,
        assigned_by: scope.managerId,
        assignment_type: 'transfer_to_sales',
        reassign_reason: input.notes ? `${input.reason} | Notes: ${input.notes}` : input.reason,
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: String(lead.status),
        to_status: String(lead.status),
        changed_by: scope.managerId,
        notes: `Transferred to Sales queue: ${input.reason}${input.notes ? ` (${input.notes})` : ''}`,
      });

      // Notify Sales Manager + City Admin (BR-24)
      const recipients = await this.repo.findCityUsersByRole(
        scope.cityId,
        ['sales_manager', 'city_admin'],
        trx,
      );
      if (recipients.length > 0) {
        await trx('notifications').insert(
          recipients.map((rec) => ({
            user_id: rec.id,
            recipient_type: 'user',
            recipient_id: rec.id,
            channel: 'in_app',
            type: 'lead_transferred_to_sales',
            title: `Lead ${String(lead.lead_code)} transferred to Sales`,
            message: `${scope.managerName} handed off ${String(lead.lead_code)} to the Sales queue. Reason: ${input.reason}`,
            reference_type: 'lead',
            reference_id: leadId,
            data: JSON.stringify({ lead_id: leadId, lead_code: String(lead.lead_code), notes: input.notes ?? null }),
            is_read: false,
          })),
        );
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'transfer_to_sales',
          old_value: { assignment_queue: 'call_center', current_assigned_to: prevAssignee },
          new_value: { assignment_queue: 'sales', current_assigned_to: null, reason: input.reason, notes: input.notes ?? null },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        assignment_queue: 'sales',
        message: 'Lead transferred to Sales team',
      };
    });

    await this.invalidateDashboardCache(scope.managerId);
    return result;
  }

  async escalateLead(
    leadId: number,
    input: { reason: string },
    scope: CcmScope,
    meta: AuditMeta,
  ) {
    await this.assertLeadAccess(leadId, scope);
    const result = await withTransaction(async (trx) => {
      const lead = await this.repo.findLeadRaw(leadId, trx);
      if (!lead) throw new NotFoundError('Lead not found');

      const cityAdmins = await this.repo.findCityUsersByRole(scope.cityId, ['city_admin'], trx);
      const primaryAdminId = cityAdmins[0]?.id ?? null;

      const latest = await trx('lead_assignments')
        .where({ lead_id: leadId })
        .orderBy('created_at', 'desc')
        .select('id')
        .first();

      if (latest) {
        await trx('lead_assignments').where({ id: latest.id }).update({
          escalated_at: trx.fn.now(),
          escalated_to: primaryAdminId,
        });
      } else {
        await trx('lead_assignments').insert({
          lead_id: leadId,
          assigned_to: scope.managerId,
          assigned_by: scope.managerId,
          assignment_type: 'escalation',
          escalated_at: trx.fn.now(),
          escalated_to: primaryAdminId,
          reassign_reason: input.reason,
        });
      }

      if (cityAdmins.length > 0) {
        await trx('notifications').insert(
          cityAdmins.map((admin) => ({
            user_id: admin.id,
            recipient_type: 'user',
            recipient_id: admin.id,
            channel: 'in_app',
            type: 'lead_escalated',
            title: `Lead ${String(lead.lead_code)} escalated`,
            message: `${scope.managerName} escalated ${String(lead.lead_code)}: ${input.reason}`,
            reference_type: 'lead',
            reference_id: leadId,
            data: JSON.stringify({ lead_id: leadId, lead_code: String(lead.lead_code), reason: input.reason }),
            is_read: false,
          })),
        );
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: scope.managerId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: scope.cityId,
          action: 'escalate',
          old_value: null,
          new_value: { escalated_to: primaryAdminId, reason: input.reason },
          ip_address: meta.ipAddress,
          user_agent: meta.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        escalated_to: 'City Admin',
        message: 'Lead escalated to City Admin',
      };
    });

    await this.invalidateDashboardCache(scope.managerId);
    return result;
  }

  async exportLeadsExcel(scope: CcmScope, query: CcmLeadsListQuery, meta: AuditMeta) {
    const teamIds = await this.repo.getTeamExecutiveIds(scope.managerId, scope.cityId);
    const { items } = await this.repo.listScopedLeads({
      cityId: scope.cityId,
      managerId: scope.managerId,
      teamIds,
      query,
      exportAll: true,
      maxExportRows: CCM_LEADS_EXPORT_MAX_ROWS,
    });

    const headers = [
      'Lead Code',
      'Customer',
      'Mobile',
      'Project',
      'Source',
      'Status',
      'Assigned To',
      'SLA',
      'Follow-up Due',
      'Created At',
    ];
    const headerRow = `<Row>${headers
      .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
      .join('')}</Row>`;
    const bodyRows = items
      .map((item) => {
        const vals = [
          item.lead_code,
          item.customer.name,
          item.customer.mobile,
          item.project?.name ?? '',
          item.source,
          item.status_display,
          item.assigned_to?.name ?? 'Unassigned',
          item.sla.status,
          item.next_followup_at ? item.next_followup_at.slice(0, 16).replace('T', ' ') : '—',
          item.created_at.slice(0, 16).replace('T', ' '),
        ];
        return `<Row>${vals
          .map((v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`)
          .join('')}</Row>`;
      })
      .join('');

    const xml =
      `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
      `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
      `<Worksheet ss:Name="CC Leads"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;

    const buffer = Buffer.from(xml, 'utf-8');
    const safeCity = scope.cityName.replace(/[^A-Za-z0-9_-]/g, '_');
    const today = new Date().toISOString().slice(0, 10);
    const fileName = `Leads_CC_${safeCity}_${today}.xlsx`;

    await logAudit({
      user_type: 'user',
      user_id: scope.managerId,
      entity_type: 'report_export',
      entity_id: scope.managerId,
      entity_label: fileName,
      city_id: scope.cityId,
      action: 'export',
      old_value: null,
      new_value: { file_name: fileName, row_count: items.length, filters: query },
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

export const ccManagerLeadsService = new CcManagerLeadsService();
