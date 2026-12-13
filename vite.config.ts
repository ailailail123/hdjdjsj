import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  assetsInclude: [
    '**/*.vrm',
    '**/*.vrma',
    '**/*.glb',
    '**/*.gltf',
    '**/*.glsl',
    '**/*.vert',
    '**/*.frag',
  ],
  optimizeDeps: {
    include: ['three', '@pixiv/three-vrm', '@dimforge/rapier3d-compat'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          vrm: ['@pixiv/three-vrm'],
          rapier: ['@dimforge/rapier3d-compat'],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
