import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Loads .yaml files as plain text, the same way wrangler's "Text" rule does in the Worker.
  plugins: [
    {
      name: 'yaml-as-text',
      transform(code, id) {
        if (id.endsWith('.yaml')) return { code: `export default ${JSON.stringify(code)}`, map: null }
      },
    },
  ],
  test: {
    include: ['test/**/*.test.ts'],
  },
})
