import { defineConfig, mergeConfig } from 'vitest/config'
import baseConfig from './vitest.config.mts'

export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      setupFiles: ['src/common/testing/future-clock.setup.ts']
    }
  })
)
