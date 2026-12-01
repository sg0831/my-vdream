import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  // 개발 서버는 compose.yaml의 web 컨테이너에서만 돈다. /api는 api 컨테이너로 넘긴다
  server: { port: 5173, proxy: { '/api': 'http://api:8000' } },
  build: { rollupOptions: { output: { manualChunks: { mui: ['@mui/material', '@emotion/react', '@emotion/styled'], charts: ['recharts'] } } } },
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'] },
})
