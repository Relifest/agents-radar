import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createApp } from './app.ts'
import { loadConfig } from './config.ts'

const config = loadConfig()
if (!existsSync(join(config.webDir, 'index.html'))) {
  throw new Error('Web build is missing. Run pnpm build first.')
}

const app = createApp({ ...config, logger: true })
try {
  await app.listen({ host: '127.0.0.1', port: config.port })
} catch (error) {
  await app.close()
  throw error
}

async function stop() {
  try {
    await app.close()
  } catch (error) {
    app.log.error({ err: error }, 'Shutdown failed')
    process.exitCode = 1
  }
}

process.once('SIGINT', stop)
process.once('SIGTERM', stop)
