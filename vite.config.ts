import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig(({command})=>({
  base:command==='build'?'/chatview/':'/',
  plugins:[react(),tailwind()],
  worker:{format:'es'},
  build:{rollupOptions:{input:'dev.html'}}
}))
