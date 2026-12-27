import type { Knex } from 'knex';
import { logAudit } from '../audit/audit.service.js';
import { findCallCenterUsersInCity } from '../admin-users/user-cities.helper.js';

export interface RoundRobinAssignParams {
  leadId: number;
  leadCode: string;
  cityId: number;
  projectName?: string | null;
  customerName?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  slaMinutes?: number;
}

export interface RoundRobinAssignResult {
  assignedTo: number | null;
  assignedName: string | null;
  fallbackToUnassigned: boolean;
}

/**
 * Atomically picks the next active Call Center Executive covering `cityId`
 * (via `user_cities`) in deterministic round-robin order using a row-locked
 * cursor in `city_round_robin_cursors`.
 */
export async function assignLeadRoundRobinCce(
  trx: Knex.Transaction,
  params: RoundRobinAssignParams,
): Promise<RoundRobinAssignResult> {
  const { leadId, leadCode, cityId, slaMinutes = 30 } = params;

  const eligibleCces = await trx('users as u')
    .join('user_cities as uc', 'uc.user_id', 'u.id')
    .where('uc.city_id', cityId)
    .where('u.role_slug', 'call_center_executive')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .distinct('u.id', 'u.first_name', 'u.last_name')
    .orderBy('u.id', 'asc');

  if (eligibleCces.length === 0) {
    // Fallback: leave unassigned and notify CCM(s) covering the city or Super Admins
    let fallbackRecipients = await findCallCenterUsersInCity(trx, cityId, [
      'call_center_manager',
    ]);
    if (fallbackRecipients.length === 0) {
      const superAdmins = await trx('users')
        .where({ role_slug: 'super_admin', status: 'active' })
        .whereNull('deleted_at')
        .pluck<{ id: number | string }[]>('id');
      fallbackRecipients = superAdmins.map((id) => Number(id));
    }

    if (fallbackRecipients.length > 0) {
      await trx('notifications').insert(
        fallbackRecipients.map((uid) => ({
          user_id: uid,
          recipient_type: 'user',
          recipient_id: uid,
          channel: 'in_app',
          type: 'lead_unassigned_no_cce',
          title: `Unassigned lead (${leadCode}) — no active CCE`,
          message: `${params.customerName ?? 'A customer'} enquired about ${params.projectName ?? 'a project'}, but no active Call Center Executive is assigned to this city.`,
          reference_type: 'lead',
          reference_id: leadId,
          data: JSON.stringify({ lead_code: leadCode, city_id: cityId }),
        })),
      );
    }

    return {
      assignedTo: null,
      assignedName: null,
      fallbackToUnassigned: true,
    };
  }

  // Ensure cursor row exists, then lock it FOR UPDATE to serialize concurrent assignments.
  await trx('city_round_robin_cursors')
    .insert({ city_id: cityId, last_assigned_user_id: null })
    .onConflict('city_id')
    .ignore();

  const cursor = await trx('city_round_robin_cursors')
    .where({ city_id: cityId })
    .forUpdate()
    .first();

  const lastId = cursor?.last_assigned_user_id ? Number(cursor.last_assigned_user_id) : null;
  const activeIds = eligibleCces.map((u) => Number(u.id));
  const lastIndex = lastId !== null ? activeIds.indexOf(lastId) : -1;
  const nextIndex = lastIndex >= 0 ? (lastIndex + 1) % eligibleCces.length : 0;
  const selected = eligibleCces[nextIndex]!;
  const selectedCceId = Number(selected.id);
  const selectedName =
    `${String(selected.first_name ?? '')} ${String(selected.last_name ?? '')}`.trim() ||
    `CCE #${selectedCceId}`;

  await trx('city_round_robin_cursors').where({ city_id: cityId }).update({
    last_assigned_user_id: selectedCceId,
    updated_at: trx.fn.now(),
  });

  const deadline = new Date(Date.now() + slaMinutes * 60 * 1000);

  await trx('leads').where({ id: leadId }).update({
    current_assigned_to: selectedCceId,
    assignment_queue: 'call_center',
    status: 'assigned',
    updated_at: trx.fn.now(),
  });

  await trx('lead_assignments').insert({
    lead_id: leadId,
    assigned_to: selectedCceId,
    assigned_by: null,
    assignment_type: 'auto_round_robin',
    action_deadline: deadline,
    sla_breached: false,
  });

  await trx('lead_status_history').insert({
    lead_id: leadId,
    from_status: 'new',
    to_status: 'assigned',
    changed_by: null,
    notes: `Auto-assigned via city round-robin to ${selectedName}`,
  });

  await logAudit(
    {
      user_type: 'system',
      user_id: null,
      entity_type: 'lead',
      entity_id: leadId,
      entity_label: leadCode,
      city_id: cityId,
      action: 'auto_round_robin_assign',
      old_value: { current_assigned_to: null, status: 'new' },
      new_value: {
        current_assigned_to: selectedCceId,
        assigned_name: selectedName,
        assignment_type: 'auto_round_robin',
        status: 'assigned',
      },
      ip_address: params.ipAddress ?? null,
      user_agent: params.userAgent ?? null,
    },
    trx,
  );

  // Notify the assigned CCE directly
  await trx('notifications').insert({
    user_id: selectedCceId,
    recipient_type: 'user',
    recipient_id: selectedCceId,
    channel: 'in_app',
    type: 'lead_assigned',
    title: `New lead assigned (${leadCode})`,
    message: `${params.customerName ?? 'A customer'} enquired about ${params.projectName ?? 'a project'}. Assigned to you via round-robin.`,
    reference_type: 'lead',
    reference_id: leadId,
    data: JSON.stringify({ lead_code: leadCode, assignment_type: 'auto_round_robin' }),
  });

  return {
    assignedTo: selectedCceId,
    assignedName: selectedName,
    fallbackToUnassigned: false,
  };
}
