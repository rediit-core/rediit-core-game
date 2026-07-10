import { defineConfig } from 'vitest/config';

// Game logic (BounceSim) is pure and DOM-free, so tests run in plain Node.
// A separate config keeps the Tailwind/React Vite plugins out of the test run.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
