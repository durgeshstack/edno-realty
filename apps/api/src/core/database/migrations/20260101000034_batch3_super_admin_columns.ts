import type { Knex } from 'knex';

/**
 * Migration 34: Additive columns and workflow history/queue tables
 * required by Super Admin Batch 3 modules (Builders, Partners, Projects,
 * Inventory Verification, Bookings).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE builders
      ADD COLUMN IF NOT EXISTS twofa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS invite_sent_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS invite_expires_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS invite_completed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS invite_resends INT NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS invite_token VARCHAR(128),
      ADD COLUMN IF NOT EXISTS agreement_document_name VARCHAR(255);

    ALTER TABLE partners
      ADD COLUMN IF NOT EXISTS referral_code VARCHAR(64),
      ADD COLUMN IF NOT EXISTS business_name VARCHAR(255),
      ADD COLUMN IF NOT EXISTS gstin VARCHAR(32),
      ADD COLUMN IF NOT EXISTS business_address TEXT,
      ADD COLUMN IF NOT EXISTS rera_agent_number VARCHAR(100),
      ADD COLUMN IF NOT EXISTS twofa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS invite_token VARCHAR(128),
      ADD COLUMN IF NOT EXISTS invite_resends INT NOT NULL DEFAULT 0;

    ALTER TABLE partner_registration_requests
      ADD COLUMN IF NOT EXISTS reference_code VARCHAR(64),
      ADD COLUMN IF NOT EXISTS business_name VARCHAR(255),
      ADD COLUMN IF NOT EXISTS gstin VARCHAR(32),
      ADD COLUMN IF NOT EXISTS business_address TEXT,
      ADD COLUMN IF NOT EXISTS rera_agent_number VARCHAR(100),
      ADD COLUMN IF NOT EXISTS city_preferences JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS internal_notes TEXT;

    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(150),
      ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS unpublished_by VARCHAR(150),
      ADD COLUMN IF NOT EXISTS unpublished_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS unpublished_reason TEXT,
      ADD COLUMN IF NOT EXISTS archived_by VARCHAR(150),
      ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS archived_reason TEXT,
      ADD COLUMN IF NOT EXISTS internal_notes TEXT;

    ALTER TABLE project_media
      ADD COLUMN IF NOT EXISTS label VARCHAR(255),
      ADD COLUMN IF NOT EXISTS file_name VARCHAR(255);

    CREATE TABLE IF NOT EXISTS project_review_history (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      from_status VARCHAR(40) NOT NULL,
      to_status VARCHAR(40) NOT NULL,
      action VARCHAR(40) NOT NULL,
      actor_type VARCHAR(30) NOT NULL,
      actor_name VARCHAR(150) NOT NULL,
      reason TEXT,
      internal_notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_project_review_history_project_id ON project_review_history(project_id, created_at DESC);

    ALTER TABLE units
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(150);

    CREATE TABLE IF NOT EXISTS unit_change_requests (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      builder_id BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
      city_id BIGINT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
      unit_id BIGINT REFERENCES units(id) ON DELETE SET NULL,
      unit_number VARCHAR(64) NOT NULL,
      change_type VARCHAR(30) NOT NULL CHECK (change_type IN ('price', 'status', 'new_unit', 'removal')),
      old_value JSONB,
      new_value JSONB,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected', 'superseded')),
      superseded_at TIMESTAMPTZ,
      bulk_id VARCHAR(100),
      reviewed_by VARCHAR(150),
      reviewed_at TIMESTAMPTZ,
      rejection_reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_unit_change_requests_status ON unit_change_requests(status, submitted_at DESC);

    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS booking_sequence INT NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS notes TEXT,
      ADD COLUMN IF NOT EXISTS builder_action_deadline TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS builder_reminder_count INT NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS builder_rejection_reason TEXT,
      ADD COLUMN IF NOT EXISTS crm_rejection_reason TEXT,
      ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cancelled_by VARCHAR(150),
      ADD COLUMN IF NOT EXISTS cancellation_category VARCHAR(60),
      ADD COLUMN IF NOT EXISTS clawback_status VARCHAR(30) NOT NULL DEFAULT 'none',
      ADD COLUMN IF NOT EXISTS commission_status VARCHAR(40) NOT NULL DEFAULT 'pending_booking_confirmation',
      ADD COLUMN IF NOT EXISTS commission_amount NUMERIC(14,2) NOT NULL DEFAULT 0;

    CREATE TABLE IF NOT EXISTS booking_documents (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      booking_id BIGINT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      doc_type VARCHAR(40) NOT NULL,
      file_name VARCHAR(255) NOT NULL,
      file_url TEXT NOT NULL,
      uploaded_by VARCHAR(150) NOT NULL,
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_booking_documents_booking_id ON booking_documents(booking_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS booking_documents;
    DROP TABLE IF EXISTS unit_change_requests;
    DROP TABLE IF EXISTS project_review_history;

    ALTER TABLE bookings
      DROP COLUMN IF EXISTS commission_amount,
      DROP COLUMN IF EXISTS commission_status,
      DROP COLUMN IF EXISTS clawback_status,
      DROP COLUMN IF EXISTS cancellation_category,
      DROP COLUMN IF EXISTS cancelled_by,
      DROP COLUMN IF EXISTS cancelled_at,
      DROP COLUMN IF EXISTS confirmed_at,
      DROP COLUMN IF EXISTS crm_rejection_reason,
      DROP COLUMN IF EXISTS builder_rejection_reason,
      DROP COLUMN IF EXISTS builder_reminder_count,
      DROP COLUMN IF EXISTS builder_action_deadline,
      DROP COLUMN IF EXISTS notes,
      DROP COLUMN IF EXISTS booking_sequence;

    ALTER TABLE units
      DROP COLUMN IF EXISTS deleted_by,
      DROP COLUMN IF EXISTS deleted_at;

    ALTER TABLE project_media
      DROP COLUMN IF EXISTS file_name,
      DROP COLUMN IF EXISTS label;

    ALTER TABLE projects
      DROP COLUMN IF EXISTS internal_notes,
      DROP COLUMN IF EXISTS archived_reason,
      DROP COLUMN IF EXISTS archived_at,
      DROP COLUMN IF EXISTS archived_by,
      DROP COLUMN IF EXISTS unpublished_reason,
      DROP COLUMN IF EXISTS unpublished_at,
      DROP COLUMN IF EXISTS unpublished_by,
      DROP COLUMN IF EXISTS published_at,
      DROP COLUMN IF EXISTS reviewed_at,
      DROP COLUMN IF EXISTS reviewed_by,
      DROP COLUMN IF EXISTS submitted_at;

    ALTER TABLE partner_registration_requests
      DROP COLUMN IF EXISTS internal_notes,
      DROP COLUMN IF EXISTS city_preferences,
      DROP COLUMN IF EXISTS rera_agent_number,
      DROP COLUMN IF EXISTS business_address,
      DROP COLUMN IF EXISTS gstin,
      DROP COLUMN IF EXISTS business_name,
      DROP COLUMN IF EXISTS reference_code;

    ALTER TABLE partners
      DROP COLUMN IF EXISTS invite_resends,
      DROP COLUMN IF EXISTS invite_token,
      DROP COLUMN IF EXISTS twofa_enabled,
      DROP COLUMN IF EXISTS rera_agent_number,
      DROP COLUMN IF EXISTS business_address,
      DROP COLUMN IF EXISTS gstin,
      DROP COLUMN IF EXISTS business_name,
      DROP COLUMN IF EXISTS referral_code;

    ALTER TABLE builders
      DROP COLUMN IF EXISTS agreement_document_name,
      DROP COLUMN IF EXISTS invite_token,
      DROP COLUMN IF EXISTS invite_resends,
      DROP COLUMN IF EXISTS invite_completed_at,
      DROP COLUMN IF EXISTS invite_expires_at,
      DROP COLUMN IF EXISTS invite_sent_at,
      DROP COLUMN IF EXISTS twofa_enabled;
  `);
}
