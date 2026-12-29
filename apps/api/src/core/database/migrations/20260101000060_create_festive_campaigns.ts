import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS festive_campaigns (
      id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name             VARCHAR(160) NOT NULL,
      slug             VARCHAR(160) NOT NULL UNIQUE,
      theme_key        VARCHAR(40) NOT NULL DEFAULT 'none'
                         CHECK (theme_key IN ('none', 'diwali', 'holi', 'republic_day', 'independence_day', 'eid', 'christmas', 'new_year', 'custom')),
      logo_variant     VARCHAR(40) NOT NULL DEFAULT 'default'
                         CHECK (logo_variant IN ('default', 'diwali_deepak', 'holi_colors', 'tricolor', 'christmas', 'new_year', 'custom_image')),
      custom_logo_url  TEXT,
      banner_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
      banner_placement VARCHAR(30) NOT NULL DEFAULT 'top_ribbon'
                         CHECK (banner_placement IN ('top_ribbon', 'hero_badge', 'promo_card')),
      banner_headline  VARCHAR(200),
      banner_subtext   TEXT,
      banner_image_url TEXT,
      mobile_image_url TEXT,
      cta_label        VARCHAR(60),
      cta_url          TEXT,
      accent_color     VARCHAR(16),
      is_dismissible   BOOLEAN NOT NULL DEFAULT TRUE,
      starts_at        TIMESTAMPTZ NOT NULL,
      ends_at          TIMESTAMPTZ NOT NULL,
      priority         INT NOT NULL DEFAULT 0,
      is_active        BOOLEAN NOT NULL DEFAULT FALSE,
      created_by       BIGINT REFERENCES users(id) ON DELETE SET NULL,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_festive_campaigns_schedule
      ON festive_campaigns (is_active, starts_at, ends_at, priority DESC);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS festive_campaigns;
  `);
}
