import {
  PrismaInvestorRepository,
  PrismaRefreshTokenRepository,
  PrismaUserRepository,
  type IUserRepository,
} from './auth.repository.js';
import { passwordHasher } from '../../shared/crypto/password-hasher.js';
import { tokenIssuer, type TokenPair } from '../../shared/crypto/token-issuer.js';
import { ConflictError, UnauthorizedError, ValidationError } from '../../shared/errors/index.js';
import type { Role, User } from '@prisma/client';

export interface RegisterStartupInput {
  email: string;
  password: string;
}
export interface RegisterInvestorInput {
  email: string;
  password: string;
  companyName: string;
}
export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  user: Pick<User, 'id' | 'email' | 'role' | 'status'>;
  tokens: TokenPair;
}

export class AuthService {
  constructor(
    private readonly users: IUserRepository = new PrismaUserRepository(),
    private readonly refreshTokens = new PrismaRefreshTokenRepository(),
    private readonly investors = new PrismaInvestorRepository(),
  ) {}

  async registerStartup(input: RegisterStartupInput): Promise<AuthResult> {
    return this.register(input.email, input.password, 'STARTUP');
  }

  async registerInvestor(input: RegisterInvestorInput): Promise<AuthResult> {
    const result = await this.register(input.email, input.password, 'INVESTOR');
    await this.investors.upsert(result.user.id, { companyName: input.companyName });
    return result;
  }

  private async register(email: string, password: string, role: Role): Promise<AuthResult> {
    if (password.length < 8) throw new ValidationError('password must be at least 8 characters');
    const existing = await this.users.findByEmail(email);
    if (existing) throw new ConflictError('email already registered');
    const passwordHash = await passwordHasher.hash(password);
    const user = await this.users.create({ email, passwordHash, role, status: 'ACTIVE' });
    const tokens = await this.issueAndPersist(user.id, role);
    return { user: { id: user.id, email: user.email, role: user.role, status: user.status }, tokens };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.users.findByEmail(input.email);
    if (!user) throw new UnauthorizedError('invalid credentials');
    if (user.status === 'SUSPENDED') throw new UnauthorizedError('account suspended');
    const ok = await passwordHasher.verify(user.passwordHash, input.password);
    if (!ok) throw new UnauthorizedError('invalid credentials');
    const tokens = await this.issueAndPersist(user.id, user.role);
    return { user: { id: user.id, email: user.email, role: user.role, status: user.status }, tokens };
  }

  async refresh(token: string): Promise<TokenPair> {
    const claims = tokenIssuer.verifyRefresh(token);
    const stored = await this.refreshTokenLookup(claims.jti);
    if (!stored || stored.revoked) {
      // Reuse detection — burn the whole family for safety.
      await this.refreshTokens.revokeFamily(claims.family);
      throw new UnauthorizedError('refresh token revoked');
    }
    await this.refreshTokens.revoke(claims.jti);
    return this.issueAndPersist(claims.sub, await this.lookupRole(claims.sub), claims.family);
  }

  async logout(refreshToken: string): Promise<void> {
    try {
      const claims = tokenIssuer.verifyRefresh(refreshToken);
      await this.refreshTokens.revoke(claims.jti);
    } catch {
      // ignore — already invalid
    }
  }

  private async lookupRole(userId: string): Promise<Role> {
    const u = await this.users.findById(userId);
    if (!u) throw new UnauthorizedError('user no longer exists');
    return u.role;
  }

  private async refreshTokenLookup(jti: string) {
    return this.refreshTokens.findActive(jti);
  }

  private async issueAndPersist(userId: string, role: Role, family?: string): Promise<TokenPair> {
    const pair = tokenIssuer.issuePair(userId, role, family);
    await this.refreshTokens.insert(pair.refreshJti, userId, pair.refreshFamily, pair.refreshExpiresAt);
    return pair;
  }
}

export const authService = new AuthService();
