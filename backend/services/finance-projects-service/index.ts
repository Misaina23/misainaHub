import express from 'express';
import { getPgServiceConfig } from '../../shared/pgPool.ts';

const app = express();
app.use(express.json());

const pgConfig = getPgServiceConfig('finance_svc');
const PORT = Number(process.env.PORT || 4005);

app.get('/health', (_req, res) => {
  res.json({
    service: 'finance-projects-service',
    status: 'healthy',
    database: `${pgConfig.host}:${pgConfig.port}/${pgConfig.database} (schema: ${pgConfig.schema})`,
    accountingStandard: 'PCG 2005 Madagascar',
  });
});

if (process.env.STANDALONE_SERVICE === 'true') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[finance-projects-service] listening on port ${PORT}`);
  });
}

export default app;
