import express from 'express';
import { getPgServiceConfig } from '../../shared/pgPool.ts';

const app = express();
app.use(express.json());

const pgConfig = getPgServiceConfig('bigdata_svc');
const PORT = Number(process.env.PORT || 4006);

app.get('/health', (_req, res) => {
  res.json({
    service: 'bigdata-analytics-service',
    status: 'healthy',
    database: `${pgConfig.host}:${pgConfig.port}/${pgConfig.database} (schema: ${pgConfig.schema})`,
    engine: 'CDC Streams -> Aggregation Workers -> Predictive MGA Engine',
  });
});

if (process.env.STANDALONE_SERVICE === 'true') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[bigdata-analytics-service] listening on port ${PORT}`);
  });
}

export default app;
