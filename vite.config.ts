import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => ({
  // 测试运行在 jsdom 中，不加载 Worker 环境，避免 workerd 与测试运行时冲突。
  plugins: [vue(), ...(mode === 'test' ? [] : [cloudflare({ viteEnvironment: { name: 'worker' } })])],
  environments: {
    worker: { build: { sourcemap: true } },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 5173,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    exclude: ['node_modules', 'worker/**', 'dist/**'],
    coverage: {
      reporter: ['text', 'html'],
    },
  },
}))
