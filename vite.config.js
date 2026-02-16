import { defineConfig } from 'vite'
import fs from 'fs'

const httpsConfig = fs.existsSync('./key.pem') && fs.existsSync('./cert.pem')
  ? { key: fs.readFileSync('./key.pem'), cert: fs.readFileSync('./cert.pem') }
  : undefined

export default defineConfig({
  server: {
    host: true,
    https: httpsConfig
  }
})
