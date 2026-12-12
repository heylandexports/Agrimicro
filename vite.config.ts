import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// AgriGrow – Farmer Portal
// Vite config. Firebase keys are NEVER placed here: they are read from
// import.meta.env (VITE_FIREBASE_*) which are public web-app config values,
// while all secret keys (Gemini, weather, payments, SMS) live only in
// Cloud Functions environment config. See README.md.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: false },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
})
