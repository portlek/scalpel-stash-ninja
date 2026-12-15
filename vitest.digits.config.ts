import { defineConfig } from 'vitest/config'

/** Runs scripts/build-digits.ts (`npm run digits`). */
export default defineConfig({
  test: { include: ['scripts/build-digits.ts'] },
})
