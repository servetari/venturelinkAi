import { describe, it, expect } from 'vitest';
import {
  loginSchema,
  registerStartupSchema,
  registerInvestorSchema,
} from './validators';

describe('loginSchema', () => {
  it('accepts a valid email + non-empty password', () => {
    const r = loginSchema().safeParse({ email: 'a@b.com', password: 'x' });
    expect(r.success).toBe(true);
  });

  it('rejects an invalid email', () => {
    const r = loginSchema().safeParse({ email: 'not-an-email', password: 'xx' });
    expect(r.success).toBe(false);
  });

  it('rejects an empty password', () => {
    const r = loginSchema().safeParse({ email: 'a@b.com', password: '' });
    expect(r.success).toBe(false);
  });
});

describe('registerStartupSchema', () => {
  it('accepts an 8+ char password with at least one letter and one digit', () => {
    const r = registerStartupSchema().safeParse({
      email: 'founder@x.com',
      password: 'pass1234',
    });
    expect(r.success).toBe(true);
  });

  it('rejects passwords shorter than 8 chars', () => {
    const r = registerStartupSchema().safeParse({
      email: 'founder@x.com',
      password: 'pass1',
    });
    expect(r.success).toBe(false);
  });

  it('rejects passwords with only letters (no digit)', () => {
    const r = registerStartupSchema().safeParse({
      email: 'founder@x.com',
      password: 'abcdefgh',
    });
    expect(r.success).toBe(false);
  });

  it('rejects passwords with only digits (no letter)', () => {
    const r = registerStartupSchema().safeParse({
      email: 'founder@x.com',
      password: '12345678',
    });
    expect(r.success).toBe(false);
  });
});

describe('registerInvestorSchema', () => {
  it('requires a company name of at least 2 chars', () => {
    const base = { email: 'vc@x.com', password: 'pass1234' };
    expect(registerInvestorSchema().safeParse({ ...base, companyName: '' }).success).toBe(false);
    expect(registerInvestorSchema().safeParse({ ...base, companyName: 'A' }).success).toBe(false);
    expect(registerInvestorSchema().safeParse({ ...base, companyName: 'Acme Ventures' }).success).toBe(true);
  });

  it('trims whitespace around company name before checking length', () => {
    const r = registerInvestorSchema().safeParse({
      email: 'vc@x.com',
      password: 'pass1234',
      companyName: '  X ',
    });
    expect(r.success).toBe(false);
  });
});
