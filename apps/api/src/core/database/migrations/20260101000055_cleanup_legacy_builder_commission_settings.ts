import type { Knex } from 'knex';

/**
 * Safely migrates any legacy `project_comm_override_<id>` and `builder_comm_<builderId>`
 * values from `settings` into `projects.builder_commission_percent` (only where NULL),
 * then deletes those obsolete legacy setting rows.
 *
 * Does NOT touch `builder_commissions`, `partner_commissions`, `commission_rules`,
 * or `commission_slabs`.
 */
export async function up(knex: Knex): Promise<void> {
  const settings = await knex('settings')
    .where('key', 'like', 'project_comm_override_%')
    .orWhere('key', 'like', 'builder_comm_%')
    .select('key', 'value');

  const projectOverrides = new Map<number, number>();
  const builderDefaults = new Map<number, number>();

  for (const s of settings) {
    const key = String(s.key);
    const val = Number(s.value);
    if (!Number.isFinite(val) || val < 0 || val > 100) continue;

    if (key.startsWith('project_comm_override_')) {
      const pid = Number(key.replace('project_comm_override_', ''));
      if (Number.isInteger(pid) && pid > 0) projectOverrides.set(pid, val);
    } else if (key.startsWith('builder_comm_')) {
      const bid = Number(key.replace('builder_comm_', ''));
      if (Number.isInteger(bid) && bid > 0) builderDefaults.set(bid, val);
    }
  }

  for (const [projectId, pct] of projectOverrides.entries()) {
    await knex('projects')
      .where({ id: projectId })
      .whereNull('builder_commission_percent')
      .update({ builder_commission_percent: pct });
  }

  for (const [builderId, pct] of builderDefaults.entries()) {
    await knex('projects')
      .where({ builder_id: builderId })
      .whereNull('builder_commission_percent')
      .update({ builder_commission_percent: pct });
  }

  await knex('settings')
    .where('key', 'like', 'project_comm_override_%')
    .orWhere('key', 'like', 'builder_comm_%')
    .delete();
}

export async function down(): Promise<void> {
  // Data cleanup migration; values are preserved in `projects.builder_commission_percent`.
}
