import type Database from 'better-sqlite3'
import type { ReportDetail } from '../../contracts/reports.ts'
import { createArchive } from '../../platform/archive.ts'
import { createReportRepository } from './repository.ts'
import type { ReportInput, ReportSource } from './repository.ts'

export class ReportArchiveError extends Error {}

export function createReportService(database: Database.Database, dataDir: string) {
  const repository = createReportRepository(database)
  const archive = createArchive(dataDir)

  function detail(id: string): ReportDetail | undefined {
    const report = repository.detail(id)
    if (!report) return undefined

    const { archivePath, ...summary } = report
    let markdown: string
    try {
      markdown = archive.readMarkdown(archivePath)
    } catch (error) {
      throw new ReportArchiveError('Report archive is temporarily unavailable', { cause: error })
    }

    return {
      ...summary,
      markdown,
      sources: repository.sources(id),
      feedback: null,
      supplements: [],
    }
  }

  return {
    importReport(report: ReportInput, source: ReportSource) {
      const stored = archive.writeMarkdown(report.markdown)
      return repository.saveReport(report, source, stored)
    },
    list: repository.list,
    detail,
  }
}
