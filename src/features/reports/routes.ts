import type { FastifyInstance } from 'fastify'
import { reportListQuerySchema } from '../../contracts/reports.ts'
import type { ReportListQuery } from '../../contracts/reports.ts'
import { createReportService } from './service.ts'

function isCalendarDate(value: string) {
  const parsed = new Date(value + 'T00:00:00.000Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function validateReportQuery(query: ReportListQuery) {
  const { date, from, to } = query
  if ([date, from, to].some((value) => value !== undefined && !isCalendarDate(value))) {
    return 'Report dates must be valid YYYY-MM-DD calendar dates'
  }
  if (date && (from || to)) return 'Use date by itself or use from and to'
  if (from && to && from > to) return 'from must be before or equal to to'
}

export function registerReportRoutes(app: FastifyInstance, reports: ReturnType<typeof createReportService>) {
  app.get<{ Querystring: ReportListQuery }>('/api/v1/reports', {
    schema: { querystring: reportListQuerySchema },
  }, async (request, reply) => {
    const message = validateReportQuery(request.query)
    if (message) return reply.code(400).send({ error: { code: 'INVALID_REQUEST', message } })
    return reports.list(request.query)
  })

  app.get<{ Params: { id: string } }>('/api/v1/reports/:id', {
    schema: {
      params: {
        type: 'object',
        required: ['id'],
        additionalProperties: false,
        properties: { id: { type: 'string', minLength: 1, maxLength: 100 } },
      },
    },
  }, async (request, reply) => {
    const report = reports.detail(request.params.id)
    if (!report) {
      return reply.code(404).send({
        error: { code: 'REPORT_NOT_FOUND', message: 'Report not found' },
      })
    }
    return { data: report }
  })
}
