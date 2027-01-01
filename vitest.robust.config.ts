import { defineConfig } from 'vitest/config'

// How well stash tabs are read on displays nobody sent a picture of: `npm run robust`.
export default defineConfig({ test: { include: ['test/robust/*.robust.ts'], testTimeout: 600_000 } })
