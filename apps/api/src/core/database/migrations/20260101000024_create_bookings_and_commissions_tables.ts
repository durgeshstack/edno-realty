import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE bookings (
      id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      booking_code                VARCHAR(30) NOT NULL UNIQUE,
      lead_id                     BIGINT NOT NULL REFERENCES leads(id),
      customer_id                 BIGINT NOT NULL REFERENCES customers(id),
      project_id                  BIGINT NOT NULL REFERENCES projects(id),
      unit_id                     BIGINT NOT NULL REFERENCES units(id),
      partner_id                  BIGINT REFERENCES partners(id),
      sales_exec_id               BIGINT REFERENCES users(id),
      call_center_exec_id         BIGINT REFERENCES users(id),
      booking_date                DATE NOT NULL,
      booking_amount              DECIMAL(15,2),
      total_value                 DECIMAL(15,2),
      agreement_value             DECIMAL(15,2),
      status                      VARCHAR(30) NOT NULL DEFAULT 'pending',
      builder_confirmed_at        TIMESTAMPTZ,
      builder_confirmed_by        BIGINT REFERENCES users(id),
      crm_verified_at             TIMESTAMPTZ,
      crm_verified_by             BIGINT REFERENCES users(id),
      cancellation_date           DATE,
      cancellation_reason         TEXT,
      created_by                  BIGINT REFERENCES users(id),
      created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_bookings_lead     ON bookings(lead_id);
    CREATE INDEX idx_bookings_customer ON bookings(customer_id);
    CREATE INDEX idx_bookings_project  ON bookings(project_id);
    CREATE INDEX idx_bookings_unit     ON bookings(unit_id);
    CREATE INDEX idx_bookings_partner  ON bookings(partner_id);
    CREATE INDEX idx_bookings_status   ON bookings(status);

    CREATE TABLE booking_status_history (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      booking_id      BIGINT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      from_status     VARCHAR(30),
      to_status       VARCHAR(30) NOT NULL,
      changed_by      BIGINT REFERENCES users(id),
      notes           TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_bsh_booking ON booking_status_history(booking_id);

    CREATE TABLE builder_commissions (
      id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      builder_id              BIGINT NOT NULL REFERENCES builders(id),
      project_id              BIGINT NOT NULL REFERENCES projects(id),
      booking_id              BIGINT NOT NULL REFERENCES bookings(id),
      type                    VARCHAR(20) NOT NULL DEFAULT 'receivable',
      expected_amount         DECIMAL(15,2) NOT NULL,
      received_amount         DECIMAL(15,2) DEFAULT 0,
      received_date           DATE,
      status                  VARCHAR(20) NOT NULL DEFAULT 'pending',
      entry_by                BIGINT REFERENCES users(id),
      notes                   TEXT,
      created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_bc_booking ON builder_commissions(booking_id);
    CREATE INDEX idx_bc_builder ON builder_commissions(builder_id);
    CREATE INDEX idx_bc_status  ON builder_commissions(status);

    CREATE TABLE partner_commissions (
      id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      partner_id                  BIGINT NOT NULL REFERENCES partners(id),
      booking_id                  BIGINT NOT NULL REFERENCES bookings(id),
      commission_rule_id          BIGINT NOT NULL REFERENCES commission_rules(id),
      base_amount                 DECIMAL(15,2) NOT NULL,
      applicable_rate             DECIMAL(5,2) NOT NULL,
      calculated_amount           DECIMAL(15,2) NOT NULL,
      bonus_amount                DECIMAL(15,2) DEFAULT 0,
      total_amount                DECIMAL(15,2) NOT NULL,
      calculation_snapshot        JSONB NOT NULL,
      status                      VARCHAR(30) NOT NULL DEFAULT 'calculated',
      builder_commission_id       BIGINT REFERENCES builder_commissions(id),
      created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_pc_partner  ON partner_commissions(partner_id);
    CREATE INDEX idx_pc_booking  ON partner_commissions(booking_id);
    CREATE INDEX idx_pc_status   ON partner_commissions(status);
    CREATE INDEX idx_pc_bc       ON partner_commissions(builder_commission_id);

    CREATE TABLE partner_payouts (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      payout_code         VARCHAR(30) NOT NULL UNIQUE,
      partner_id          BIGINT NOT NULL REFERENCES partners(id),
      total_amount        DECIMAL(15,2) NOT NULL,
      clawback_deduction  DECIMAL(15,2) NOT NULL DEFAULT 0,
      net_amount          DECIMAL(15,2) NOT NULL,
      payment_mode        VARCHAR(30),
      reference           VARCHAR(100),
      status              VARCHAR(20) NOT NULL DEFAULT 'pending',
      approved_by         BIGINT REFERENCES users(id),
      paid_by             BIGINT REFERENCES users(id),
      payout_date         DATE,
      notes               TEXT,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_pp_partner ON partner_payouts(partner_id);
    CREATE INDEX idx_pp_status  ON partner_payouts(status);

    CREATE TABLE commission_clawbacks (
      id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      partner_commission_id   BIGINT NOT NULL REFERENCES partner_commissions(id),
      partner_id              BIGINT NOT NULL REFERENCES partners(id),
      booking_id              BIGINT NOT NULL REFERENCES bookings(id),
      amount                  DECIMAL(15,2) NOT NULL,
      reason                  VARCHAR(100) NOT NULL,
      applied_to_payout_id    BIGINT REFERENCES partner_payouts(id),
      status                  VARCHAR(20) NOT NULL DEFAULT 'pending',
      created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_cc_partner ON commission_clawbacks(partner_id);
    CREATE INDEX idx_cc_status  ON commission_clawbacks(status);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('commission_clawbacks');
  await knex.schema.dropTableIfExists('partner_payouts');
  await knex.schema.dropTableIfExists('partner_commissions');
  await knex.schema.dropTableIfExists('builder_commissions');
  await knex.schema.dropTableIfExists('booking_status_history');
  await knex.schema.dropTableIfExists('bookings');
}
