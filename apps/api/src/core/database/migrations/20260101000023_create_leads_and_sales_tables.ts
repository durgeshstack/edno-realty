import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE leads (
      id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lead_code                   VARCHAR(30) NOT NULL UNIQUE,
      customer_id                 BIGINT NOT NULL REFERENCES customers(id),
      project_id                  BIGINT REFERENCES projects(id),
      city_id                     BIGINT NOT NULL REFERENCES cities(id),
      source                      VARCHAR(50) NOT NULL,
      source_partner_id           BIGINT REFERENCES partners(id),
      source_referral_code        VARCHAR(50),
      status                      VARCHAR(50) NOT NULL DEFAULT 'new',
      current_assigned_to         BIGINT REFERENCES users(id),
      assignment_queue            VARCHAR(20) DEFAULT 'call_center',
      duplicate_of_lead_id        BIGINT REFERENCES leads(id),
      duplicate_status            VARCHAR(20) DEFAULT 'none',
      attribution_type            VARCHAR(20) DEFAULT 'company',
      attribution_locked_until    TIMESTAMPTZ,
      notes                       TEXT,
      created_by                  BIGINT REFERENCES users(id),
      created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at                  TIMESTAMPTZ
    );

    CREATE INDEX idx_leads_customer    ON leads(customer_id);
    CREATE INDEX idx_leads_project     ON leads(project_id);
    CREATE INDEX idx_leads_city        ON leads(city_id);
    CREATE INDEX idx_leads_status      ON leads(status);
    CREATE INDEX idx_leads_assigned    ON leads(current_assigned_to);
    CREATE INDEX idx_leads_partner     ON leads(source_partner_id);
    CREATE INDEX idx_leads_duplicate   ON leads(duplicate_of_lead_id);
    CREATE INDEX idx_leads_source      ON leads(source);

    CREATE TABLE lead_status_history (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lead_id         BIGINT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      from_status     VARCHAR(50),
      to_status       VARCHAR(50) NOT NULL,
      changed_by      BIGINT REFERENCES users(id),
      notes           TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_lsh_lead ON lead_status_history(lead_id);

    CREATE TABLE lead_followups (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lead_id             BIGINT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      user_id             BIGINT NOT NULL REFERENCES users(id),
      type                VARCHAR(20) NOT NULL,
      outcome             VARCHAR(50),
      notes               TEXT,
      next_followup_at    TIMESTAMPTZ,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_lf_lead ON lead_followups(lead_id);
    CREATE INDEX idx_lf_user ON lead_followups(user_id);
    CREATE INDEX idx_lf_next ON lead_followups(next_followup_at);

    CREATE TABLE lead_assignments (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lead_id             BIGINT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      assigned_to         BIGINT NOT NULL REFERENCES users(id),
      assigned_by         BIGINT REFERENCES users(id),
      assignment_type     VARCHAR(20) NOT NULL DEFAULT 'auto',
      action_deadline     TIMESTAMPTZ,
      reassigned_at       TIMESTAMPTZ,
      reassign_reason     TEXT,
      escalated_at        TIMESTAMPTZ,
      escalated_to        BIGINT REFERENCES users(id),
      sla_breached        BOOLEAN NOT NULL DEFAULT FALSE,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_la_lead     ON lead_assignments(lead_id);
    CREATE INDEX idx_la_assigned ON lead_assignments(assigned_to);
    CREATE INDEX idx_la_deadline ON lead_assignments(action_deadline);

    CREATE TABLE site_visits (
      id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      site_visit_code             VARCHAR(30) NOT NULL UNIQUE,
      lead_id                     BIGINT NOT NULL REFERENCES leads(id),
      project_id                  BIGINT NOT NULL REFERENCES projects(id),
      scheduled_date              DATE NOT NULL,
      scheduled_time              TIME,
      assigned_sales_executive    BIGINT REFERENCES users(id),
      status                      VARCHAR(20) NOT NULL DEFAULT 'scheduled',
      feedback                    TEXT,
      created_by                  BIGINT REFERENCES users(id),
      created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_sv_lead     ON site_visits(lead_id);
    CREATE INDEX idx_sv_exec     ON site_visits(assigned_sales_executive);
    CREATE INDEX idx_sv_schedule ON site_visits(scheduled_date);

    CREATE TABLE communications (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      entity_type     VARCHAR(30) NOT NULL,
      entity_id       BIGINT NOT NULL,
      channel         VARCHAR(20) NOT NULL,
      direction       VARCHAR(10) NOT NULL,
      content         TEXT,
      provider_ref    VARCHAR(100),
      duration        INT,
      recording_url   TEXT,
      status          VARCHAR(20),
      user_id         BIGINT REFERENCES users(id),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_comm_entity   ON communications(entity_type, entity_id);
    CREATE INDEX idx_comm_channel  ON communications(channel);
    CREATE INDEX idx_comm_created  ON communications(created_at DESC);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('communications');
  await knex.schema.dropTableIfExists('site_visits');
  await knex.schema.dropTableIfExists('lead_assignments');
  await knex.schema.dropTableIfExists('lead_followups');
  await knex.schema.dropTableIfExists('lead_status_history');
  await knex.schema.dropTableIfExists('leads');
}
