import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ReportSummary } from '../src/contracts/reports.ts'
import { preferredReport } from '../web/navigation.ts'

function report(id: string, language: ReportSummary['language']): ReportSummary {
  return {
    id,
    language,
    date: '2024-04-02',
    type: 'ai-cli',
    title: 'Sample',
    sourceUrl: 'https://example.com',
    updatedAt: '2024-04-02T00:00:00.000Z',
    completeness: 'complete',
  }
}

test('date navigation prefers the requested language and then falls back to Chinese', () => {
  const zh = report('zh', 'zh')
  const en = report('en', 'en')
  const und = report('und', 'und')
  assert.equal(preferredReport([und, en, zh], 'en'), en)
  assert.equal(preferredReport([en, zh], 'und'), zh)
  assert.equal(preferredReport([und], 'zh'), und)
})
