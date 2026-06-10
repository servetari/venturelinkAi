// VentureLink AI — minimal ESLint config (MVP)
// We use `tsc --noEmit` as the primary correctness gate. ESLint's job here is
// only to catch a small handful of high-signal issues — not to enforce style.
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
  plugins: ['@typescript-eslint'],
  env: { node: true, es2022: true },
  ignorePatterns: ['dist', 'node_modules', 'prisma/migrations', 'test'],
  rules: {
    // High-signal correctness rules (kept on as errors)
    'no-undef': 'off', // TypeScript handles this
    'no-unused-vars': 'off', // covered by typescript variant below
    '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
  },
};
