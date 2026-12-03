import type { ReportLanguage, ReportSummary } from '../src/contracts/reports.ts'

export function preferredReport(variants: ReportSummary[], language: ReportLanguage) {
  return variants.find((report) => report.language === language)
    ?? variants.find((report) => report.language === 'zh')
    ?? variants[0]
}

export function createNavigation(nav: HTMLElement, reports: ReportSummary[]) {
  const dates = new Map<string, Map<string, ReportSummary[]>>()

  for (const report of reports) {
    const types = dates.get(report.date) ?? new Map<string, ReportSummary[]>()
    const variants = types.get(report.type) ?? []
    variants.push(report)
    types.set(report.type, variants)
    dates.set(report.date, types)
  }

  const sections = Array.from(dates, ([date, types]) => {
    const group = document.createElement('details')
    const heading = document.createElement('summary')
    heading.textContent = date
    const list = document.createElement('ul')
    group.append(heading, list)

    const links = Array.from(types, ([type, variants]) => {
      const item = document.createElement('li')
      const link = document.createElement('a')
      item.append(link)
      list.append(item)
      return { type, variants, link }
    })
    nav.append(group)
    return { date, group, links }
  })

  return {
    activate(selected: ReportSummary) {
      for (const { date, group, links } of sections) {
        const selectedDate = date === selected.date
        if (selectedDate) group.open = true

        for (const { type, variants, link } of links) {
          const current = selectedDate && type === selected.type
          const report = preferredReport(variants, selected.language)
          link.href = '#' + report.id
          link.textContent = report.title
          if (current) link.setAttribute('aria-current', 'true')
          else link.removeAttribute('aria-current')
        }
      }
    },
  }
}
