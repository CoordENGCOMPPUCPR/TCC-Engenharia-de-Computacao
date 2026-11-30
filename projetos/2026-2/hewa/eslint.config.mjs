import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import prettierConfig from 'eslint-config-prettier'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  // Desativa regras do ESLint que conflitam com o Prettier.
  // DEVE ser o último item do array para sobrescrever as regras acima.
  prettierConfig,

  // Substitui os caminhos ignorados por padrão do eslint-config-next.
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'firmware/**']),

  // ── Regras reforçadas do projeto HeWa ──────────────────────────
  {
    rules: {
      // Tipagem — proíbe `any` explícito
      '@typescript-eslint/no-explicit-any': 'error',

      // Força `import type { X }` para imports de tipos
      '@typescript-eslint/consistent-type-imports': ['warn', { prefer: 'type-imports' }],

      // Variáveis não utilizadas são erro (ignora prefixo _)
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrors: 'none' },
      ],

      // Qualidade geral
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',

      // Proíbe console.log em código client (warn para permitir console.error em API routes)
      'no-console': ['warn', { allow: ['error', 'warn'] }],
    },
  },

  // ── Override: permite console.error nas API Routes (server-side) ──
  {
    files: ['app/api/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },

  // ── Override: ignora regras TS nos scripts de seed (.mjs) ──
  {
    files: ['*.mjs'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/consistent-type-imports': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-console': 'off',
    },
  },
])

export default eslintConfig
