import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

// Next 16 / ESLint 9 flat config. eslint-config-next 16.x ships native flat
// config arrays, so they are imported directly rather than routed through
// FlatCompat's legacy-config bridge (which produced a circular-JSON crash
// when re-normalizing eslint-plugin-react's self-referencing flat preset).
const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    ignores: ['.next/**', 'node_modules/**', 'tests/**/*.d.ts'],
  },
];

export default eslintConfig;
