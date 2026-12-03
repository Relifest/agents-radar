import fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { registerReportRoutes } from './features/reports/routes.ts'
import { createReportService, ReportArchiveError } from './features/reports/service.ts'
import { openDatabase } from './platform/database.ts'

interface AppOptions {
  dataDir: string
  version: string
  webDir?: string
  logger?: boolean
}

export function createApp({ dataDir, version, webDir, logger = false }: AppOptions) {
  const app = fastify({
    logger,
    ajv: { customOptions: { coerceTypes: true, removeAdditional: false } },
  })
  const database = openDatabase(dataDir)

  app.addHook('onClose', async () => database.close())
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ReportArchiveError) {
      request.log.warn({ err: error }, 'Report archive could not be read')
      return reply.code(503).send({ error: { code: 'ARCHIVE_UNAVAILABLE', message: error.message } })
    }
    if (error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number'
      && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: { code: 'INVALID_REQUEST', message: error.message } })
    }
    request.log.error({ err: error }, 'Request failed')
    return reply.code(500).send({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } })
  })
  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Route not found' } })
  })

  app.get('/health', async (_request, reply) => {
    try {
      database.prepare('SELECT 1 FROM schema_migrations LIMIT 1').get()
      return { status: 'ok', version, databaseReady: true }
    } catch (error) {
      app.log.error({ err: error }, 'Database health check failed')
      return reply.code(503).send({ status: 'unavailable', version, databaseReady: false })
    }
  })

  registerReportRoutes(app, createReportService(database, dataDir))
  if (webDir) app.register(fastifyStatic, { root: webDir })

  return app
}
