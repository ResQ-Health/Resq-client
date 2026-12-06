import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const devApiTarget = env.VITE_DEV_API_TARGET || 'http://localhost:5001'
  const devPort = Number(env.VITE_DEV_PORT || 5174)

  if (mode === 'production' && !env.VITE_API_URL?.trim()) {
    throw new Error('VITE_API_URL must be set when building for production.')
  }

  return {
    plugins: [react()],
    css: {
      postcss: {
        plugins: [
          tailwindcss(),
          autoprefixer(),
        ],
      },
    },
    server: {
      port: devPort,
      strictPort: true,
      proxy: mode === 'development' ? {
        '/api': {
          target: devApiTarget,
          changeOrigin: true,
          secure: false,
          ws: true,
        },
      } : undefined,
    },
  }
})
