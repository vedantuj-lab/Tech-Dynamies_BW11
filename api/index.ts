import type { VercelRequest, VercelResponse } from '@vercel/node';
import app from '../src/server/app.ts';

export default function handler(req: VercelRequest, res: VercelResponse) {
  return app(req, res);
}
