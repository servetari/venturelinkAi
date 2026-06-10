import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

/**
 * UnitOfWork (GoF): wraps a Prisma $transaction so multiple repository writes
 * commit or roll back together. Used by Auth.register, Pipeline persistence
 * steps, etc.
 */
export type TxClient = Prisma.TransactionClient;

export async function withUnitOfWork<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn);
}
