import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

// production: backend เสิร์ฟ build ที่ /pastmaster — ถ้าเปลี่ยน base ต้องเปลี่ยน routes.tsx (basename) และ backend fallback ด้วย
export default defineConfig({
  base: '/pastmaster/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/pastmaster/api': {
        target: 'http://localhost:5000',
        xfwd: true, // ส่ง X-Forwarded-For ให้ backend เห็น IP จริงของผู้เปิดเว็บ
        rewrite: (path) => path.replace('/pastmaster', ''),
      },
    },
  },
  build: {
    outDir: '../backend/build',
    emptyOutDir: true,
  },
});
