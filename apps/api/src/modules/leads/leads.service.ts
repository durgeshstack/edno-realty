import {
  LEAD_MANUAL_BLOCKED_STATUSES,
  LEAD_TERMINAL_STATUSES,
  type LeadAssignResponse,
  type LeadCityRef,
  type LeadCommunicationsResponse,
  type LeadDetailRecord,
  type LeadDuplicateQueueResponse,
  type LeadDuplicateResolveResponse,
  type LeadDuplicateStatus,
  type LeadListItem,
  type LeadListResponse,
  type LeadSiteVisitsResponse,
  type LeadStatsResponse,
  type LeadStatus,
  type LeadStatusChangeResponse,
  type LeadTimelineResponse,
  type LeadTransferResponse,
} from '@real-estate/shared';
import type {
  AssignLeadInput,
  ChangeLeadStatusInput,
  LeadDuplicateQueueQueryInput,
  LeadListQueryInput,
  LeadTimelineQueryInput,
  ResolveLeadDuplicateInput,
  TransferLeadInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { logAudit } from '../audit/audit.service.js';
import {
  ALL_ASSIGNABLE_LEAD_ROLES,
  QUEUE_ALLOWED_ROLES,
  ROLE_TO_QUEUE,
} from './leads.constants.js';
import { leadsRepository, type LeadsRepository } from './leads.repository.js';
import type { LeadActor, LeadRowRaw } from './leads.types.js';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function toIso(val: unknown): string {
  return new Date(String(val)).toISOString();
}

function mapLeadRow(row: LeadRowRaw): LeadListItem {
  return {
    id: Number(row.id),
    lead_code: String(row.lead_code),
    customer: {
      id: Number(row.customer_id),
      customer_code: row.customer_code ? String(row.customer_code) : null,
      name: String(row.customer_name),
      mobile: String(row.customer_mobile),
      email: row.customer_email ? String(row.customer_email) : null,
    },
    project: row.project_id
      ? {
          id: Number(row.project_id),
          project_code: row.project_code ? String(row.project_code) : null,
          name: String(row.project_name),
        }
      : null,
    source: String(row.source),
    source_partner: row.source_partner_id
      ? {
          id: Number(row.source_partner_id),
          partner_code: row.partner_code ? String(row.partner_code) : null,
          name: String(row.partner_name),
          referral_code: row.source_referral_code ? String(row.source_referral_code) : null,
        }
      : null,
    attribution_type: String(row.attribution_type ?? 'company'),
    attribution_locked_until: row.attribution_locked_until ? toIso(row.attribution_locked_until) : null,
    status: String(row.status) as LeadStatus,
    assignment_queue: row.assignment_queue ? String(row.assignment_queue) : null,
    current_assigned_to: row.current_assigned_to
      ? {
          id: Number(row.current_assigned_to),
          employee_code: row.assigned_employee_code ? String(row.assigned_employee_code) : null,
          name: `${String(row.assigned_first_name ?? '')} ${String(row.assigned_last_name ?? '')}`.trim(),
          role: String(row.assigned_role_name ?? row.assigned_role_slug ?? 'Employee'),
          role_slug: row.assigned_role_slug ? String(row.assigned_role_slug) : undefined,
        }
      : null,
    duplicate_status: String(row.duplicate_status ?? 'none'),
    sla_breached: Boolean(row.sla_breached),
    created_at: toIso(row.created_at),
    updated_at: toIso(row.updated_at),
  };
}

function buildLeadsExcelXml(rows: LeadListItem[], cityName: string): Buffer {
  const headers = [
    'Lead Code',
    'Customer Name',
    'Mobile',
    'Project',
    'Source',
    'Partner',
    'Status',
    'Assigned To',
    'SLA Breached',
    'Created At',
    'Updated At',
  ];
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const dataXml = rows
    .map((lead) => {
      const cells = [
        lead.lead_code,
        lead.customer.name,
        lead.customer.mobile,
        lead.project?.name ?? '—',
        lead.source,
        lead.source_partner?.name ?? '—',
        lead.status,
        lead.current_assigned_to?.name ?? 'Unassigned',
        lead.sla_breached ? 'Yes' : 'No',
        lead.created_at,
        lead.updated_at,
      ]
        .map((c) => `<Cell><Data ss:Type="String">${escapeXml(String(c))}</Data></Cell>`)
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="${escapeXml(`Leads ${cityName}`)}"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;

  return Buffer.from(xml, 'utf8');
}

function isTerminalStatus(status: string): boolean {
  return (LEAD_TERMINAL_STATUSES as readonly string[]).includes(status);
}

export class LeadsService {
  constructor(private readonly repo: LeadsRepository = leadsRepository) {}

  private async resolveCityScope(actorId: number): Promise<LeadCityRef> {
    const city = await this.repo.getCityAdminScope(actorId);
    if (!city) {
      throw new ForbiddenError('City Admin must be assigned to an active city');
    }
    return city;
  }

  async list(actorId: number, query: LeadListQueryInput): Promise<LeadListResponse> {
    const city = await this.resolveCityScope(actorId);
    const [{ rows, total }, options] = await Promise.all([
      this.repo.listLeads(city.id, query),
      this.repo.getFilterOptions(city.id),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      data: rows.map(mapLeadRow),
      city,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: totalPages,
      },
      filters: {
        status: query.status,
        source: query.source,
        show_terminal: query.show_terminal,
      },
      options,
    };
  }

  async getById(actorId: number, leadId: number): Promise<LeadDetailRecord> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getLeadDetailRaw(city.id, leadId);
    if (!row) {
      throw new NotFoundError('Lead not found in your city');
    }

    const [booking, followups, siteVisits, communications, timelineEvents] = await Promise.all([
      this.repo.getLeadBookingSummary(leadId),
      this.repo.getLeadFollowups(leadId),
      this.repo.getLeadSiteVisits(leadId),
      this.repo.getLeadCommunications(leadId),
      this.repo.getLeadTimelineEvents(leadId, row),
    ]);

    const completedVisits = siteVisits.filter((v) => v.status === 'completed').length;
    const scheduledVisits = siteVisits.filter((v) => v.status === 'scheduled').length;
    const lastVisit = siteVisits[0]?.scheduled_date ?? null;

    const callCount = communications.filter((c) => c.channel === 'call').length;
    const smsCount = communications.filter((c) => c.channel === 'sms').length;
    const whatsappCount = communications.filter((c) => c.channel === 'whatsapp').length;
    const emailCount = communications.filter((c) => c.channel === 'email').length;
    const lastContact = communications[0]?.created_at ?? null;

    const terminal = isTerminalStatus(row.status);

    return {
      id: Number(row.id),
      lead_code: String(row.lead_code),
      status: String(row.status) as LeadStatus,
      assignment_queue: row.assignment_queue ? String(row.assignment_queue) : null,
      source: String(row.source),
      source_partner: row.source_partner_id
        ? {
            id: Number(row.source_partner_id),
            partner_code: row.partner_code ? String(row.partner_code) : null,
            name: String(row.partner_name),
            referral_code: row.source_referral_code ? String(row.source_referral_code) : null,
          }
        : null,
      source_referral_code: row.source_referral_code ? String(row.source_referral_code) : null,
      attribution_type: String(row.attribution_type ?? 'company'),
      attribution_locked_until: row.attribution_locked_until ? toIso(row.attribution_locked_until) : null,
      notes: row.notes ? String(row.notes) : null,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      customer: {
        id: Number(row.customer_id),
        customer_code: row.customer_code ? String(row.customer_code) : null,
        name: String(row.customer_name),
        mobile: String(row.customer_mobile),
        email: row.customer_email ? String(row.customer_email) : null,
        city,
      },
      project: row.project_id
        ? {
            id: Number(row.project_id),
            project_code: row.project_code ? String(row.project_code) : null,
            name: String(row.project_name),
            builder: row.builder_id
              ? { id: Number(row.builder_id), name: String(row.builder_name) }
              : null,
            city,
          }
        : null,
      current_assigned_to: row.current_assigned_to
        ? {
            id: Number(row.current_assigned_to),
            employee_code: row.assigned_employee_code ? String(row.assigned_employee_code) : null,
            name: `${String(row.assigned_first_name ?? '')} ${String(row.assigned_last_name ?? '')}`.trim(),
            role: String(row.assigned_role_name ?? row.assigned_role_slug ?? 'Employee'),
            role_slug: row.assigned_role_slug ? String(row.assigned_role_slug) : undefined,
            email: row.assigned_email ? String(row.assigned_email) : null,
            mobile: row.assigned_mobile ? String(row.assigned_mobile) : null,
          }
        : null,
      duplicate_status: String(row.duplicate_status ?? 'none'),
      duplicate_info: row.duplicate_of_lead_id
        ? {
            duplicate_of_lead_id: Number(row.duplicate_of_lead_id),
            duplicate_of_lead_code: String(row.duplicate_of_lead_code ?? ''),
            duplicate_status: String(row.duplicate_status ?? 'none'),
          }
        : null,
      sla_info: {
        sla_breached: Boolean(row.sla_breached),
        action_deadline: row.action_deadline ? toIso(row.action_deadline) : null,
        first_call_completed_at: row.first_call_completed_at
          ? toIso(row.first_call_completed_at)
          : null,
        reassigned_count: Number(row.reassigned_count ?? 0),
        escalated_count: Number(row.escalated_count ?? 0),
      },
      booking,
      site_visits_summary: {
        total: siteVisits.length,
        completed: completedVisits,
        scheduled: scheduledVisits,
        last_visit: lastVisit,
      },
      communications_summary: {
        total: communications.length,
        calls: callCount,
        sms: smsCount,
        whatsapp: whatsappCount,
        email: emailCount,
        last_contact: lastContact,
      },
      timeline_preview: timelineEvents.slice(-8).map((ev) => ({
        date: ev.timestamp.slice(0, 10),
        event: ev.description,
      })),
      followups,
      actions_available: {
        can_assign: !terminal,
        can_change_status: !terminal,
        can_transfer: !terminal && row.current_assigned_to !== null,
        can_resolve_duplicate: String(row.duplicate_status) === 'pending_review',
        can_view_booking: booking !== null,
      },
    };
  }

  async assign(
    actor: LeadActor,
    leadId: number,
    input: AssignLeadInput,
  ): Promise<LeadAssignResponse> {
    const city = await this.resolveCityScope(actor.id);
    const targetEmployee = await this.repo.getEmployeeTarget(input.assigned_to);

    if (!targetEmployee) {
      throw new NotFoundError('Target employee not found');
    }
    if (targetEmployee.city_id !== city.id) {
      throw new ForbiddenError('Cannot assign lead to an employee outside your city');
    }
    if (targetEmployee.role_category !== 'internal' || targetEmployee.status !== 'active') {
      throw new ValidationError('Target employee must be an active internal team member');
    }

    const allowedRoles = QUEUE_ALLOWED_ROLES[input.assignment_queue];
    if (!allowedRoles.includes(targetEmployee.role_slug)) {
      throw new ValidationError(
        `Employee role (${targetEmployee.role_name}) does not match ${input.assignment_queue} queue`,
      );
    }

    const targetName = `${targetEmployee.first_name} ${targetEmployee.last_name ?? ''}`.trim();

    return withTransaction(async (trx) => {
      const lead = await trx('leads')
        .where({ id: leadId, city_id: city.id, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .first();
      if (!lead) {
        throw new NotFoundError('Lead not found in your city sales queue');
      }
      if (isTerminalStatus(String(lead.status))) {
        throw new ConflictError('Cannot assign a lead that is already in a terminal status');
      }

      const previousAssigneeId = lead.current_assigned_to ? Number(lead.current_assigned_to) : null;
      const isReassign = previousAssigneeId !== null;
      const trimmedReason = input.reason?.trim() ?? '';

      if (isReassign && trimmedReason.length < 3) {
        throw new ValidationError('Reason is required when reassigning an already assigned lead', [
          { field: 'reason', message: 'Reason is required for reassignment' },
        ]);
      }

      const nextStatus = String(lead.status) === 'new' ? 'assigned' : String(lead.status);
      const now = new Date();
      const deadline = new Date(now.getTime() + 15 * 60 * 1000);

      await trx('leads').where({ id: leadId }).update({
        current_assigned_to: targetEmployee.id,
        assignment_queue: input.assignment_queue,
        status: nextStatus,
        updated_at: trx.fn.now(),
      });

      if (nextStatus !== String(lead.status)) {
        await trx('lead_status_history').insert({
          lead_id: leadId,
          from_status: String(lead.status),
          to_status: nextStatus,
          changed_by: actor.id,
          notes: `Assigned to ${targetName}`,
        });
      }

      if (isReassign) {
        await trx('lead_assignments')
          .where({ lead_id: leadId })
          .whereNull('reassigned_at')
          .update({
            reassigned_at: trx.fn.now(),
            reassign_reason: trimmedReason,
          });
      }

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: targetEmployee.id,
        assigned_by: actor.id,
        assignment_type: isReassign ? 'reassign' : 'manual',
        action_deadline: deadline,
        reassign_reason: isReassign ? trimmedReason : null,
      });

      await trx('notifications').insert({
        user_id: targetEmployee.id,
        type: isReassign ? 'lead_reassigned' : 'lead_assigned',
        title: isReassign ? `Lead ${lead.lead_code} reassigned to you` : `New lead ${lead.lead_code} assigned`,
        message: isReassign
          ? `Lead ${lead.lead_code} was reassigned to you. Reason: ${trimmedReason}`
          : `Lead ${lead.lead_code} has been assigned to you.`,
        reference_type: 'lead',
        reference_id: leadId,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: city.id,
          action: isReassign ? 'reassign' : 'assign',
          old_value: {
            current_assigned_to: previousAssigneeId,
            assignment_queue: lead.assignment_queue,
          },
          new_value: {
            current_assigned_to: targetEmployee.id,
            assigned_to_name: targetName,
            assignment_queue: input.assignment_queue,
            reason: isReassign ? trimmedReason : null,
            summary: `${isReassign ? 'Reassigned' : 'Assigned'} ${lead.lead_code} to ${targetName}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        id: leadId,
        current_assigned_to: {
          id: targetEmployee.id,
          name: targetName,
          role: targetEmployee.role_name,
          role_slug: targetEmployee.role_slug,
        },
        assignment_queue: input.assignment_queue,
        assigned_at: now.toISOString(),
        message: `Lead assigned to ${targetName}`,
      };
    });
  }

  async changeStatus(
    actor: LeadActor,
    leadId: number,
    input: ChangeLeadStatusInput,
  ): Promise<LeadStatusChangeResponse> {
    const city = await this.resolveCityScope(actor.id);

    if ((LEAD_MANUAL_BLOCKED_STATUSES as readonly string[]).includes(input.status)) {
      throw new ValidationError('Cannot set booking_completed or booking_verified manually');
    }

    return withTransaction(async (trx) => {
      const lead = await trx('leads')
        .where({ id: leadId, city_id: city.id, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .first();
      if (!lead) {
        throw new NotFoundError('Lead not found in your city sales queue');
      }

      const fromStatus = String(lead.status) as LeadStatus;
      if (isTerminalStatus(fromStatus)) {
        throw new ConflictError('Cannot change status of a lead in a terminal status');
      }
      if (fromStatus === input.status) {
        throw new ValidationError(`Lead is already in ${input.status} status`);
      }

      const actorRow = await trx('users')
        .where({ id: actor.id })
        .select('first_name', 'last_name')
        .first();
      const actorName = actorRow
        ? `${String(actorRow.first_name)} ${String(actorRow.last_name ?? '')}`.trim()
        : 'City Admin';

      const reason = input.reason?.trim() || null;

      await trx('leads').where({ id: leadId }).update({
        status: input.status,
        updated_at: trx.fn.now(),
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: fromStatus,
        to_status: input.status,
        changed_by: actor.id,
        notes: reason,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: city.id,
          action: 'status_change',
          old_value: { status: fromStatus },
          new_value: {
            status: input.status,
            reason,
            summary: `Changed status of ${lead.lead_code} from ${fromStatus} to ${input.status}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        id: leadId,
        from_status: fromStatus,
        to_status: input.status,
        reason,
        changed_by: { id: actor.id, name: actorName },
        changed_at: new Date().toISOString(),
      };
    });
  }

  async transfer(
    actor: LeadActor,
    leadId: number,
    input: TransferLeadInput,
  ): Promise<LeadTransferResponse> {
    const city = await this.resolveCityScope(actor.id);
    const targetEmployee = await this.repo.getEmployeeTarget(input.to_employee_id);

    if (!targetEmployee) {
      throw new NotFoundError('Target employee not found');
    }
    if (targetEmployee.city_id !== city.id) {
      throw new ForbiddenError('Cannot transfer lead to an employee outside your city');
    }
    if (
      targetEmployee.role_category !== 'internal' ||
      targetEmployee.status !== 'active' ||
      !(ALL_ASSIGNABLE_LEAD_ROLES as readonly string[]).includes(targetEmployee.role_slug)
    ) {
      throw new ValidationError('Target employee must be an active Call Center or Sales team member');
    }

    const toName = `${targetEmployee.first_name} ${targetEmployee.last_name ?? ''}`.trim();
    const nextQueue = ROLE_TO_QUEUE[targetEmployee.role_slug] ?? 'sales';

    return withTransaction(async (trx) => {
      const lead = await trx('leads')
        .where({ id: leadId, city_id: city.id, assignment_queue: 'sales' })
        .whereNull('deleted_at')
        .first();
      if (!lead) {
        throw new NotFoundError('Lead not found in your city sales queue');
      }
      if (isTerminalStatus(String(lead.status))) {
        throw new ConflictError('Cannot transfer a lead that is in a terminal status');
      }

      const fromEmployeeId = lead.current_assigned_to ? Number(lead.current_assigned_to) : null;
      if (fromEmployeeId === targetEmployee.id) {
        throw new ValidationError('Cannot transfer lead to the same employee');
      }

      let fromEmployee: { id: number; name: string } | null = null;
      if (fromEmployeeId) {
        const fromRow = await trx('users')
          .where({ id: fromEmployeeId })
          .select('id', 'first_name', 'last_name')
          .first();
        if (fromRow) {
          fromEmployee = {
            id: Number(fromRow.id),
            name: `${String(fromRow.first_name)} ${String(fromRow.last_name ?? '')}`.trim(),
          };
        }
      }

      await trx('leads').where({ id: leadId }).update({
        current_assigned_to: targetEmployee.id,
        assignment_queue: nextQueue,
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments')
        .where({ lead_id: leadId })
        .whereNull('reassigned_at')
        .update({
          reassigned_at: trx.fn.now(),
          reassign_reason: input.reason,
        });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: targetEmployee.id,
        assigned_by: actor.id,
        assignment_type: 'transfer',
        reassign_reason: input.reason,
      });

      const notificationRows = [
        {
          user_id: targetEmployee.id,
          type: 'lead_transferred',
          title: `Lead ${lead.lead_code} transferred to you`,
          message: `Lead ${lead.lead_code} has been transferred to you. Reason: ${input.reason}`,
          reference_type: 'lead',
          reference_id: leadId,
        },
      ];
      if (fromEmployee) {
        notificationRows.push({
          user_id: fromEmployee.id,
          type: 'lead_transferred_out',
          title: `Lead ${lead.lead_code} transferred`,
          message: `Lead ${lead.lead_code} was transferred to ${toName}. Reason: ${input.reason}`,
          reference_type: 'lead',
          reference_id: leadId,
        });
      }
      await trx('notifications').insert(notificationRows);

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: city.id,
          action: 'transfer',
          old_value: {
            current_assigned_to: fromEmployeeId,
            from_employee_name: fromEmployee?.name ?? null,
          },
          new_value: {
            current_assigned_to: targetEmployee.id,
            to_employee_name: toName,
            reason: input.reason,
            summary: `Transferred ${lead.lead_code} to ${toName}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        id: leadId,
        from_employee: fromEmployee,
        to_employee: { id: targetEmployee.id, name: toName },
        reason: input.reason,
        transferred_at: new Date().toISOString(),
      };
    });
  }

  async getTimeline(
    actorId: number,
    leadId: number,
    query: LeadTimelineQueryInput,
  ): Promise<LeadTimelineResponse> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getLeadDetailRaw(city.id, leadId);
    if (!row) {
      throw new NotFoundError('Lead not found in your city');
    }

    const allEvents = await this.repo.getLeadTimelineEvents(leadId, row);
    const total = allEvents.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const start = (query.page - 1) * query.limit;
    const events = allEvents.slice(start, start + query.limit);

    return {
      lead_id: leadId,
      lead_code: String(row.lead_code),
      total_events: total,
      events,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: totalPages,
      },
    };
  }

  async listDuplicateQueue(
    actorId: number,
    query: LeadDuplicateQueueQueryInput,
  ): Promise<LeadDuplicateQueueResponse> {
    const city = await this.resolveCityScope(actorId);
    const { items, total } = await this.repo.listDuplicateQueue(city.id, query);
    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      data: items,
      city,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: totalPages,
      },
    };
  }

  async resolveDuplicate(
    actor: LeadActor,
    leadId: number,
    input: ResolveLeadDuplicateInput,
  ): Promise<LeadDuplicateResolveResponse> {
    const city = await this.resolveCityScope(actor.id);

    return withTransaction(async (trx) => {
      const newLead = await trx('leads')
        .where({ id: leadId, city_id: city.id })
        .whereNull('deleted_at')
        .first();
      if (!newLead) {
        throw new NotFoundError('Duplicate lead not found in your city');
      }
      if (String(newLead.duplicate_status) !== 'pending_review') {
        throw new ConflictError('Lead is not pending duplicate review');
      }

      const originalLeadId = newLead.duplicate_of_lead_id
        ? Number(newLead.duplicate_of_lead_id)
        : null;
      const originalLead = originalLeadId
        ? await trx('leads').where({ id: originalLeadId, city_id: city.id }).first()
        : null;

      let newDupStatus: LeadDuplicateStatus = 'rejected';
      let newLeadStatus: LeadStatus = String(newLead.status) as LeadStatus;

      if (input.action === 'approve') {
        newDupStatus = 'approved';
      } else if (input.action === 'reject' || input.action === 'keep_existing') {
        newDupStatus = 'rejected';
        newLeadStatus = 'duplicate';
      } else if (input.action === 'merge') {
        newDupStatus = 'merged';
        newLeadStatus = 'duplicate';
      }

      await trx('leads').where({ id: leadId }).update({
        duplicate_status: newDupStatus,
        status: newLeadStatus,
        updated_at: trx.fn.now(),
      });

      if (newLeadStatus !== String(newLead.status)) {
        await trx('lead_status_history').insert({
          lead_id: leadId,
          from_status: String(newLead.status),
          to_status: newLeadStatus,
          changed_by: actor.id,
          notes: `Duplicate resolved (${input.action}): ${input.reason}`,
        });
      }

      if (originalLead) {
        const origUpdates: Record<string, unknown> = {
          duplicate_status: 'approved',
          updated_at: trx.fn.now(),
        };
        if (input.action === 'merge') {
          const existingNotes = originalLead.notes ? `${String(originalLead.notes)}\n` : '';
          origUpdates.notes = `${existingNotes}[Merged from ${newLead.lead_code}]: ${input.reason}`;
        }
        await trx('leads').where({ id: originalLead.id }).update(origUpdates);
      }

      if (newLead.current_assigned_to) {
        await trx('notifications').insert({
          user_id: Number(newLead.current_assigned_to),
          type: 'duplicate_resolved',
          title: `Duplicate lead ${newLead.lead_code} resolved`,
          message: `Action: ${input.action}. Reason: ${input.reason}`,
          reference_type: 'lead',
          reference_id: leadId,
        });
      }

      const actorRow = await trx('users')
        .where({ id: actor.id })
        .select('first_name', 'last_name')
        .first();
      const actorName = actorRow
        ? `${String(actorRow.first_name)} ${String(actorRow.last_name ?? '')}`.trim()
        : 'City Admin';

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(newLead.lead_code),
          city_id: city.id,
          action: 'duplicate_resolve',
          old_value: {
            duplicate_status: newLead.duplicate_status,
            status: newLead.status,
          },
          new_value: {
            action: input.action,
            duplicate_status: newDupStatus,
            status: newLeadStatus,
            original_lead_id: originalLead?.id ?? null,
            reason: input.reason,
            summary: `Resolved duplicate ${newLead.lead_code} (${input.action})`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        new_lead: { id: leadId, duplicate_status: newDupStatus },
        original_lead: originalLead ? { id: Number(originalLead.id), duplicate_status: 'approved' } : null,
        action: input.action,
        reason: input.reason,
        resolved_by: { id: actor.id, name: actorName },
        resolved_at: new Date().toISOString(),
      };
    });
  }

  async getSiteVisits(actorId: number, leadId: number): Promise<LeadSiteVisitsResponse> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getLeadDetailRaw(city.id, leadId);
    if (!row) {
      throw new NotFoundError('Lead not found in your city');
    }
    const site_visits = await this.repo.getLeadSiteVisits(leadId);
    return { lead_id: leadId, site_visits };
  }

  async getCommunications(actorId: number, leadId: number): Promise<LeadCommunicationsResponse> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getLeadDetailRaw(city.id, leadId);
    if (!row) {
      throw new NotFoundError('Lead not found in your city');
    }
    const communications = await this.repo.getLeadCommunications(leadId);
    return { lead_id: leadId, communications, total: communications.length };
  }

  async getStats(actorId: number): Promise<LeadStatsResponse> {
    const city = await this.resolveCityScope(actorId);
    const stats = await this.repo.getStats(city.id);
    return {
      city_id: city.id,
      ...stats,
    };
  }

  async exportExcel(
    actor: LeadActor,
    query: LeadListQueryInput,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const city = await this.resolveCityScope(actor.id);
    const { rows } = await this.repo.listLeads(city.id, {
      ...query,
      page: 1,
      limit: 5000,
    });
    const items = rows.map(mapLeadRow);

    await logAudit({
      user_type: 'user',
      user_id: actor.id,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `Leads_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: {
        exported_count: items.length,
        summary: `Exported ${items.length} leads for ${city.name}`,
      },
      ip_address: actor.ip ?? null,
      user_agent: actor.userAgent ?? null,
      impersonator_id: actor.impersonatorId ?? null,
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    const safeCity = city.name.replaceAll(/[^a-zA-Z0-9_-]/g, '_');
    return {
      buffer: buildLeadsExcelXml(items, city.name),
      fileName: `Leads_${safeCity}_${dateStr}.xls`,
    };
  }
}

export const leadsService = new LeadsService();
