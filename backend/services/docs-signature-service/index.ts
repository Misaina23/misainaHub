import express from 'express';
import { getPgServiceConfig } from '../../shared/pgPool.ts';

const app = express();
app.use(express.json());

const pgConfig = getPgServiceConfig('docs_svc');
const PORT = Number(process.env.PORT || 4007);

app.get('/health', (_req, res) => {
  res.json({
    service: 'docs-signature-service',
    status: 'healthy',
    database: `${pgConfig.host}:${pgConfig.port}/${pgConfig.database} (schema: ${pgConfig.schema})`,
    engine: 'Document Exchange · Auto First-Name SVG Signature · Online Stamp Overlay',
  });
});

if (process.env.STANDALONE_SERVICE === 'true') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[docs-signature-service] listening on port ${PORT}`);
  });
}

export default app;
