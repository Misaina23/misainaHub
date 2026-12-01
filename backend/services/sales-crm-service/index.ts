import express from 'express';
import { getPgServiceConfig } from '../../shared/pgPool.ts';

const app = express();
app.use(express.json());

const pgConfig = getPgServiceConfig('sales_svc');
const PORT = Number(process.env.PORT || 4003);

app.get('/health', (_req, res) => {
  res.json({
    service: 'sales-crm-service',
    status: 'healthy',
    database: `${pgConfig.host}:${pgConfig.port}/${pgConfig.database} (schema: ${pgConfig.schema})`,
    mobileMoneyProviders: ['MVola', 'Orange Money', 'Airtel Money'],
  });
});

if (process.env.STANDALONE_SERVICE === 'true') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[sales-crm-service] listening on port ${PORT}`);
  });
}

export default app;
