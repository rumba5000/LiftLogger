// ESLint flat config. typescript-eslint is not an allowed dependency, so TypeScript is parsed by
// stripping types with Node's built-in module.stripTypeScriptTypes (types become whitespace, so
// line/column positions are unchanged) and handing the result to ESLint's own parser, espree.
import { stripTypeScriptTypes } from 'node:module';
import * as espree from 'espree';

const typescriptParser = {
  meta: { name: 'strip-types-espree' },
  parseForESLint(code, options) {
    const js = stripTypeScriptTypes(code, { mode: 'strip' });
    const ast = espree.parse(js, { ...options, ecmaVersion: 'latest', sourceType: 'module', range: true, loc: true, comment: true, tokens: true });
    return { ast };
  },
};

export default [
  { ignores: ['dist/**', 'legacy/**', 'node_modules/**', 'test-results/**', 'playwright-report/**'] },
  {
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    languageOptions: {
      parser: typescriptParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        localStorage: 'readonly',
        globalThis: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        requestAnimationFrame: 'readonly',
        structuredClone: 'readonly',
        ResizeObserver: 'readonly',
        IntersectionObserver: 'readonly',
        addEventListener: 'readonly',
        visualViewport: 'readonly',
        process: 'readonly',
        URL: 'readonly',
      },
    },
    rules: {
      // readable names: no single uppercase letters or cryptic legacy names; short lowercase
      // names are allowed only for conventional loop/callback variables
      'id-length': ['error', { min: 2, exceptionPatterns: ['^[a-z_$]$'], properties: 'never' }],
      'id-denylist': [
        'error',
        'RT_',
        'BY',
        'EX',
        'FEAT',
        'FDEF',
        'FDEP',
        'GLABEL',
        'STDBY',
        'mscore',
        'rkG',
        'pend',
        'pk',
        'gl',
        'esc',
        'ymd',
        'e1x',
        'e1all',
        'e1pick',
        'insAll',
        'hwin',
        'rkWin',
        'repOff',
        'sessTick',
        'restIv',
      ],
      camelcase: ['error', { properties: 'never', allow: ['^[A-Z0-9_]+$'] }],
      'no-unused-vars': [
        'error',
        { args: 'after-used', varsIgnorePattern: '^_', argsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      'no-undef': 'error',
      'prefer-const': 'error',
      'no-var': 'error',
      'no-shadow-restricted-names': 'error',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-imports': 'error',
    },
  },
  {
    files: ['tests/**'],
    rules: { 'id-length': 'off', 'no-undef': 'off', 'id-denylist': 'off' },
  },
];
