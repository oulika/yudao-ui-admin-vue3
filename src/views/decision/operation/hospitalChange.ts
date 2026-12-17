import dayjs from 'dayjs'
import type { DecisionIndicatorSnapshot as Snapshot } from '@/api/decision'

export const hospitalMeasures = [
  ['门诊', 'HIS_GH_VALID', '未退挂号人次'],
  ['住院', 'HIS_ZY_IN', '住院登记人次'],
  ['住院', 'HIS_ZY_OUT', '出院人次'],
  ['住院费用', 'HIS_IPF_TOTAL', '住院记费总额'],
  ['门诊医技', 'HIS_MYJ_ORD', '门诊医技开单量'],
  ['门诊医技', 'HIS_MYJ_EXEC', '门诊医技实际执行量'],
  ['住院医技', 'HIS_ZYJ_ORD', '住院医技开单量'],
  ['住院医技', 'HIS_ZYJ_EXEC', '住院医技实际执行量']
] as const

export const modes = { previous: '前一等长区间', month: '自然月环比', year: '去年同期' }
export type ChangeMode = keyof typeof modes

export function changeWindow(range?: string[], mode: ChangeMode = 'previous') {
  if (range?.length !== 2) return
  const start = dayjs(range[0])
  const end = dayjs(range[1])
  const days = end.diff(start, 'day') + 1
  if (!Number.isInteger(days) || days < 1 || days > 366 || !end.isBefore(dayjs(), 'day')) return
  let before = start.subtract(days, 'day')
  let until = start.subtract(1, 'day')
  if (mode === 'month') {
    if (start.date() !== 1 || !start.endOf('month').isSame(end, 'day')) return
    before = start.subtract(1, 'month')
  } else if (mode === 'year') {
    before = start.subtract(1, 'year')
    until = end.subtract(1, 'year')
    if (before.date() !== start.date()) return
    if (start.date() === 1 && end.date() === end.daysInMonth()) until = until.endOf('month').startOf('day')
    else if (until.date() !== end.date()) return
    if (!until.isBefore(start, 'day')) return
  }
  return {
    mode, days, priorDays: until.diff(before, 'day') + 1, start: range[0], end: range[1],
    priorStart: before.format('YYYY-MM-DD'), priorEnd: until.format('YYYY-MM-DD')
  }
}

export type ChangeWindow = NonNullable<ReturnType<typeof changeWindow>>
export interface ChangeResult {
  prior?: number
  current?: number
  delta?: number
  percent?: number
  dailyPercent?: number
  reason?: string
}

export function compareHospital(rows: Snapshot[], period: ChangeWindow, money: boolean): ChangeResult {
  const dates = new Map<string, Snapshot>()
  for (const row of rows) {
    if (row.dimensionType || row.dimensionCode) continue
    const date = row.periodEndDate
    if (date < period.priorStart || date > period.end || (date > period.priorEnd && date < period.start)) continue
    if (dates.has(date)) return { reason: date + ' 重复快照' }
    dates.set(date, row)
  }
  let version: number | undefined
  let prior = 0
  let current = 0
  const before = dayjs(period.priorStart)
  const start = dayjs(period.start)
  for (let i = 0; i < period.priorDays + period.days; i++) {
    const date = (i < period.priorDays ? before.add(i, 'day') : start.add(i - period.priorDays, 'day')).format('YYYY-MM-DD')
    const row = dates.get(date)
    if (!row) return { reason: date + ' 缺少可用全院数据' }
    if (row.periodStartDate !== date || row.dataStatus !== 'NORMAL' || !row.metricVersionId)
      return { reason: date + ' 快照异常' }
    if (version != null && version !== row.metricVersionId) return { reason: date + ' 指标版本变化' }
    version = row.metricVersionId
    const value = Number(row.indicatorValue)
    if (row.indicatorValue == null || !Number.isFinite(value) ||
      (!money && (!Number.isSafeInteger(value) || value < 0))) return { reason: date + ' 数值异常' }
    if (i < period.priorDays) prior += value
    else current += value
  }
  prior = Number(prior.toFixed(6))
  current = Number(current.toFixed(6))
  const delta = Number((current - prior).toFixed(6))
  if (prior <= 0 || current < 0) return { prior, current, delta, reason: '基期非正或本期为负，不算变幅' }
  const result: ChangeResult = { prior, current, delta, percent: 100 * delta / prior }
  if (period.days !== period.priorDays)
    result.dailyPercent = 100 * ((current / period.days) / (prior / period.priorDays) - 1)
  return result
}
