import type express from 'express';
import { Router } from 'express';
import { sha256Hex } from '../crypto/vcEngine.ts';
import { requireFirebaseAuth } from '../middleware/auth.ts';

export const prodRouter = Router();

prodRouter.post('/crypto/hash-evidence', requireFirebaseAuth, (req, res) => {
  const user = (req as express.Request & { firebaseUser?: { uid: string } }).firebaseUser!;
  const eventType = String(req.body?.eventType || 'GOVERNANCE_ACTION');
  const payload = req.body?.payload ?? {};
  const prevHash = String(req.body?.prevHash || 'GENESIS_PROD_0000');
  const payloadHash = sha256Hex(JSON.stringify(payload));
  const recordHash = sha256Hex(JSON.stringify({ actorUid: user.uid, eventType, payloadHash, prevHash }));
  res.json({ payloadHash, recordHash });
});
