import DOMPurify from 'dompurify'
import { marked } from 'marked'
import type { ReportDetail } from '../src/contracts/reports.ts'

export function resolveWebLink(value: string, base?: string) {
  try {
    const url = new URL(value, base)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : undefined
  } catch {
    return undefined
  }
}

export function renderArticle(article: HTMLElement, report: ReportDetail) {
  const html = marked.parse(report.markdown, { gfm: true, breaks: true, async: false })
  const body = DOMPurify.sanitize(html, {
    ADD_TAGS: ['details', 'summary'],
    ADD_ATTR: ['open'],
    FORBID_TAGS: ['style'],
    FORBID_ATTR: ['style'],
    RETURN_DOM_FRAGMENT: true,
  })

  if (!body) throw new Error('Could not render report Markdown')

  // Relative links refer to the original report, so they need its URL as their base.
  for (const link of body.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = link.getAttribute('href')!
    const resolved = resolveWebLink(href, report.sourceUrl)
    if (resolved) link.href = resolved.href
  }

  article.lang = report.language === 'zh' ? 'zh-CN' : report.language
  article.replaceChildren(body)
}
