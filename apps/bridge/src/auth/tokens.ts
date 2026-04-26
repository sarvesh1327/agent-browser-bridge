import type { Request, Response, NextFunction } from 'express';
import type { PairingManager } from './pairing.js';

/**
 * Express middleware that requires a valid access token on all routes.
 * Token is expected in the Authorization header as: Bearer <token>
 */
export function authMiddleware(pairingManager: PairingManager) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing or invalid authorization header' });
      return;
    }

    const token = authHeader.slice(7);
    const client = pairingManager.validateToken(token);
    if (!client) {
      res.status(401).json({ error: 'Invalid or expired access token' });
      return;
    }

    // Attach client info to request for downstream use
    (req as any).pairedClient = client;
    next();
  };
}
