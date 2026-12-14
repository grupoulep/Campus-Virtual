import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getActiveCampusSessionByTokenHash } from '../db/campusQueries.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthenticatedPrincipal {
  uid: string;
  email: string;
  cedula?: string;
  authSource: 'campus_session' | 'firebase';
  sessionTokenHash?: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedPrincipal;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty token' });
    return;
  }

  if (token.startsWith('ulep_')) {
    try {
      const tokenHash = hashSessionToken(token);
      const session = await getActiveCampusSessionByTokenHash(tokenHash);
      if (!session) {
        res.status(401).json({ error: 'Sesión expirada o inválida. Inicia sesión con un nuevo código.' });
        return;
      }
      req.user = {
        uid: session.uid,
        email: session.email,
        cedula: session.cedula,
        authSource: 'campus_session',
        sessionTokenHash: tokenHash,
      };
      next();
      return;
    } catch (error) {
      console.error('Error verifying campus session token:', error);
      res.status(401).json({ error: 'No fue posible validar tu sesión.' });
      return;
    }
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email ?? '',
      authSource: 'firebase',
    };
    next();
  } catch (error) {
    console.error('Error verifying auth token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

