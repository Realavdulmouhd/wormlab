import { defineConfig } from 'vite'

// Relative paths let the same build work on a project page and on its own domain.
export default defineConfig({ base: './', build: { target: 'es2023' } })
