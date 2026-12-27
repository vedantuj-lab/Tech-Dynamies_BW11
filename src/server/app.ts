import express from 'express';
import { authRouter } from './routes/authRoutes';
import { demoRouter } from './routes/demoRoutes';
import { openapiRouter } from './routes/openapiRoutes';
import { prodRouter } from './routes/prodRoutes';

export const app = express();
app.use(express.json({ limit: '1mb' }));

// CORS middleware for Vercel deployment
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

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

// Fallback 404 handler for unmatched API routes
app.use((req, res) => {
  res.status(404).json({
    error: 'API endpoint not found.',
    path: req.url,
    method: req.method,
  });
});

// Fallback 500 handler for unhandled errors
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({
    error: err?.message || 'Internal Server Error',
  });
});

export default app;
