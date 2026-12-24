const js = require('@eslint/js');
const reactHooks = require('eslint-plugin-react-hooks');
const globals = require('globals');

module.exports = [
  // .github/modernize/ is created by a VS Code extension, not by us.
  { ignores: ['**/node_modules/', '**/coverage/', '**/dist/', '.github/modernize/'] },

  js.configs.recommended,

  // Backend and root configuration files: Node.js with CommonJS.
  {
    files: ['*.js', 'server/**/*.js', 'shared/**/*.js', 'sandbox/**/*.js', 'client/e2e/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: {
      // Require === so that values of different types are never treated as equal.
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error',

      // Running text as code is dangerous when the input may come from an attacker.
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',

      // Express recognises error handlers by their four parameters, so some
      // parameters must exist even when unused. Name those with a leading _.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // The website: modern modules with JSX that run in the browser.
  {
    files: ['client/**/*.{js,jsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: {
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      eqeqeq: 'error',
      'prefer-const': 'error',
      // ESLint doesn't see that <Notice /> uses the variable Notice.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^[A-Z]' }],
    },
  },

  // Jest provides describe, it, expect and similar functions to test files.
  {
    files: ['server/tests/**/*.js', 'sandbox/tests/**/*.js'],
    languageOptions: { globals: globals.jest },
  },
];
