// ============================================================================
// MisainaHUB — PostgreSQL Connection Config for Docker Microservices
// Used by standalone Docker service containers (hr-payroll, sales-crm, etc.)
// ============================================================================

export interface PgServiceConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  schema: string;
  maxConnections: number;
}

export function getPgServiceConfig(schema: string): PgServiceConfig {
  return {
    host: process.env.PGHOST || 'postgres',
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || 'misainahub_erp',
    user: process.env.PGUSER || 'misainahub_app',
    password: process.env.PGPASSWORD || 'change_me_in_production',
    schema,
    maxConnections: Number(process.env.PG_POOL_MAX || 15),
  };
}
