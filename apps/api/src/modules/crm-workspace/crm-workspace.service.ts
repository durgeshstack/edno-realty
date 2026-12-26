import { withTransaction } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { logAudit } from '../audit/audit.service.js';
import { generateCommissionsForConfirmedBooking } from '../bookings/booking-commission-generator.js';
import {
  CRM_MANUAL_STATUS_BLOCKLIST,
  CRM_SLA_TARGET_MINUTES,
  CRM_SLA_WARNING_MINUTES,
} from './crm-workspace.constants.js';
import {
  crmWorkspaceRepository,
  type CrmWorkspaceRepository,
} from './crm-workspace.repository.js';
import type { CrmActorContext } from './crm-workspace.types.js';

export class CrmWorkspaceService {
  constructor(private readonly repo: CrmWorkspaceRepository = crmWorkspaceRepository) {}

  async resolveActorContext(params: {
    userId: number;
    role: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<CrmActorContext> {
    const row = await this.repo.getActorProfile(params.userId);
    if (!row) {
      throw new NotFoundError('CRM user account not found');
    }
    const cityId = row.city_id !== null && row.city_id !== undefined ? Number(row.city_id) : null;
    if (params.role !== 'super_admin' && cityId === null) {
      throw new ForbiddenError('Your account must be assigned to a city before accessing CRM workspaces');
    }
    return {
      userId: Number(row.id),
      role: String(row.role_slug ?? params.role),
      email: String(row.email),
      firstName: String(row.first_name ?? ''),
      lastName: String(row.last_name ?? ''),
      cityId: params.role === 'super_admin' ? null : cityId,
      cityName: row.city_name ? String(row.city_name) : null,
      stateCode: row.state_code ? String(row.state_code) : null,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ?? null,
    };
  }

  private assertLeadCityAccess(leadCityId: unknown, actor: CrmActorContext) {
    if (actor.cityId !== null && Number(leadCityId) !== actor.cityId) {
      throw new ForbiddenError('Cannot access leads outside your assigned city');
    }
  }

  async getMe(actor: CrmActorContext) {
    return {
      id: actor.userId,
      email: actor.email,
      first_name: actor.firstName,
      last_name: actor.lastName,
      full_name: `${actor.firstName} ${actor.lastName}`.trim() || actor.email,
      role: actor.role,
      city:
        actor.cityId !== null
          ? {
              id: actor.cityId,
              name: actor.cityName ?? 'Assigned City',
              state_code: actor.stateCode,
            }
          : null,
    };
  }

  async listTeam(actor: CrmActorContext, queue?: 'call_center' | 'sales') {
    const roles =
      queue === 'sales'
        ? ['sales_executive', 'sales_manager']
        : queue === 'call_center'
          ? ['call_center_executive', 'call_center_manager']
          : ['call_center_executive', 'call_center_manager', 'sales_executive', 'sales_manager'];
    return this.repo.listTeamMembers({ cityId: actor.cityId, roles });
  }

  async getCallCenterWorkspace(actor: CrmActorContext) {
    const isExecOnly = actor.role === 'call_center_executive';
    const [leads, salesTeam] = await Promise.all([
      this.repo.listLeads({
        cityId: actor.cityId,
        queue: 'call_center',
        assignedToOrUnassigned: isExecOnly ? actor.userId : undefined,
        limit: 100,
      }),
      this.repo.listTeamMembers({
        cityId: actor.cityId,
        roles: ['sales_executive', 'sales_manager'],
      }),
    ]);

    const comms = await this.repo.listLeadCommunications(
      leads.map((l) => l.id),
      40,
    );

    const duplicatesCount = leads.filter(
      (l) => l.duplicate_status && l.duplicate_status !== 'none',
    ).length;

    return {
      sla_target_minutes: CRM_SLA_TARGET_MINUTES,
      sla_warning_minutes: CRM_SLA_WARNING_MINUTES,
      leads,
      duplicates_count: duplicatesCount,
      sales_executives: salesTeam,
      communications: comms,
    };
  }

  async getCallCenterManagerDashboard(actor: CrmActorContext) {
    const [leads, team] = await Promise.all([
      this.repo.listLeads({ cityId: actor.cityId, queue: 'call_center', limit: 200 }),
      this.repo.listTeamMembers({
        cityId: actor.cityId,
        roles: ['call_center_executive', 'call_center_manager'],
      }),
    ]);

    const unassigned = leads.filter((l) => !l.assigned_to);
    const escalations = leads.filter(
      (l) =>
        (l.status === 'new' || l.status === 'assigned') &&
        (l.sla_breached || l.sla_minutes_elapsed >= CRM_SLA_WARNING_MINUTES),
    );
    const partnerLocked = leads.filter((l) => l.partner !== null && l.lock_days_remaining > 0);
    const duplicates = leads.filter(
      (l) => l.duplicate_status && l.duplicate_status !== 'none',
    );
    const qualifiedCount = leads.filter((l) =>
      ['interested', 'site_visit_scheduled', 'site_visit_completed', 'booking_completed', 'booking_verified'].includes(
        l.status,
      ),
    ).length;

    const avgRespMins =
      leads.length > 0
        ? Math.round(leads.reduce((sum, l) => sum + Math.min(l.sla_minutes_elapsed, 60), 0) / leads.length)
        : 0;

    const sourceGroups: Array<{ key: string; label: string; count: number; pct: number }> = [
      { key: 'partner', label: 'P1: Verified Partners', count: 0, pct: 0 },
      { key: 'company_customer', label: 'P2: Company Campaigns', count: 0, pct: 0 },
      { key: 'marketing', label: 'P3: Digital Marketing', count: 0, pct: 0 },
      { key: 'other', label: 'P4/P5: Portal & Walk-in', count: 0, pct: 0 },
    ];
    for (const l of leads) {
      if (l.source === 'partner') sourceGroups[0]!.count += 1;
      else if (l.source === 'company_customer') sourceGroups[1]!.count += 1;
      else if (l.source === 'marketing') sourceGroups[2]!.count += 1;
      else sourceGroups[3]!.count += 1;
    }
    const total = Math.max(1, leads.length);
    for (const g of sourceGroups) {
      g.pct = Math.round((g.count / total) * 100);
    }

    return {
      kpis: {
        total_active: leads.length,
        unassigned_count: unassigned.length,
        escalations_count: escalations.length,
        avg_response_minutes: avgRespMins,
        qualified_count: qualifiedCount,
        qualified_rate_pct: leads.length > 0 ? Number(((qualifiedCount / leads.length) * 100).toFixed(1)) : 0,
        partner_locked_count: partnerLocked.length,
        duplicates_count: duplicates.length,
      },
      leads,
      escalations,
      team,
      source_breakdown: sourceGroups,
    };
  }

  async getSalesWorkspace(actor: CrmActorContext) {
    const isExecOnly = actor.role === 'sales_executive';
    const [leads, siteVisits] = await Promise.all([
      this.repo.listLeads({
        cityId: actor.cityId,
        queue: 'sales',
        assignedToOnly: isExecOnly ? actor.userId : undefined,
        limit: 120,
      }),
      this.repo.listSiteVisits({
        cityId: actor.cityId,
        assignedExecOnly: isExecOnly ? actor.userId : undefined,
        limit: 60,
      }),
    ]);

    const projectIds = Array.from(
      new Set(leads.map((l) => l.project?.id).filter((id): id is number => Boolean(id))),
    );
    const [units, communications] = await Promise.all([
      this.repo.listAvailableUnits(projectIds),
      this.repo.listLeadCommunications(
        leads.map((l) => l.id),
        50,
      ),
    ]);

    return {
      leads,
      site_visits: siteVisits,
      units,
      communications,
    };
  }

  async getSalesManagerDashboard(
    actor: CrmActorContext,
    filters: {
      days?: number;
      project_id?: number;
      builder_id?: number;
      source?: string;
      exec_id?: number;
    },
  ) {
    const sinceIso = filters.days
      ? new Date(Date.now() - filters.days * 24 * 60 * 60 * 1000).toISOString()
      : undefined;

    const [leads, team, bookingsWatch, projectFunnel, filterOptions, siteVisits] =
      await Promise.all([
        this.repo.listLeads({
          cityId: actor.cityId,
          queue: 'sales',
          assignedToOnly: filters.exec_id,
          projectId: filters.project_id,
          builderId: filters.builder_id,
          source: filters.source,
          sinceIso,
          limit: 200,
        }),
        this.repo.listTeamMembers({
          cityId: actor.cityId,
          roles: ['sales_executive', 'sales_manager'],
        }),
        this.repo.listBookingsWatch(actor.cityId),
        this.repo.listProjectFunnel(actor.cityId),
        this.repo.listCityFilterOptions(actor.cityId),
        this.repo.listSiteVisits({
          cityId: actor.cityId,
          assignedExecOnly: filters.exec_id,
          limit: 200,
        }),
      ]);

    const completedVisits = siteVisits.filter((v) => v.status === 'completed').length;
    const confirmedBookings = bookingsWatch.filter((b) =>
      ['confirmed', 'builder_confirmed', 'crm_verified'].includes(b.status),
    );
    const pendingVerify = bookingsWatch.filter((b) => b.status === 'builder_confirmed');
    const clawbackWatch = bookingsWatch.filter(
      (b) => b.status === 'cancelled' || b.clawback_status !== 'none' || b.status === 'pending',
    );
    const pipelineValue = pendingVerify.reduce((sum, b) => sum + b.total_value, 0);

    return {
      kpis: {
        assigned_leads: leads.length,
        team_count: team.length,
        visits_completed: completedVisits,
        visit_to_lead_pct:
          leads.length > 0 ? Number(((completedVisits / leads.length) * 100).toFixed(1)) : 0,
        bookings_closed: confirmedBookings.length,
        visit_to_booking_pct:
          completedVisits > 0
            ? Number(((confirmedBookings.length / completedVisits) * 100).toFixed(1))
            : 0,
        pending_dual_verify: pendingVerify.length,
        pending_pipeline_value: pipelineValue,
      },
      team,
      leads,
      project_funnel: projectFunnel,
      clawback_watch: clawbackWatch,
      pending_exceptions: pendingVerify,
      filter_options: filterOptions,
    };
  }

  async changeLeadStatus(
    leadId: number,
    input: { status: string; notes?: string },
    actor: CrmActorContext,
  ) {
    if (CRM_MANUAL_STATUS_BLOCKLIST.has(input.status)) {
      throw new ValidationError(
        'Booking statuses are updated automatically through dual-verification booking actions',
      );
    }

    return withTransaction(async (trx) => {
      const lead = await this.repo.findLeadById(leadId, trx);
      if (!lead) throw new NotFoundError('Lead not found');
      this.assertLeadCityAccess(lead.city_id, actor);

      const previousStatus = String(lead.status);
      await trx('leads').where({ id: leadId }).update({
        status: input.status,
        updated_at: trx.fn.now(),
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: previousStatus,
        to_status: input.status,
        changed_by: actor.userId,
        notes: input.notes || `Status updated by ${actor.firstName}`.trim(),
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.userId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: Number(lead.city_id),
          action: 'status_change',
          old_value: { status: previousStatus },
          new_value: { status: input.status, notes: input.notes ?? null },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      return { id: leadId, lead_code: String(lead.lead_code), status: input.status };
    });
  }

  async logLeadCommunication(
    leadId: number,
    input: {
      channel: string;
      direction: string;
      outcome?: string;
      content: string;
      duration?: number;
      next_followup_at?: string;
    },
    actor: CrmActorContext,
  ) {
    return withTransaction(async (trx) => {
      const lead = await this.repo.findLeadById(leadId, trx);
      if (!lead) throw new NotFoundError('Lead not found');
      this.assertLeadCityAccess(lead.city_id, actor);

      const [comm] = await trx('communications')
        .insert({
          entity_type: 'lead',
          entity_id: leadId,
          channel: input.channel,
          direction: input.direction,
          content: input.content,
          duration: input.duration ?? null,
          status: input.outcome ?? 'logged',
          user_id: actor.userId,
        })
        .returning('*');

      if (input.next_followup_at || input.outcome) {
        const parsedNext = input.next_followup_at ? new Date(input.next_followup_at) : null;
        await trx('lead_followups').insert({
          lead_id: leadId,
          user_id: actor.userId,
          type: input.channel,
          outcome: input.outcome ?? null,
          notes: input.content,
          next_followup_at:
            parsedNext && !Number.isNaN(parsedNext.getTime()) ? parsedNext : null,
        });
      }

      await trx('leads').where({ id: leadId }).update({ updated_at: trx.fn.now() });

      return {
        id: Number(comm.id),
        lead_id: leadId,
        channel: String(comm.channel),
        direction: String(comm.direction),
        content: String(comm.content),
        created_at:
          comm.created_at instanceof Date ? comm.created_at.toISOString() : String(comm.created_at),
      };
    });
  }

  async handoffToSales(
    leadId: number,
    input: { sales_exec_id: number; notes?: string },
    actor: CrmActorContext,
  ) {
    return withTransaction(async (trx) => {
      const [lead, target] = await Promise.all([
        this.repo.findLeadById(leadId, trx),
        this.repo.findUserById(input.sales_exec_id, trx),
      ]);
      if (!lead) throw new NotFoundError('Lead not found');
      this.assertLeadCityAccess(lead.city_id, actor);
      if (!target || target.status !== 'active') {
        throw new ValidationError('Selected sales executive is not active');
      }
      if (!['sales_executive', 'sales_manager'].includes(String(target.role_slug))) {
        throw new ValidationError('Target user must belong to the Sales team');
      }
      if (actor.cityId !== null && Number(target.city_id) !== actor.cityId) {
        throw new ForbiddenError('Cannot hand off leads to an executive outside your city');
      }

      const prevAssignee = lead.current_assigned_to ? Number(lead.current_assigned_to) : null;
      const prevStatus = String(lead.status);
      const nextStatus = prevStatus === 'new' || prevStatus === 'assigned' ? 'interested' : prevStatus;
      const targetName = `${String(target.first_name ?? '')} ${String(target.last_name ?? '')}`.trim();

      // Preserves source_partner_id & attribution_locked_until untouched
      await trx('leads').where({ id: leadId }).update({
        current_assigned_to: Number(target.id),
        assignment_queue: 'sales',
        status: nextStatus,
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments')
        .where({ lead_id: leadId })
        .whereNull('reassigned_at')
        .update({ reassigned_at: trx.fn.now(), reassign_reason: 'Qualified handoff to sales' });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: Number(target.id),
        assigned_by: actor.userId,
        assignment_type: 'manual',
        action_deadline: new Date(Date.now() + 2 * 60 * 60 * 1000),
        reassign_reason: input.notes ?? 'Qualified by Call Center',
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: prevStatus,
        to_status: nextStatus,
        changed_by: actor.userId,
        notes: input.notes
          ? `Handed off to ${targetName}: ${input.notes}`
          : `Qualified and handed off to ${targetName}`,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.userId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: Number(lead.city_id),
          action: 'handoff_to_sales',
          old_value: { current_assigned_to: prevAssignee, assignment_queue: lead.assignment_queue },
          new_value: {
            current_assigned_to: Number(target.id),
            assignment_queue: 'sales',
            partner_lock_preserved: Boolean(lead.source_partner_id),
            notes: input.notes ?? null,
          },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        lead_code: String(lead.lead_code),
        assigned_to: { id: Number(target.id), name: targetName },
        assignment_queue: 'sales',
        status: nextStatus,
      };
    });
  }

  async assignLead(
    leadId: number,
    input: { assigned_to: number; reason: string; notes: string },
    actor: CrmActorContext,
  ) {
    return withTransaction(async (trx) => {
      const [lead, target] = await Promise.all([
        this.repo.findLeadById(leadId, trx),
        this.repo.findUserById(input.assigned_to, trx),
      ]);
      if (!lead) throw new NotFoundError('Lead not found');
      this.assertLeadCityAccess(lead.city_id, actor);
      if (!target || target.status !== 'active') {
        throw new ValidationError('Target executive is not active');
      }
      if (actor.cityId !== null && Number(target.city_id) !== actor.cityId) {
        throw new ForbiddenError('Cannot assign leads to an executive outside your city');
      }

      const roleSlug = String(target.role_slug);
      const nextQueue = roleSlug.startsWith('sales') ? 'sales' : 'call_center';
      const targetName = `${String(target.first_name ?? '')} ${String(target.last_name ?? '')}`.trim();
      const prevAssignee = lead.current_assigned_to ? Number(lead.current_assigned_to) : null;
      const nextStatus = String(lead.status) === 'new' ? 'assigned' : String(lead.status);

      await trx('leads').where({ id: leadId }).update({
        current_assigned_to: Number(target.id),
        assignment_queue: nextQueue,
        status: nextStatus,
        updated_at: trx.fn.now(),
      });

      await trx('lead_assignments')
        .where({ lead_id: leadId })
        .whereNull('reassigned_at')
        .update({ reassigned_at: trx.fn.now(), reassign_reason: input.reason });

      await trx('lead_assignments').insert({
        lead_id: leadId,
        assigned_to: Number(target.id),
        assigned_by: actor.userId,
        assignment_type: prevAssignee ? 'reassign' : 'manual',
        action_deadline: new Date(Date.now() + CRM_SLA_TARGET_MINUTES * 60 * 1000),
        reassign_reason: `${input.reason} — ${input.notes}`,
      });

      await trx('lead_status_history').insert({
        lead_id: leadId,
        from_status: String(lead.status),
        to_status: nextStatus,
        changed_by: actor.userId,
        notes: `Routed to ${targetName} (${input.reason}): ${input.notes}`,
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.userId,
          entity_type: 'lead',
          entity_id: leadId,
          entity_label: String(lead.lead_code),
          city_id: Number(lead.city_id),
          action: prevAssignee ? 'reassign' : 'assign',
          old_value: { current_assigned_to: prevAssignee, assignment_queue: lead.assignment_queue },
          new_value: {
            current_assigned_to: Number(target.id),
            assignment_queue: nextQueue,
            reason: input.reason,
            notes: input.notes,
            partner_lock_preserved: Boolean(lead.source_partner_id),
          },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      return {
        id: leadId,
        lead_code: String(lead.lead_code),
        assigned_to: { id: Number(target.id), name: targetName },
        assignment_queue: nextQueue,
      };
    });
  }

  async updateSiteVisitStatus(
    visitId: number,
    input: { status: string; feedback?: string },
    actor: CrmActorContext,
  ) {
    return withTransaction(async (trx) => {
      const sv = await trx('site_visits as sv')
        .join('leads as l', 'l.id', 'sv.lead_id')
        .where('sv.id', visitId)
        .select('sv.*', 'l.city_id', 'l.lead_code')
        .first();
      if (!sv) throw new NotFoundError('Site visit not found');
      this.assertLeadCityAccess(sv.city_id, actor);

      const prevStatus = String(sv.status);
      const svUpdate: Record<string, unknown> = {
        status: input.status,
        feedback: input.feedback ?? sv.feedback,
        updated_at: trx.fn.now(),
      };
      if (
        prevStatus === 'requested' &&
        input.status === 'scheduled' &&
        !sv.assigned_sales_executive &&
        actor.role === 'sales_executive'
      ) {
        svUpdate.assigned_sales_executive = actor.userId;
      }

      await trx('site_visits').where({ id: visitId }).update(svUpdate);

      if (prevStatus !== input.status) {
        await trx('site_visit_status_history').insert({
          site_visit_id: visitId,
          from_status: prevStatus,
          to_status: input.status,
          changed_by: actor.userId,
          notes: input.feedback ?? `Status updated from ${prevStatus} to ${input.status}`,
        });
      }

      if (input.status === 'scheduled' && prevStatus === 'requested') {
        const leadRow = await trx('leads').where({ id: sv.lead_id }).select('status').first();
        const protectedStatuses = new Set(['booking_completed', 'booking_verified', 'commission_received', 'partner_paid']);
        const leadPatch: Record<string, unknown> = {
          assignment_queue: 'sales',
          updated_at: trx.fn.now(),
        };
        if (svUpdate.assigned_sales_executive) {
          leadPatch.current_assigned_to = svUpdate.assigned_sales_executive;
        }
        if (!protectedStatuses.has(String(leadRow?.status ?? ''))) {
          leadPatch.status = 'site_visit_scheduled';
        }
        await trx('leads').where({ id: sv.lead_id }).update(leadPatch);
        await trx('lead_status_history').insert({
          lead_id: sv.lead_id,
          from_status: leadRow?.status ? String(leadRow.status) : null,
          to_status: String(leadPatch.status ?? leadRow?.status ?? 'site_visit_scheduled'),
          changed_by: actor.userId,
          notes: input.feedback ?? `Site visit ${String(sv.site_visit_code)} confirmed`,
        });
      }

      if (input.status === 'completed') {
        await trx('leads')
          .where({ id: sv.lead_id })
          .update({ status: 'site_visit_completed', updated_at: trx.fn.now() });
        await trx('lead_status_history').insert({
          lead_id: sv.lead_id,
          from_status: null,
          to_status: 'site_visit_completed',
          changed_by: actor.userId,
          notes: input.feedback ?? 'Site visit completed',
        });
      }

      return {
        id: visitId,
        site_visit_code: String(sv.site_visit_code),
        status: input.status,
      };
    });
  }

  async createBookingEntry(
    input: {
      lead_id: number;
      unit_id: number;
      booking_date: string;
      booking_amount: number;
      agreement_value: number;
      notes: string;
    },
    actor: CrmActorContext,
  ) {
    return withTransaction(async (trx) => {
      const [lead, unit] = await Promise.all([
        this.repo.findLeadById(input.lead_id, trx),
        trx('units').where({ id: input.unit_id }).whereNull('deleted_at').first(),
      ]);
      if (!lead) throw new NotFoundError('Lead not found');
      this.assertLeadCityAccess(lead.city_id, actor);
      if (!unit) throw new ValidationError('Selected unit not found');
      if (lead.project_id && Number(unit.project_id) !== Number(lead.project_id)) {
        throw new ValidationError('Unit does not belong to the lead project');
      }
      if (unit.status !== 'available' && unit.status !== 'on_hold') {
        throw new ConflictError(`Unit ${String(unit.unit_number)} is no longer available`);
      }

      const maxRow = await trx('bookings').max('id as max_id').first();
      const seq = Number(maxRow?.max_id ?? 0) + 1;
      const bookingCode = `BK${String(seq).padStart(5, '0')}`;

      const [inserted] = await trx('bookings')
        .insert({
          booking_code: bookingCode,
          booking_sequence: seq,
          lead_id: input.lead_id,
          customer_id: lead.customer_id,
          project_id: unit.project_id,
          unit_id: unit.id,
          partner_id: lead.source_partner_id ?? null,
          sales_exec_id: actor.userId,
          booking_date: input.booking_date,
          booking_amount: input.booking_amount,
          total_value: Number(unit.price ?? input.agreement_value),
          agreement_value: input.agreement_value,
          status: 'pending',
          notes: input.notes || 'Offline booking entry submitted from Sales CRM',
          builder_action_deadline: new Date(Date.now() + 72 * 3600 * 1000),
          created_by: actor.userId,
        })
        .returning<{ id: number }[]>('id');

      const bookingId = Number(inserted?.id);
      await trx('units').where({ id: unit.id }).update({ status: 'on_hold', updated_at: trx.fn.now() });
      await trx('leads')
        .where({ id: input.lead_id })
        .update({ status: 'booking_completed', updated_at: trx.fn.now() });
      await trx('booking_status_history').insert({
        booking_id: bookingId,
        from_status: null,
        to_status: 'pending',
        changed_by: actor.userId,
        notes: input.notes || 'Offline booking entry submitted via Sales CRM',
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.userId,
          entity_type: 'booking',
          entity_id: bookingId,
          entity_label: bookingCode,
          city_id: Number(lead.city_id),
          action: 'create',
          old_value: null,
          new_value: { booking_code: bookingCode, unit_id: Number(unit.id) },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      return { id: bookingId, booking_code: bookingCode, status: 'pending' };
    });
  }

  async crmVerifyBooking(
    bookingId: number,
    input: { notes?: string },
    actor: CrmActorContext,
  ) {
    return withTransaction(async (trx) => {
      const bk = await trx('bookings as bk')
        .join('projects as p', 'p.id', 'bk.project_id')
        .where('bk.id', bookingId)
        .select('bk.*', 'p.city_id')
        .first();
      if (!bk) throw new NotFoundError('Booking not found');
      this.assertLeadCityAccess(bk.city_id, actor);

      const currentStatus = String(bk.status);
      if (currentStatus !== 'builder_confirmed' && currentStatus !== 'pending') {
        throw new ConflictError(`Booking cannot be CRM-verified from status "${currentStatus}"`);
      }

      const nextStatus = currentStatus === 'builder_confirmed' ? 'confirmed' : 'crm_verified';
      await trx('bookings').where({ id: bookingId }).update({
        status: nextStatus,
        crm_verified_at: trx.fn.now(),
        crm_verified_by: actor.userId,
        confirmed_at: nextStatus === 'confirmed' ? trx.fn.now() : bk.confirmed_at,
        updated_at: trx.fn.now(),
      });

      if (nextStatus === 'confirmed') {
        await trx('units').where({ id: bk.unit_id }).update({ status: 'booked', updated_at: trx.fn.now() });
        await trx('leads')
          .where({ id: bk.lead_id })
          .update({ status: 'booking_verified', updated_at: trx.fn.now() });
        await generateCommissionsForConfirmedBooking(trx, { bookingId, entryBy: actor.userId });
      }

      await trx('booking_status_history').insert({
        booking_id: bookingId,
        from_status: currentStatus,
        to_status: nextStatus,
        changed_by: actor.userId,
        notes: input.notes ?? 'CRM verified via EDNO CRM workspace',
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.userId,
          entity_type: 'booking',
          entity_id: bookingId,
          entity_label: String(bk.booking_code),
          city_id: Number(bk.city_id),
          action: 'crm_verify',
          old_value: { status: currentStatus },
          new_value: { status: nextStatus, notes: input.notes ?? null },
          ip_address: actor.ipAddress,
          user_agent: actor.userAgent,
        },
        trx,
      );

      return { id: bookingId, booking_code: String(bk.booking_code), status: nextStatus };
    });
  }
}

export const crmWorkspaceService = new CrmWorkspaceService();
