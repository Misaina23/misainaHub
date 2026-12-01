import express from 'express';
import { calculateMadagascarPayroll } from '../../shared/taxEngine.ts';
import { getPgServiceConfig } from '../../shared/pgPool.ts';

const app = express();
app.use(express.json());

const pgConfig = getPgServiceConfig('hr_svc');
const PORT = Number(process.env.PORT || 4002);

app.get('/health', (_req, res) => {
  res.json({
    service: 'hr-payroll-service',
    status: 'healthy',
    database: `${pgConfig.host}:${pgConfig.port}/${pgConfig.database} (schema: ${pgConfig.schema})`,
  });
});

app.post('/payroll/calculate', (req, res) => {
  const grossSalaryMga = Number(req.body?.grossSalaryMga ?? 0);
  const dependents = Number(req.body?.dependents ?? 0);
  res.json(calculateMadagascarPayroll({ grossSalaryMga, dependents }));
});

if (process.env.STANDALONE_SERVICE === 'true') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[hr-payroll-service] listening on port ${PORT}`);
  });
}

export default app;
