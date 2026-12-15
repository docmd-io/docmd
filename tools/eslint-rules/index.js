// eslint-rules/index.js - docmd-specific ESLint rules.
// General SAST / path-injection / XSS / ReDoS checks are handled by `lite-audit`.

import requireVerifyClient from './require-verify-client.js';

export default {
  meta: {
    name: 'docmd-internal-rules',
    version: '0.0.2'
  },
  rules: {
    'require-verify-client': requireVerifyClient
  }
};
