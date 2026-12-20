import type { Knex } from 'knex';

/**
 * Migration 29: Responsibility #14 — Reports Center
 * - saved_report_filters (unique preset name + partial unique single default per user/report)
 * - report_export_history (pdf/excel only, 100k row guard, indexed by user/report/created_at)
 * - mv_lead_source_stats materialized view with UNIQUE index for CONCURRENT refresh
 * - Seeds granular report.<code>.view permissions idempotently
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    -- 1. User Saved Report Filter Presets
    CREATE TABLE IF NOT EXISTS saved_report_filters (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      report_code     VARCHAR(50) NOT NULL,
      filter_name     VARCHAR(100) NOT NULL,
      filter_config   JSONB NOT NULL DEFAULT '{}'::jsonb,
      is_default      BOOLEAN NOT NULL DEFAULT FALSE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_srf_user_report_name UNIQUE (user_id, report_code, filter_name)
    );

    CREATE INDEX IF NOT EXISTS idx_srf_user ON saved_report_filters(user_id);
    CREATE INDEX IF NOT EXISTS idx_srf_report ON saved_report_filters(report_code);

    -- Enforce BR-8: at most one default preset per (user_id, report_code)
    CREATE UNIQUE INDEX IF NOT EXISTS uq_srf_default_per_user_report
      ON saved_report_filters(user_id, report_code)
      WHERE is_default = TRUE;

    -- 2. Report Export History (PDF & Excel only; max 100,000 rows)
    CREATE TABLE IF NOT EXISTS report_export_history (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      report_code     VARCHAR(50) NOT NULL,
      user_id         BIGINT NOT NULL REFERENCES users(id),
      export_format   VARCHAR(20) NOT NULL,
      filters         JSONB NOT NULL DEFAULT '{}'::jsonb,
      row_count       INT NOT NULL DEFAULT 0,
      file_name       VARCHAR(255) NOT NULL,
      file_size_bytes BIGINT,
      status          VARCHAR(20) NOT NULL DEFAULT 'completed',
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_reh_format CHECK (export_format IN ('pdf', 'excel')),
      CONSTRAINT chk_reh_status CHECK (status IN ('pending', 'completed', 'failed')),
      CONSTRAINT chk_reh_row_count CHECK (row_count >= 0 AND row_count <= 100000)
    );

    CREATE INDEX IF NOT EXISTS idx_reh_user ON report_export_history(user_id);
    CREATE INDEX IF NOT EXISTS idx_reh_report ON report_export_history(report_code);
    CREATE INDEX IF NOT EXISTS idx_reh_created ON report_export_history(created_at DESC);

    -- 3. Materialized View for Lead Source Report (refresh every 15 min CONCURRENTLY)
    CREATE MATERIALIZED VIEW IF NOT EXISTS mv_lead_source_stats AS
    SELECT
      DATE_TRUNC('month', l.created_at) AS month,
      l.source,
      l.city_id,
      COUNT(*) AS total_leads,
      COUNT(*) FILTER (WHERE l.status IN ('booking_completed', 'booking_verified')) AS conversions
    FROM leads l
    WHERE l.deleted_at IS NULL
    GROUP BY DATE_TRUNC('month', l.created_at), l.source, l.city_id;

    CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_lss_month_source_city
      ON mv_lead_source_stats(month, source, city_id);
    CREATE INDEX IF NOT EXISTS idx_mv_lss_month ON mv_lead_source_stats(month);
    CREATE INDEX IF NOT EXISTS idx_mv_lss_city ON mv_lead_source_stats(city_id);

    -- 4. Seed granular report.<code>.view permissions (idempotent)
    INSERT INTO permissions (module, action, description) VALUES
      ('report', 'LEAD_FUNNEL.view', 'View Lead Funnel Report'),
      ('report', 'LEAD_SOURCE.view', 'View Lead Source Report'),
      ('report', 'LEAD_DETAIL.view', 'View Lead Detail Report'),
      ('report', 'DUPLICATE_ANALYSIS.view', 'View Duplicate Lead Analysis Report'),
      ('report', 'SLA_BREACH.view', 'View SLA Breach Report'),
      ('report', 'SITE_VISIT.view', 'View Site Visit Report'),
      ('report', 'BOOKING.view', 'View Booking Report'),
      ('report', 'BOOKING_CANCELLATION.view', 'View Booking Cancellation Report'),
      ('report', 'PARTNER_PERFORMANCE.view', 'View Partner Performance Report'),
      ('report', 'PARTNER_COMMISSION.view', 'View Partner Commission Report'),
      ('report', 'PARTNER_PAYOUT.view', 'View Partner Payout Report'),
      ('report', 'BUILDER_PERFORMANCE.view', 'View Builder Performance Report'),
      ('report', 'BUILDER_COMMISSION.view', 'View Builder Commission Report'),
      ('report', 'PROJECT_PERFORMANCE.view', 'View Project Performance Report'),
      ('report', 'INVENTORY_STATUS.view', 'View Inventory Status Report'),
      ('report', 'EMPLOYEE_PERFORMANCE.view', 'View Employee Performance Report'),
      ('report', 'CITY_PERFORMANCE.view', 'View City Performance Report'),
      ('report', 'CITY_COMPARISON.view', 'View City Comparison Report'),
      ('report', 'TRIAL_BALANCE.view', 'View Trial Balance Report shortcut'),
      ('report', 'PROFIT_LOSS.view', 'View Profit & Loss Report shortcut'),
      ('report', 'BALANCE_SHEET.view', 'View Balance Sheet Report shortcut'),
      ('report', 'PARTY_LEDGER.view', 'View Party Ledger Report shortcut'),
      ('report', 'EXPORT_HISTORY.view', 'View Report Export History')
    ON CONFLICT (module, action) DO NOTHING;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DELETE FROM permissions
    WHERE module = 'report'
      AND action IN (
        'LEAD_FUNNEL.view', 'LEAD_SOURCE.view', 'LEAD_DETAIL.view',
        'DUPLICATE_ANALYSIS.view', 'SLA_BREACH.view', 'SITE_VISIT.view',
        'BOOKING.view', 'BOOKING_CANCELLATION.view', 'PARTNER_PERFORMANCE.view',
        'PARTNER_COMMISSION.view', 'PARTNER_PAYOUT.view', 'BUILDER_PERFORMANCE.view',
        'BUILDER_COMMISSION.view', 'PROJECT_PERFORMANCE.view', 'INVENTORY_STATUS.view',
        'EMPLOYEE_PERFORMANCE.view', 'CITY_PERFORMANCE.view', 'CITY_COMPARISON.view',
        'TRIAL_BALANCE.view', 'PROFIT_LOSS.view', 'BALANCE_SHEET.view',
        'PARTY_LEDGER.view', 'EXPORT_HISTORY.view'
      );

    DROP MATERIALIZED VIEW IF EXISTS mv_lead_source_stats;
    DROP TABLE IF EXISTS report_export_history;
    DROP TABLE IF EXISTS saved_report_filters;
  `);
}
