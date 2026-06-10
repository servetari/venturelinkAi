import argon2 from 'argon2';
import { env } from '../../config/env.js';

export interface IPasswordHasher {
  hash(plain: string): Promise<string>;
  verify(hash: string, plain: string): Promise<boolean>;
}

/** Argon2id implementation matching the parameters frozen in DSD (DL-06). */
export class Argon2idHasher implements IPasswordHasher {
  async hash(plain: string): Promise<string> {
    return argon2.hash(plain, {
      type: argon2.argon2id,
      memoryCost: env.ARGON2_MEM_KIB,
      timeCost: env.ARGON2_TIME,
      parallelism: env.ARGON2_PAR,
    });
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      return false;
    }
  }
}

export const passwordHasher: IPasswordHasher = new Argon2idHasher();
