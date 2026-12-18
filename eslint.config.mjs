import firebaseRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**', 'dev-dist/**', 'node_modules/**'],
  },
  {
    ...firebaseRules.configs['flat/recommended'],
    files: ['**/*.rules'],
  },
];
