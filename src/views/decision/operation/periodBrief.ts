import { modes, type ChangeResult, type ChangeWindow } from './hospitalChange'
import type { Breakdown } from './departmentChange'

export type ChangeRow = ChangeResult & { group: string; name: string; id?: number; unit?: string }
export type BriefCheck = Breakdown & { versionNo?: string; definition?: string }

export function formatChange(n: number | undefined, key: string) {
  if (n == null) return '-'
  const sign = (key === 'delta' || key === 'percent' || key === 'dailyPercent') && n > 0 ? '+' : ''
  return sign + ((key === 'percent' || key === 'dailyPercent') ? n.toFixed(2) + '%' : n.toLocaleString('zh-CN', { maximumFractionDigits: 6 }))
}

export function buildBrief(period: ChangeWindow, source: ChangeRow[], splits: Map<number, BriefCheck>,
  names: Map<string, string>, generated: string) {
  const unequal = period.days !== period.priorDays
  const issues: string[] = []
  const definitions: string[] = []
  const rows = source.map((row): ChangeRow => {
    if (row.delta == null) return row
    const check = row.id ? splits.get(row.id) : undefined
    if (!check?.versionNo) {
      return { name: row.name, group: row.group, unit: row.unit,
        reason: check?.issue || '未核实快照版本与求和规则，暂不汇总' }
    }
    const definition = check.definition?.trim()
    if (!definition) issues.push(row.name + '：该版本未填写指标描述')
    definitions.push(row.name + '（版本 ' + check.versionNo + '，按日求和）\n' +
      (definition || '该版本未填写指标描述。'))
    return row
  })
  const departments: string[] = []
  const comparable = rows.filter(row => row.delta != null)
  const highlights = comparable.filter(row => row.percent != null && row.percent !== 0)
    .sort((a, b) => Math.abs(b.percent!) - Math.abs(a.percent!)).slice(0, 3)
    .map(row => row.name + ' ' + formatChange(row.percent, 'percent') + '（' +
      formatChange(row.delta, 'delta') + (row.unit || '') + '）')
  const table = rows.map(row => {
    if (row.reason) issues.push(row.name + '：' + row.reason)
    if (row.id && row.delta != null) {
      const split = splits.get(row.id)
      if (!split || split.issue) {
        issues.push(row.name + '：' + (split?.issue || '未获取科室拆解'))
      } else {
        if (split.incomplete) issues.push(row.name + '：' + split.incomplete +
          ' 个科室缺日快照，未分解增减量 ' + formatChange(split.remainder, 'delta') + (row.unit || ''))
        const changes = split.rows.filter(d => d.delta != null && d.delta !== 0).slice(0, 3)
        if (changes.length) departments.push(row.name + '：' + changes.map(d =>
          (names.get(d.code) || '未映射') + '（' + d.code + '）' + formatChange(d.delta, 'delta') +
          (row.unit || '')).join('；'))
      }
    }
    return [row.group, row.name, row.unit || '-', formatChange(row.prior, 'prior'),
      formatChange(row.current, 'current'), formatChange(row.delta, 'delta'), formatChange(row.percent, 'percent'),
      ...(unequal ? [formatChange(row.dailyPercent, 'dailyPercent')] : [])]
  })
  return {
    title: '全院运营变化简报',
    subtitle: modes[period.mode] + '：本期 ' + period.start + ' 至 ' + period.end + '（' + period.days + ' 天），对照期 ' + period.priorStart +
      ' 至 ' + period.priorEnd + '（' + period.priorDays + ' 天）。生成时间：' + generated,
    header: ['业务', '指标', '单位', '对照期', '本期', '增减量', '总量变幅', ...(unequal ? ['日均变幅'] : [])],
    table,
    sections: [
      { title: '主要变化', lines: ['共 ' + rows.length + ' 项指标，' + comparable.length +
        ' 项可计算增减量。' + (highlights.length ? '以下按总量变幅绝对值列出最多三项，变幅受基期大小影响。'
          : comparable.some(row => row.percent != null) ? '可计算变幅的指标均与对照期持平。'
          : '没有可计算变幅的指标，请查看待核事项。'), ...highlights] },
      { title: '科室变化', lines: departments.length ? departments : ['未取得可列示的科室增减。'] },
      { title: '待核事项', lines: issues.length ? issues : ['本次对照未发现缺数或对账差异。'] },
      { title: '指标口径与版本', lines: definitions.length ? definitions : ['本次没有可核实口径的汇总值。'] }
    ],
    note: (unequal ? '日均变幅按两期各自的自然日均值计算，未剔除节假日。' : '') + '每项列出增减绝对值最大的三个可比科室，缺日不补零。开单和执行按各自发生日统计，住院记费不是结算收入。变化仅供复核，不说明因果关系。'
  }
}

export type PeriodBrief = ReturnType<typeof buildBrief>

// The exported file is opened outside Vue, so escape every data value independently.
export function briefHtml(report: PeriodBrief) {
  const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const cells = (items: string[], tag: string) => items.map(s => '<' + tag + '>' + escape(s) + '</' + tag + '>').join('')
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>' + escape(report.title) +
    '</title><style>body{max-width:1050px;margin:32px auto;padding:0 16px;font:15px/1.7 sans-serif;color:#163636}' +
    'table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbcaca;padding:5px;text-align:right}' +
    'th{background:#eef7f6}td:nth-child(-n+2){text-align:left}h2{font-size:18px;break-after:avoid}tr,li{break-inside:avoid}li{white-space:pre-line;overflow-wrap:anywhere}</style>' +
    '<body><h1>' + escape(report.title) + '</h1><p>' + escape(report.subtitle) + '</p><table><thead><tr>' +
    cells(report.header, 'th') + '</tr></thead><tbody>' +
    report.table.map(row => '<tr>' + cells(row, 'td') + '</tr>').join('') + '</tbody></table>' +
    report.sections.map(s => '<h2>' + escape(s.title) + '</h2><ul>' + cells(s.lines, 'li') + '</ul>').join('') +
    '<p>' + escape(report.note) + '</p></body></html>'
}
