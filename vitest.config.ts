import { defineConfig, mergeConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config'

// The site's tests. The API in api/ has its own package and its own tests (cd api && npm test),
// so it is left out here: the site's CI does not install the API's dependencies.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      exclude: [...configDefaults.exclude, 'api/**'],
    },
  }),
)
