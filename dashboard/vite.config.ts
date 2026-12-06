/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // Read VITE_* variables from the repo-root .env shared with the backend; host variables win
  const envDir = '..'
  const env = loadEnv(mode, envDir, 'VITE_')

  // On Vercel, a missing API URL would silently fall back to localhost: fail the build instead
  if (process.env.VERCEL && !/^https:\/\/[^/\s]+$/.test(env.VITE_API_URL ?? '')) {
    throw new Error(
      'Set VITE_API_URL in the Vercel project (Settings → Environment Variables), e.g. https://playstats-api.onrender.com',
    )
  }

  return {
    plugins: [react()],
    envDir,
    server: {
      port: 5173,
      strictPort: true, // must match CORS_ALLOWED_ORIGINS
    },
    test: {
      environment: 'node',
    },
  }
})
