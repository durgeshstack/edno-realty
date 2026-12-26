import type { Knex } from 'knex';

const SEED_UNIT_TYPES: Record<string, string[]> = {
  APARTMENT: ['1 BHK', '2 BHK', '3 BHK', '4 BHK', '5 BHK', 'Studio', 'Duplex'],
  PENTHOUSE: ['3 BHK Penthouse', '4 BHK Penthouse', '5+ BHK Penthouse', 'Duplex Penthouse'],
  VILLA_INDEPENDENT_HOUSE: ['2 BHK Villa', '3 BHK Villa', '4 BHK Villa', '5+ BHK Villa', 'Independent House', 'Row House'],
  PLOT: ['Residential Plot', 'Corner Plot', 'Park-Facing Plot'],
  OFFICE: ['Office Space', 'Co-working Cabin', 'Executive Suite', 'IT/ITES Floor Plate'],
  SHOP: ['Retail Shop', 'Corner Shop', 'Kiosk', 'Anchor Shop'],
  SHOWROOM: ['Showroom', 'Double-Height Showroom', 'Flagship Showroom'],
  MALL: ['Mall Shop', 'Food Court Unit', 'Anchor Store', 'Kiosk'],
  WAREHOUSE: ['Warehouse Bay', 'Cold Storage', 'Godown Unit'],
  HOSPITALITY: ['Hotel Room', 'Suite', 'Serviced Apartment', 'Banquet Space'],
  INSTITUTIONAL: ['Institutional Block', 'Training Center', 'Clinic / Lab'],
  COMMERCIAL_PLOT: ['Commercial Plot', 'Corner Commercial Plot'],
  FACTORY: ['Factory Unit', 'Manufacturing Plant', 'Assembly Unit'],
  INDUSTRIAL_SHED: ['Industrial Shed', 'PEB Shed', 'Light Industrial Unit'],
  INDUSTRIAL_PLOT: ['Industrial Plot', 'Corner Industrial Plot'],
  LOGISTICS_PARK: ['Logistics Bay', 'Distribution Center', 'Dock Unit'],
};

function toCode(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_unit_types (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      sub_category_id BIGINT NOT NULL REFERENCES project_sub_categories(id) ON DELETE CASCADE,
      code            VARCHAR(80) NOT NULL,
      name            VARCHAR(120) NOT NULL,
      sort_order      INT NOT NULL DEFAULT 0,
      is_active       BOOLEAN NOT NULL DEFAULT TRUE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (sub_category_id, code)
    );

    CREATE INDEX IF NOT EXISTS idx_put_sub_category ON project_unit_types(sub_category_id);
  `);

  const subRows = (await knex('project_sub_categories').select('id', 'code')) as Array<{
    id: number | string;
    code: string;
  }>;

  const inserts: Array<{
    sub_category_id: number;
    code: string;
    name: string;
    sort_order: number;
  }> = [];

  for (const sc of subRows) {
    const types = SEED_UNIT_TYPES[String(sc.code)];
    if (!types) continue;
    types.forEach((name, idx) => {
      inserts.push({
        sub_category_id: Number(sc.id),
        code: toCode(name),
        name,
        sort_order: idx + 1,
      });
    });
  }

  if (inserts.length > 0) {
    await knex('project_unit_types')
      .insert(inserts)
      .onConflict(['sub_category_id', 'code'])
      .merge(['name', 'sort_order', 'updated_at']);
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_put_sub_category;
    DROP TABLE IF EXISTS project_unit_types;
  `);
}
