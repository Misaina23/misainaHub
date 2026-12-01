import express from 'express';
import { apiGatewayRouter } from './router.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use('/api/v1', apiGatewayRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'operational', service: 'misainahub-api-gateway' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[MisainaHUB] Backend API Gateway listening on http://0.0.0.0:${PORT}`);
});
