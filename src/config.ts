import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export function loadConfig() {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')

  const port = Number(process.env.RADAR_PORT ?? '8788')
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('RADAR_PORT must be an integer between 1 and 65535')
  }

  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
  return {
    port,
    version,
    dataDir: resolve(process.env.RADAR_DATA_DIR ?? 'data'),
    webDir: resolve('dist/web'),
  }
}
