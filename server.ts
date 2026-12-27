import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { app } from './src/server/app.ts';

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

  const PORT = process.env['PORT'] ? parseInt(process.env['PORT'], 10) : 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NIYAMSETU – SITE TRUST modular monolith listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
