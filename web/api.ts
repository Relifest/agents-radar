import type { DetailResponse, ReportDetail, ReportListResponse, ReportSummary } from '../src/contracts/reports.ts'

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json() as Promise<T>
}

export async function listReports(): Promise<ReportSummary[]> {
  const reports: ReportSummary[] = []
  let page = 1
  let total: number

  do {
    const response = await getJson<ReportListResponse>(`/api/v1/reports?pageSize=100&page=${page}`)
    reports.push(...response.data)
    total = response.page.total
    if (response.data.length < response.page.size) break
    page += 1
  } while (reports.length < total)

  return reports
}

export async function getReport(id: string, signal: AbortSignal): Promise<ReportDetail> {
  const response = await getJson<DetailResponse<ReportDetail>>(
    '/api/v1/reports/' + encodeURIComponent(id),
    signal,
  )
  return response.data
}
