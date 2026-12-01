import express from 'express';
import { getPgServiceConfig } from '../../shared/pgPool.ts';

const app = express();
app.use(express.json());

const pgConfig = getPgServiceConfig('inventory_svc');
const PORT = Number(process.env.PORT || 4004);

app.get('/health', (_req, res) => {
  res.json({
    service: 'inventory-service',
    status: 'healthy',
    database: `${pgConfig.host}:${pgConfig.port}/${pgConfig.database} (schema: ${pgConfig.schema})`,
    warehouses: ['Antananarivo - Analakely', 'Tamatave - Port', 'Antsirabe - Zone Ind.'],
  });
});

if (process.env.STANDALONE_SERVICE === 'true') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[inventory-service] listening on port ${PORT}`);
  });
}

export default app;
