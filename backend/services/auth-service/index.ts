import express from 'express';
import { getPgServiceConfig } from '../../shared/pgPool.ts';

const app = express();
app.use(express.json());

const pgConfig = getPgServiceConfig('auth_svc');
const PORT = Number(process.env.PORT || 4001);

app.get('/health', (_req, res) => {
  res.json({
    service: 'auth-service',
    status: 'healthy',
    database: `${pgConfig.host}:${pgConfig.port}/${pgConfig.database} (schema: ${pgConfig.schema})`,
  });
});

app.post('/auth/verify-rbac', (req, res) => {
  const { role, resource, action } = req.body ?? {};
  const matrix: Record<string, string[]> = {
    admin: ['*'],
    hr_manager: ['hr:read', 'hr:write', 'payroll:compute', 'leaves:approve'],
    accountant: ['finance:read', 'finance:write', 'invoices:pay', 'payroll:read'],
    sales_rep: ['crm:read', 'crm:write', 'invoices:create'],
  };
  const allowed = matrix[role] || [];
  const granted = allowed.includes('*') || allowed.includes(`${resource}:${action}`);
  res.json({ granted, role, resource, action });
});

if (process.env.STANDALONE_SERVICE === 'true') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[auth-service] listening on port ${PORT}`);
  });
}

export default app;
