import { prisma } from '../../shared/persistence/prisma.js';
import type { Role, User, UserStatus } from '@prisma/client';

export interface IUserReader {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
}

export interface IUserWriter {
  create(data: {
    email: string;
    passwordHash: string;
    role: Role;
    status?: UserStatus;
  }): Promise<User>;
  setStatus(id: string, status: UserStatus): Promise<void>;
}

export interface IUserRepository extends IUserReader, IUserWriter {}

export class PrismaUserRepository implements IUserRepository {
  findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  }
  findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { email } });
  }
  create(data: {
    email: string;
    passwordHash: string;
    role: Role;
    status?: UserStatus;
  }): Promise<User> {
    return prisma.user.create({
      data: {
        email: data.email,
        passwordHash: data.passwordHash,
        role: data.role,
        status: data.status ?? 'ACTIVE',
      },
    });
  }
  async setStatus(id: string, status: UserStatus): Promise<void> {
    await prisma.user.update({ where: { id }, data: { status } });
  }
}

export class PrismaRefreshTokenRepository {
  async insert(jti: string, userId: string, familyId: string, expiresAt: Date): Promise<void> {
    await prisma.refreshToken.create({ data: { jti, userId, familyId, expiresAt } });
  }
  async findActive(jti: string): Promise<{ jti: string; revoked: boolean; familyId: string; userId: string } | null> {
    return prisma.refreshToken.findUnique({ where: { jti } });
  }
  async revoke(jti: string): Promise<void> {
    await prisma.refreshToken.update({ where: { jti }, data: { revoked: true } });
  }
  async revokeFamily(familyId: string): Promise<void> {
    await prisma.refreshToken.updateMany({ where: { familyId }, data: { revoked: true } });
  }
}

export class PrismaInvestorRepository {
  upsert(userId: string, data: { companyName: string }) {
    return prisma.investorAccount.upsert({
      where: { userId },
      update: { companyName: data.companyName },
      create: { userId, companyName: data.companyName },
    });
  }
  setVerified(userId: string, verified: boolean) {
    return prisma.investorAccount.update({ where: { userId }, data: { verified } });
  }
}
