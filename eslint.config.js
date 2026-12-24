const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  // .github/modernize/ is created by a VS Code extension, not by us.
  { ignores: ['**/node_modules/', '**/coverage/', '**/dist/', '.github/modernize/'] },

  js.configs.recommended,

  // Backend and root configuration files: Node.js with CommonJS.
  // The React client will get its own block in Phase 10.
  {
    files: ['*.js', 'server/**/*.js', 'shared/**/*.js', 'sandbox/**/*.js'],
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

  // Jest provides describe, it, expect and similar functions to test files.
  {
    files: ['server/tests/**/*.js', 'sandbox/tests/**/*.js'],
    languageOptions: { globals: globals.jest },
  },
];
