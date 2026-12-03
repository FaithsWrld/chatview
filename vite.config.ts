import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
export default defineConfig(({command})=>({
  base:command==='build'?'/chatview/':'/',
  plugins:[react(),tailwind(),viteSingleFile()],
  worker:{format:'es'},
  build:{rollupOptions:{input:'dev.html'}}
}))
