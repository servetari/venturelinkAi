import { z } from 'zod';

export const RegisterStartupDto = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export const RegisterInvestorDto = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  companyName: z.string().min(2).max(160),
});

export const LoginDto = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

export const RefreshDto = z.object({
  refreshToken: z.string().min(10),
});
