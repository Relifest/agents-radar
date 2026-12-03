import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type { ReportDetail, ReportListQuery, ReportListResponse, ReportSummary } from '../../contracts/reports.ts'

export type ReportInput = Pick<ReportSummary, 'date' | 'type' | 'title' | 'language' | 'sourceUrl'> & {
  markdown: string
}

export interface ReportSource {
  id: string
  sourceKey: string
  kind: string
  target: string
  displayName: string
}

interface StoredReport extends ReportSummary {
  archivePath: string
}

const reportColumns = `
  c.id, c.date, c.category AS type, c.title, c.language,
  o.source_url AS sourceUrl, c.updated_at AS updatedAt, c.completeness
`

const currentReportRows = `
  FROM contents c
  JOIN observations o ON o.id = c.current_observation_id
`

export function createReportRepository(database: Database.Database) {
  const saveSource = database.prepare(`
    INSERT INTO sources (id, source_key, kind, target, display_name, created_at)
    VALUES (@id, @sourceKey, @kind, @target, @displayName, @now)
    ON CONFLICT(id) DO NOTHING
  `)
  const findIdentity = database.prepare<[string], { id: string }>(
    'SELECT id FROM contents WHERE identity_key = ?',
  )
  const createContent = database.prepare(`
    INSERT INTO contents (id, identity_key, kind, title, category, language, date, updated_at, completeness)
    VALUES (@id, @identityKey, 'report', @title, @type, @language, @date, @now, 'complete')
  `)
  const saveObservation = database.prepare(`
    INSERT INTO observations (id, content_id, source_id, source_url, fetched_at, content_hash, archive_path, raw_format)
    VALUES (@id, @contentId, @sourceId, @sourceUrl, @now, @contentHash, @archivePath, 'markdown')
    ON CONFLICT(content_id, source_id, source_url, content_hash) DO NOTHING
  `)
  const findObservation = database.prepare<[string, string, string, string], { id: string }>(`
    SELECT id FROM observations
    WHERE content_id = ? AND source_id = ? AND source_url = ? AND content_hash = ?
  `)
  const setCurrentReport = database.prepare(`
    UPDATE contents
    SET current_observation_id = @observationId, title = @title, updated_at = @now
    WHERE id = @contentId
      AND (current_observation_id IS NOT @observationId OR title <> @title)
  `)
  const findDetail = database.prepare<[string], StoredReport>(`
    SELECT ${reportColumns}, o.archive_path AS archivePath
    ${currentReportRows}
    WHERE c.id = ? AND c.kind = 'report'
  `)
  const listSources = database.prepare<[string], ReportDetail['sources'][number]>(`
    SELECT source_id AS sourceId, source_url AS url, MAX(fetched_at) AS fetchedAt
    FROM observations
    WHERE content_id = ?
    GROUP BY source_id, source_url
    ORDER BY fetchedAt DESC, sourceId, url
  `)

  const saveReport = database.transaction((
    report: ReportInput,
    source: ReportSource,
    archive: { contentHash: string; archivePath: string },
  ) => {
    const now = new Date().toISOString()
    const identityKey = `report:agents-radar:${report.date}:${report.type}:${report.language}`
    saveSource.run({ ...source, now })

    const existing = findIdentity.get(identityKey)
    const contentId = existing?.id ?? randomUUID()
    if (!existing) createContent.run({ ...report, id: contentId, identityKey, now })

    const observation = {
      id: randomUUID(),
      contentId,
      sourceId: source.id,
      sourceUrl: report.sourceUrl,
      now,
      ...archive,
    }
    const observationId = saveObservation.run(observation).changes
      ? observation.id
      : findObservation.get(contentId, source.id, report.sourceUrl, archive.contentHash)!.id
    setCurrentReport.run({ contentId, observationId, title: report.title, now })
    return contentId
  })

  function list(query: ReportListQuery): ReportListResponse {
    const filters = ["c.kind = 'report'"]
    const parameters: Record<string, string | number> = {}
    const addFilter = (condition: string, key: string, value: string | undefined) => {
      if (value === undefined) return
      filters.push(condition)
      parameters[key] = value
    }

    addFilter('c.date = @date', 'date', query.date)
    addFilter('c.date >= @from', 'from', query.from)
    addFilter('c.date <= @to', 'to', query.to)
    addFilter('c.category = @type', 'type', query.type)
    addFilter('c.language = @language', 'language', query.language)
    addFilter(
      'EXISTS (SELECT 1 FROM observations WHERE content_id = c.id AND source_id = @sourceId)',
      'sourceId',
      query.sourceId,
    )

    const rows = `${currentReportRows} WHERE ${filters.join(' AND ')}`
    const { total } = database.prepare<[typeof parameters], { total: number }>(
      `SELECT count(*) AS total ${rows}`,
    ).get(parameters)!
    const data = database.prepare<[typeof parameters], ReportSummary>(`
      SELECT ${reportColumns} ${rows}
      ORDER BY c.date DESC, c.id ASC
      LIMIT @limit OFFSET @offset
    `).all({ ...parameters, limit: query.pageSize, offset: (query.page - 1) * query.pageSize })

    return { data, page: { number: query.page, size: query.pageSize, total } }
  }

  return {
    saveReport: saveReport.immediate,
    list,
    detail: (id: string) => findDetail.get(id),
    sources: (id: string) => listSources.all(id),
  }
}
