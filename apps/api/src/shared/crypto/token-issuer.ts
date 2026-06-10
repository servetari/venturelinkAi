import jwt, { type JwtPayload } from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../errors/index.js';

export interface AccessClaims extends JwtPayload {
  sub: string;       // user id
  role: 'STARTUP' | 'INVESTOR' | 'ADMIN';
  jti: string;
}

export interface RefreshClaims extends JwtPayload {
  sub: string;
  family: string;
  jti: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
  refreshJti: string;
  refreshFamily: string;
}

const ACCESS_AUD = 'venturelink:access';
const REFRESH_AUD = 'venturelink:refresh';

export class TokenIssuer {
  signAccess(userId: string, role: AccessClaims['role']): { token: string; jti: string; exp: Date } {
    const jti = uuidv4();
    const expSeconds = env.JWT_ACCESS_TTL;
    const token = jwt.sign({ sub: userId, role, jti }, env.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: expSeconds,
      audience: ACCESS_AUD,
    });
    return { token, jti, exp: new Date(Date.now() + expSeconds * 1000) };
  }

  signRefresh(
    userId: string,
    family?: string,
  ): { token: string; jti: string; family: string; exp: Date } {
    const jti = uuidv4();
    const fam = family ?? uuidv4();
    const expSeconds = env.JWT_REFRESH_TTL;
    const token = jwt.sign({ sub: userId, family: fam, jti }, env.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: expSeconds,
      audience: REFRESH_AUD,
    });
    return { token, jti, family: fam, exp: new Date(Date.now() + expSeconds * 1000) };
  }

  issuePair(userId: string, role: AccessClaims['role'], family?: string): TokenPair {
    const access = this.signAccess(userId, role);
    const refresh = this.signRefresh(userId, family);
    return {
      accessToken: access.token,
      refreshToken: refresh.token,
      accessExpiresAt: access.exp,
      refreshExpiresAt: refresh.exp,
      refreshJti: refresh.jti,
      refreshFamily: refresh.family,
    };
  }

  verifyAccess(token: string): AccessClaims {
    try {
      return jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
        audience: ACCESS_AUD,
      }) as AccessClaims;
    } catch {
      throw new UnauthorizedError('Invalid or expired access token');
    }
  }

  verifyRefresh(token: string): RefreshClaims {
    try {
      return jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
        audience: REFRESH_AUD,
      }) as RefreshClaims;
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
  }
}

export const tokenIssuer = new TokenIssuer();
