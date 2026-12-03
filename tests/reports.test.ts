import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createApp } from '../src/app.ts'
import { importSamples, sampleReports, sampleSource } from '../scripts/seed-sample.ts'
import { createReportService } from '../src/features/reports/service.ts'
import { openDatabase } from '../src/platform/database.ts'
import type { DetailResponse, ReportDetail, ReportListResponse } from '../src/contracts/reports.ts'

function setup(t: { after: (callback: () => void | Promise<void>) => void }) {
  const dataDir = mkdtempSync(join(tmpdir(), 'agents-radar-test-'))
  t.after(() => rmSync(dataDir, { recursive: true, force: true }))
  return dataDir
}

test('reports can be read from the same database after the app restarts', async (t) => {
  const dataDir = setup(t)
  importSamples(dataDir)
  const first = createApp({ dataDir, version: 'test' })

  let initial: ReportListResponse
  try {
    const health = await first.inject('/health')
    assert.equal(health.statusCode, 200)
    assert.deepEqual(health.json(), { status: 'ok', version: 'test', databaseReady: true })
    const response = await first.inject('/api/v1/reports?date=2024-04-02')
    assert.equal(response.statusCode, 200)
    initial = response.json<ReportListResponse>()
    assert.deepEqual(initial.data.map(({ language }) => language).sort(), ['en', 'zh'])
  } finally {
    await first.close()
  }

  const restarted = createApp({ dataDir, version: 'test' })
  try {
    const response = await restarted.inject('/api/v1/reports?date=2024-04-02')
    assert.deepEqual(response.json<ReportListResponse>(), initial)
    for (const summary of initial.data) {
      const detailResponse = await restarted.inject('/api/v1/reports/' + summary.id)
      assert.equal(detailResponse.statusCode, 200)
      const { data } = detailResponse.json<DetailResponse<ReportDetail>>()
      const sample = sampleReports.find((report) => report.date === data.date && report.language === data.language)
      assert.ok(sample)
      assert.equal(data.markdown, readFileSync(sample.file, 'utf8'))
      assert.deepEqual(data.sources.map(({ url }) => url), [summary.sourceUrl])
      assert.equal(data.feedback, null)
      assert.deepEqual(data.supplements, [])
    }
  } finally {
    await restarted.close()
  }
})

test('importing the same samples twice preserves IDs and the original observations', async (t) => {
  const dataDir = setup(t)
  const first = importSamples(dataDir)
  const second = importSamples(dataDir)
  assert.deepEqual(second, first)
  assert.equal(new Set(first).size, sampleReports.length)

  const database = openDatabase(dataDir)
  try {
    assert.deepEqual(database.prepare('SELECT count(*) AS total FROM observations').get(), { total: first.length })
    const service = createReportService(database, dataDir)
    assert.equal(service.list({ page: 1, pageSize: 20 }).page.total, first.length)
  } finally {
    database.close()
  }
})

test('a report revision keeps its identity and its previously archived bytes', (t) => {
  const dataDir = setup(t)
  const database = openDatabase(dataDir)
  try {
    const service = createReportService(database, dataDir)
    const { file, ...sample } = sampleReports[0]
    const original = readFileSync(file, 'utf8')
    const id = service.importReport({ ...sample, markdown: original }, sampleSource)
    const revised = original + '\nA newer paragraph.\n'
    const secondId = service.importReport({ ...sample, markdown: revised }, sampleSource)

    assert.equal(secondId, id)
    assert.equal(service.detail(id)?.markdown, revised)
    const stored = database.prepare('SELECT archive_path FROM observations').pluck().all() as string[]
    assert.equal(stored.length, 2)
    const archived = stored.map((path) => readFileSync(join(dataDir, 'archive', 'objects', path), 'utf8'))
    assert.deepEqual(archived.sort(), [original, revised].sort())
  } finally {
    database.close()
  }
})

test('report list filters and paginates in date order', async (t) => {
  const dataDir = setup(t)
  importSamples(dataDir)
  const app = createApp({ dataDir, version: 'test' })
  try {
    const response = await app.inject('/api/v1/reports?from=2024-04-01&to=2024-04-02&language=zh&type=ai-cli&pageSize=1')
    assert.equal(response.statusCode, 200)
    const { data, page } = response.json<ReportListResponse>()
    assert.deepEqual(page, { number: 1, size: 1, total: 2 })
    assert.deepEqual(data.map(({ date }) => date), ['2024-04-02'])
    const source = await app.inject('/api/v1/reports?sourceId=' + encodeURIComponent(sampleSource.id))
    assert.equal(source.statusCode, 200)
    assert.equal(source.json<ReportListResponse>().page.total, sampleReports.length)
  } finally {
    await app.close()
  }
})

test('report list rejects unknown fields, invalid dates, and conflicting filters', async (t) => {
  const app = createApp({ dataDir: setup(t), version: 'test' })
  try {
    for (const query of [
      'unknown=anything',
      'pageSize=101',
      'page=1&page=2',
      'date=2024-02-30',
      'date=2024-04-02&from=2024-04-01',
      'from=2024-04-02&to=2024-04-01',
    ]) {
      const response = await app.inject('/api/v1/reports?' + query)
      assert.equal(response.statusCode, 400, query)
      assert.equal(response.json().error.code, 'INVALID_REQUEST', query)
    }
  } finally {
    await app.close()
  }
})

test('report detail distinguishes an unknown ID from an unreadable archive', async (t) => {
  const dataDir = setup(t)
  const [id] = importSamples(dataDir)
  const app = createApp({ dataDir, version: 'test' })
  try {
    const missing = await app.inject('/api/v1/reports/unknown')
    assert.equal(missing.statusCode, 404)
    assert.equal(missing.json().error.code, 'REPORT_NOT_FOUND')
    const archiveDir = join(dataDir, 'archive', 'objects')
    for (const file of readdirSync(archiveDir)) {
      unlinkSync(join(archiveDir, file))
    }
    const unavailable = await app.inject('/api/v1/reports/' + id)
    assert.equal(unavailable.statusCode, 503)
    assert.equal(unavailable.json().error.code, 'ARCHIVE_UNAVAILABLE')
    assert.equal(unavailable.body.includes(dataDir), false)
  } finally {
    await app.close()
  }
})
