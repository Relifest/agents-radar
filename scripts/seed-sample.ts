import { readFileSync } from 'node:fs'
import { loadConfig } from '../src/config.ts'
import { createReportService } from '../src/features/reports/service.ts'
import type { ReportInput, ReportSource } from '../src/features/reports/repository.ts'
import { openDatabase } from '../src/platform/database.ts'

const sampleDateAndTitle = [
  { date: '2024-04-02', zh: 'AI CLI 工具日报', en: 'AI CLI Tools Digest' },
  { date: '2024-04-01', zh: 'AI CLI 工具日报', en: 'AI CLI Tools Digest' },
]

export const sampleSource: ReportSource = {
  id: 'sample-reports',
  sourceKey: 'sample:phase-1',
  kind: 'sample',
  target: 'local-fixtures',
  displayName: 'Agents Radar 样例日报',
}

export const sampleReports: (Omit<ReportInput, 'markdown'> & { file: URL })[] =
  sampleDateAndTitle.flatMap(({ date, zh, en }) =>
    (['zh', 'en'] as const).map((language) => {
      const fileName = `${date}-${language}.md`
      return {
        date,
        title: language === 'zh' ? zh : en,
        language,
        type: 'ai-cli',
        sourceUrl: 'https://example.com/digests/' + fileName,
        file: new URL('../tests/fixtures/reports/' + fileName, import.meta.url),
      }
    }),
  )

export function importSamples(dataDir: string) {
  const database = openDatabase(dataDir)
  try {
    const reports = createReportService(database, dataDir)
    return sampleReports.map(({ file, ...report }) => reports.importReport(
      { ...report, markdown: readFileSync(file, 'utf8') },
      sampleSource,
    ))
  } finally {
    database.close()
  }
}

if (import.meta.main) {
  const { dataDir } = loadConfig()
  const ids = importSamples(dataDir)
  console.log(`已准备 ${ids.length} 篇中英文样例日报。`)
}
