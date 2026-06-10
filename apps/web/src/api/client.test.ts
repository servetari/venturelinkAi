import { describe, it, expect } from 'vitest';
import axios, { AxiosError, type AxiosResponse } from 'axios';
import { getApiErrorMessage } from './client';

function makeAxiosError(opts: {
  status?: number;
  data?: unknown;
  code?: string;
  message?: string;
}): AxiosError {
  const err = new AxiosError(opts.message ?? 'request failed', opts.code);
  if (opts.status) {
    err.response = {
      status: opts.status,
      data: opts.data,
      statusText: '',
      headers: {},
      config: { headers: {} as never } as never,
    } as AxiosResponse;
  }
  return err;
}

describe('getApiErrorMessage', () => {
  it('returns the backend message when present', () => {
    const err = makeAxiosError({ status: 400, data: { message: 'email taken' } });
    expect(getApiErrorMessage(err)).toBe('email taken');
  });

  it('uses a timeout message when axios code is ECONNABORTED', () => {
    const err = makeAxiosError({ code: 'ECONNABORTED' });
    expect(getApiErrorMessage(err)).toMatch(/zaman/i);
  });

  it('uses a network message when no response present', () => {
    const err = makeAxiosError({ message: 'Network Error' });
    expect(getApiErrorMessage(err)).toMatch(/ulaşılamadı|sunucu/i);
  });

  it('falls back to plain Error.message for non-axios errors', () => {
    expect(getApiErrorMessage(new Error('boom'))).toBe('boom');
  });

  it('returns the fallback for unknown values', () => {
    expect(getApiErrorMessage(undefined, 'fallback message')).toBe('fallback message');
  });

  it('still recognises axios.isAxiosError correctly', () => {
    const err = makeAxiosError({ status: 500, data: { message: 'oops' } });
    expect(axios.isAxiosError(err)).toBe(true);
    expect(getApiErrorMessage(err)).toBe('oops');
  });
});
