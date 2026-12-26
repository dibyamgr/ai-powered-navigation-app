// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const AI = 'apps/api/src/ai';

/**
 * Keeps dependencies of the AI layer pointing inward: presentation and infrastructure know the
 * application and its ports, never the other way round. Tests may import what they need.
 */
const boundary = (files, regex, message, ignores = []) => ({
  files,
  ignores: ['**/*.test.ts', ...ignores],
  rules: { 'no-restricted-imports': ['error', { patterns: [{ regex, message }] }] },
});
/** These choose the concrete adapters, so they may import them as well as the public interface. */
const AI_WIRING = [
  'apps/api/src/composition-root.ts',
  'apps/api/src/evaluation/**',
  'apps/api/src/testing/**',
];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: {
        projectService: { allowDefaultProject: ['*.js', 'api/*.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      eqeqeq: ['error', 'always'],
      'no-console': 'error',
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat.recommended,
    languageOptions: { globals: globals.browser },
  },
  boundary(['apps/api/src/**/*.ts'], '(^|/)ai/.', 'Import the AI layer through its index.', [
    `${AI}/**`,
    ...AI_WIRING,
  ]),
  boundary(
    AI_WIRING,
    '(^|/)ai/(?!infrastructure/|testing/).',
    'Import the AI layer through its index; only adapters and fakes are imported directly.',
  ),
  boundary(
    [`${AI}/ports/**`],
    '^\\.\\./',
    'Ports are contracts and depend on nothing else in the API.',
  ),
  boundary(
    [`${AI}/prompts/**`, `${AI}/schemas/**`],
    '^\\.\\./(?!ports/)|^(express|drizzle-orm|pg)$',
    'Prompts and schemas may depend on ports only.',
  ),
  boundary(
    [`${AI}/application/**`],
    '/(infrastructure|presentation|testing|platform/db)/|^(express|drizzle-orm|pg)$',
    'The application layer reaches the outside through ports.',
  ),
  boundary(
    [`${AI}/presentation/**`],
    '/(infrastructure|testing|ports|platform/db)/|^(drizzle-orm|pg)$',
    'Presentation calls application services.',
  ),
  boundary(
    [`${AI}/infrastructure/**`],
    '/(application|presentation|prompts|schemas|testing)/|^express$',
    'Adapters implement ports and know nothing about their users.',
  ),
  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  prettier,
);
