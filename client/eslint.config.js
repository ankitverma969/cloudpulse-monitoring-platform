import globals from 'globals';
import rootConfig, { clientReactConfig } from '../eslint.config.js';

export default [
  ...rootConfig,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      globals: {
        ...globals.browser
      }
    },
    ...clientReactConfig
  },
  {
    files: ['*.config.js'],
    languageOptions: {
      globals: {
        ...globals.node
      }
    }
  },
  {
    files: ['**/*.test.{js,jsx}', '**/tests/**/*.{js,jsx}'],
    languageOptions: {
      globals: {
        ...globals.vitest,
        ...globals.browser
      }
    }
  }
];
