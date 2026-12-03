import './styles.css'
import type { ReportSummary } from '../src/contracts/reports.ts'
import { getReport, listReports } from './api.ts'
import { renderArticle, resolveWebLink } from './article.ts'
import { createNavigation, preferredReport } from './navigation.ts'

const nav = document.querySelector<HTMLElement>('#navigation')!
const status = document.querySelector<HTMLParagraphElement>('#status')!
const panel = document.querySelector<HTMLElement>('#report')!
const article = document.querySelector<HTMLElement>('#article')!
const date = document.querySelector<HTMLTimeElement>('#report-date')!
const source = document.querySelector<HTMLAnchorElement>('#source')!
const theme = document.querySelector<HTMLButtonElement>('#theme')!
const languages = {
  zh: document.querySelector<HTMLButtonElement>('#language-zh')!,
  en: document.querySelector<HTMLButtonElement>('#language-en')!,
}

function applyTheme(value: 'dark' | 'light') {
  document.documentElement.dataset.theme = value
  theme.textContent = value === 'dark' ? '浅色模式' : '深色模式'
}

applyTheme(localStorage.getItem('agents-radar-theme') === 'light' ? 'light' : 'dark')
theme.addEventListener('click', () => {
  const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  applyTheme(value)
  localStorage.setItem('agents-radar-theme', value)
})

function showStatus(message: string) {
  panel.hidden = true
  status.hidden = false
  status.textContent = message
}

async function start() {
  const reports = await listReports()
  if (reports.length === 0) {
    showStatus('暂无本地日报。可运行 pnpm seed:sample 导入样例后刷新。')
    return
  }

  const latest = reports.filter((report) => report.date === reports[0].date && report.type === reports[0].type)
  const defaultReport = preferredReport(latest, 'zh')
  const navigation = createNavigation(nav, reports)
  let pending: AbortController | undefined

  function languageVariant(selected: ReportSummary, language: 'zh' | 'en') {
    return reports.find((report) =>
      report.date === selected.date && report.type === selected.type && report.language === language,
    )
  }

  async function displaySelected() {
    const selected = reports.find((report) => '#' + report.id === location.hash) ?? defaultReport
    if (location.hash !== '#' + selected.id) history.replaceState(null, '', '#' + selected.id)
    navigation.activate(selected)

    pending?.abort()
    const request = new AbortController()
    pending = request
    showStatus('正在加载日报…')

    try {
      const report = await getReport(selected.id, request.signal)
      if (request.signal.aborted) return
      date.dateTime = report.date
      date.textContent = report.date
      const sourceUrl = resolveWebLink(report.sourceUrl)
      source.hidden = !sourceUrl
      source.href = sourceUrl?.href ?? ''

      for (const language of ['zh', 'en'] as const) {
        const button = languages[language]
        const variant = languageVariant(selected, language)
        button.disabled = !variant
        button.setAttribute('aria-pressed', String(report.language === language))
        button.onclick = variant ? () => { location.hash = variant.id } : null
      }

      renderArticle(article, report)
      status.hidden = true
      panel.hidden = false
      window.scrollTo(0, 0)
    } catch (error) {
      if (request.signal.aborted) return
      console.error(error)
      showStatus('这篇日报暂时无法读取。请刷新，或选择其他日报。')
    }
  }

  window.addEventListener('hashchange', () => { void displaySelected() })
  await displaySelected()
}

start().catch((error: unknown) => {
  console.error(error)
  showStatus('无法加载日报归档。请确认本地服务已启动后刷新。')
})
