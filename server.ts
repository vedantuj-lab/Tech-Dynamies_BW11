import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { authRouter } from './src/server/routes/authRoutes.ts';
import { demoRouter } from './src/server/routes/demoRoutes.ts';
import { openapiRouter } from './src/server/routes/openapiRoutes.ts';
import { prodRouter } from './src/server/routes/prodRoutes.ts';

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'niyamsetu-site-trust',
    runtime: 'nodejs-express-vite',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', openapiRouter);
app.use('/api/auth', authRouter);
app.use('/api/demo', demoRouter);
app.use('/api/prod', prodRouter);

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NIYAMSETU – SITE TRUST modular monolith listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
