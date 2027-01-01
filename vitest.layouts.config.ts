import { defineConfig } from 'vitest/config'

/** Runs scripts/build-layouts.ts (`npm run layouts`). */
export default defineConfig({
  test: { include: ['scripts/build-layouts.ts'] },
})
