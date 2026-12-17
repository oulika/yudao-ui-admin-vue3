import type { DecisionIndicatorSnapshot as Snapshot } from '@/api/decision'
import { reconciles } from '../department/contribution'
import type { ChangeWindow } from './hospitalChange'

export interface DepartmentChange {
  code: string
  prior?: number
  current?: number
  delta?: number
  missing: number
}
export interface Breakdown {
  rows: DepartmentChange[]
  issue?: string
  incomplete?: number
  remainder?: number
}

export function departmentChange(data: Snapshot[], period: ChangeWindow, net: number, rule?: string): Breakdown {
  if (rule !== 'SUM') return { rows: [], issue: '仅支持按科室求和的 HIS 指标' }
  const days = new Map<string, Snapshot[]>()
  const departments = new Map<string, { prior: number; current: number; before: number; after: number }>()
  const totals = data.filter(r => !r.dimensionType && !r.dimensionCode &&
    ((r.periodEndDate >= period.priorStart && r.periodEndDate <= period.priorEnd) ||
     (r.periodEndDate >= period.start && r.periodEndDate <= period.end)))
  if (totals.length !== period.days + period.priorDays || new Set(totals.map(t => t.periodEndDate)).size !== totals.length)
    return { rows: [], issue: '全院快照不完整，无法核对科室变化' }
  for (const row of data) {
    if (row.dimensionType !== 'DEPT') continue
    const date = row.periodEndDate
    if (!days.has(date)) days.set(date, [])
    days.get(date)!.push(row)
  }
  for (const total of totals) {
    const date = total.periodEndDate
    const rows = days.get(date) || []
    if (!rows.length || rows.some(r => r.dataStatus !== 'NORMAL') || !reconciles(rows, total))
      return { rows: [], issue: date + ' 科室数据缺失，或批次、版本、合计与全院不符' }
    for (const row of rows) {
      const code = row.dimensionCode!
      const sum = departments.get(code) || { prior: 0, current: 0, before: 0, after: 0 }
      if (date < period.start) {
        sum.prior += Number(row.indicatorValue)
        sum.before++
      } else {
        sum.current += Number(row.indicatorValue)
        sum.after++
      }
      departments.set(code, sum)
    }
  }
  const round = (n: number) => Number(n.toFixed(6))
  const rows: DepartmentChange[] = []
  let incomplete = 0
  let comparable = 0
  for (const [code, sum] of departments) {
    const missing = period.days + period.priorDays - sum.before - sum.after
    const prior = sum.before === period.priorDays ? round(sum.prior) : undefined
    const current = sum.after === period.days ? round(sum.current) : undefined
    const delta = current != null && prior != null ? round(current - prior) : undefined
    if (delta == null) incomplete++
    else comparable += delta
    rows.push({ code, prior, current, delta, missing })
  }
  rows.sort((a, b) => Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0) || a.missing - b.missing)
  return { rows, incomplete, remainder: round(net - comparable) }
}
