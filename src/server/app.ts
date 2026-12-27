import express from 'express';
import { authRouter } from './routes/authRoutes.ts';
import { demoRouter } from './routes/demoRoutes.ts';
import { openapiRouter } from './routes/openapiRoutes.ts';
import { prodRouter } from './routes/prodRoutes.ts';

export const app = express();
app.use(express.json({ limit: '1mb' }));

app.get(['/api/health', '/health'], (_req, res) => {
  res.json({
    status: 'ok',
    service: 'niyamsetu-site-trust',
    runtime: 'nodejs-express-vite',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/auth', authRouter);

app.use('/api/demo', demoRouter);
app.use('/demo', demoRouter);

app.use('/api/prod', prodRouter);
app.use('/prod', prodRouter);

app.use('/api', openapiRouter);
app.use('/', openapiRouter);

export default app;
