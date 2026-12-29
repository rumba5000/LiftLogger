// ESLint flat config. typescript-eslint is not an allowed dependency, so TypeScript is parsed by removing types
// first and handing plain JS/JSX to ESLint's own parser (espree):
//  - .ts:  Node's built-in module.stripTypeScriptTypes (types become whitespace; positions are exact)
//  - .tsx: rolldown's transformSync from the Vite toolchain (JSX kept; positions are approximate)
import { stripTypeScriptTypes } from 'node:module';
import { transformSync } from 'rolldown/experimental';
import * as espree from 'espree';

const typescriptParser = {
  meta: { name: 'strip-types-espree' },
  parseForESLint(code, options) {
    const file = options.filePath || '';
    const js = file.endsWith('.tsx')
      ? transformSync(file, code, { jsx: 'preserve', sourcemap: false }).code
      : file.endsWith('.ts')
        ? stripTypeScriptTypes(code, { mode: 'strip' })
        : code;
    const ast = espree.parse(js, {
      ...options,
      ecmaVersion: 'latest',
      sourceType: 'module',
      ecmaFeatures: { jsx: true },
      range: true,
      loc: true,
      comment: true,
      tokens: true,
    });
    return { ast };
  },
};

/** Mark JSX component references (<Foo />) as used, like eslint-plugin-react's jsx-uses-vars (not an allowed dependency). */
const local = {
  rules: {
    'jsx-uses-vars': {
      meta: { type: 'problem' },
      create: context => ({
        JSXOpeningElement(node) {
          let n = node.name;
          while (n.type === 'JSXMemberExpression') n = n.object;
          if (n.type === 'JSXIdentifier') context.sourceCode.markVariableAsUsed(n.name, node);
        },
      }),
    },
  },
};

export default [
  { ignores: ['dist/**', 'legacy/**', 'src/ui/tools/**', 'node_modules/**', 'test-results/**', 'playwright-report/**'] },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.mjs'],
    languageOptions: {
      parser: typescriptParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        Blob: 'readonly',
        queueMicrotask: 'readonly',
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
    plugins: { local },
    rules: {
      'local/jsx-uses-vars': 'error',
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
