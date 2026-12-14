import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // GitHub Pages serves project sites below /<repository>/; VITE_BASE_PATH
  // is set by the Actions workflow and can be overridden for a custom domain.
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
})
