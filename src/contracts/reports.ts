export type ReportLanguage = 'zh' | 'en' | 'und'

export interface ReportSummary {
  id: string
  date: string
  type: string
  title: string
  language: ReportLanguage
  sourceUrl: string
  updatedAt: string
  completeness: 'complete' | 'partial'
}

export interface ReportDetail extends ReportSummary {
  markdown: string
  sources: { sourceId: string; url: string; fetchedAt: string }[]
  feedback: { useful: boolean; readLater: boolean; updatedAt: string } | null
  supplements: {
    id: string
    kind: string
    title: string
    category: string
    sourceUrl: string
    updatedAt: string
  }[]
}

export interface Page {
  number: number
  size: number
  total: number
}

export interface DetailResponse<T> {
  data: T
}

export interface ReportListResponse extends DetailResponse<ReportSummary[]> {
  page: Page
}

export interface ReportListQuery {
  date?: string
  from?: string
  to?: string
  type?: string
  language?: ReportLanguage
  sourceId?: string
  page: number
  pageSize: number
}

export const reportListQuerySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    from: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    to: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    type: { type: 'string', minLength: 1, maxLength: 100 },
    language: { type: 'string', enum: ['zh', 'en', 'und'] },
    sourceId: { type: 'string', minLength: 1, maxLength: 100 },
    page: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER, default: 1 },
    pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
  },
} as const
