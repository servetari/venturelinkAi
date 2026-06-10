/**
 * VentureLink AI — design tokens
 *
 * Bu dosya, Tailwind config'i ve runtime'da ihtiyaç duyulan stil değerlerini
 * tek bir kaynaktan besler. Yeni token eklerken hem buraya hem tailwind.config.cjs'e
 * yansıt; component'ler doğrudan Tailwind utility'leri üzerinden tüketmeli.
 *
 * Referans: Plan v2 §15, FRONTEND_HANDOFF.md — design-system skill çıktısı
 */

export const colors = {
  // Brand — Indigo (güven + AI)
  brand: {
    50: '#eef2ff',
    100: '#e0e7ff',
    200: '#c7d2fe',
    300: '#a5b4fc',
    400: '#818cf8',
    500: '#6366f1',
    600: '#4f46e5', // primary
    700: '#4338ca',
    800: '#3730a3',
    900: '#312e81',
    950: '#1e1b4b',
  },
  // Accent — Emerald (büyüme, success vurguları)
  accent: {
    50: '#ecfdf5',
    100: '#d1fae5',
    500: '#10b981',
    600: '#059669',
    700: '#047857',
  },
  // Neutrals — slightly warm slate
  ink: {
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    400: '#94a3b8',
    500: '#64748b',
    600: '#475569',
    700: '#334155',
    800: '#1e293b',
    900: '#0f172a',
  },
  // Semantic
  success: { 50: '#ecfdf5', 500: '#10b981', 600: '#059669', 700: '#047857' },
  warning: { 50: '#fffbeb', 500: '#f59e0b', 600: '#d97706', 700: '#b45309' },
  danger:  { 50: '#fef2f2', 500: '#ef4444', 600: '#dc2626', 700: '#b91c1c' },
  info:    { 50: '#eff6ff', 500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8' },
  canvas:  '#ffffff',
  surface: '#f8fafc',
} as const;

export const typography = {
  family: {
    sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
    mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
  },
  size: {
    xs: ['0.75rem', { lineHeight: '1rem' }],      // 12
    sm: ['0.875rem', { lineHeight: '1.25rem' }],  // 14
    base: ['1rem', { lineHeight: '1.5rem' }],     // 16
    lg: ['1.125rem', { lineHeight: '1.75rem' }],  // 18
    xl: ['1.25rem', { lineHeight: '1.75rem' }],   // 20
    '2xl': ['1.5rem', { lineHeight: '2rem' }],    // 24
    '3xl': ['1.875rem', { lineHeight: '2.25rem' }], // 30
    '4xl': ['2.25rem', { lineHeight: '2.5rem' }], // 36
    '5xl': ['3rem', { lineHeight: '1.1' }],        // 48
  },
  weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
} as const;

export const radius = {
  none: '0',
  sm: '0.25rem',  // 4
  md: '0.5rem',   // 8 — default for buttons, inputs
  lg: '0.75rem',  // 12 — cards
  xl: '1rem',     // 16 — modals, hero cards
  full: '9999px',
} as const;

export const shadow = {
  xs: '0 1px 2px 0 rgb(15 23 42 / 0.04)',
  sm: '0 1px 3px 0 rgb(15 23 42 / 0.08), 0 1px 2px -1px rgb(15 23 42 / 0.04)',
  md: '0 4px 6px -1px rgb(15 23 42 / 0.08), 0 2px 4px -2px rgb(15 23 42 / 0.04)',
  lg: '0 10px 25px -5px rgb(15 23 42 / 0.10), 0 8px 10px -6px rgb(15 23 42 / 0.06)',
  focus: '0 0 0 4px rgb(99 102 241 / 0.25)', // brand-500 ring
} as const;

export const motion = {
  duration: { fast: '120ms', base: '200ms', slow: '320ms' },
  easing: {
    out: 'cubic-bezier(0.16, 1, 0.3, 1)',
    in: 'cubic-bezier(0.7, 0, 0.84, 0)',
    inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  },
} as const;

export const layout = {
  containerMaxWidth: '1200px',
  sidebarWidth: '240px',
  headerHeight: '56px',
  touchTarget: '44px', // WCAG AA minimum
} as const;

export const z = {
  base: 0,
  dropdown: 100,
  sticky: 200,
  overlay: 900,
  modal: 1000,
  toast: 1100,
  tooltip: 1200,
} as const;
