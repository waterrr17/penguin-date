import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: {
    // tsconfig 의 "@/*" → "src/*" 와 같게 맞춥니다
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    // 브라우저 API 를 쓰지 않는 순수 함수만 테스트합니다
    // (localStorage 를 쓰는 getMySession 등은 제외)
    environment: 'node',
  },
})
