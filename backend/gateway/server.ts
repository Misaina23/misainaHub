import 'dotenv/config';
import express from 'express';
import { apiGatewayRouter } from './router.ts';
import {
  ensurePlatformOrganization,
  processPlatformSubscriptionReminders,
} from '../shared/store.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const allowedOrigins = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.header('origin');
  if (origin && allowedOrigins.includes(origin)) {
    res.vary('Origin');
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
  }
  next();
});

ensurePlatformOrganization();
processPlatformSubscriptionReminders();
const subscriptionReminderTimer = setInterval(() => {
  try {
    processPlatformSubscriptionReminders();
  } catch (error) {
    console.error(
      '[Platform subscriptions] Reminder processing failed:',
      error instanceof Error ? error.message : 'Erreur inconnue.'
    );
  }
}, 24 * 60 * 60 * 1000);
subscriptionReminderTimer.unref();
app.use('/api/v1', apiGatewayRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'operational', service: 'misainahub-api-gateway' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[MisainaHUB] Backend API Gateway listening on http://0.0.0.0:${PORT}`);
});
