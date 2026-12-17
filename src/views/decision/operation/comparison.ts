import dayjs from 'dayjs'
import type { DecisionIndicatorSnapshot as Snapshot } from '@/api/decision'

export function priorDate(date: string, period: string, yearly = false) {
  const d = dayjs(date)
  if (period === 'WEEK') return d.subtract(yearly ? 52 : 1, 'week').format('YYYY-MM-DD')
  if (period === 'DAY' && !yearly) return d.subtract(1, 'day').format('YYYY-MM-DD')
  const months = yearly || period === 'YEAR' ? 12 : period === 'QUARTER' ? 3 : 1
  const prior = d.subtract(months, 'month')
  return (period !== 'DAY' && d.date() === d.daysInMonth() ? prior.endOf('month') : prior).format(
    'YYYY-MM-DD'
  )
}

export function comparison(
  current: Snapshot,
  previous: Snapshot | undefined,
  period: string,
  yearly: boolean
) {
  const end = priorDate(current.periodEndDate, period, yearly)
  if (!previous || previous.periodEndDate !== end || previous.indicatorValue == null) {
    return { end, reason: '缺少对照期数据' }
  }
  if (!current.metricVersionId || current.metricVersionId !== previous.metricVersionId) {
    return { end, reason: '指标版本不同' }
  }
  if (previous.periodStartDate !== priorDate(current.periodStartDate, period, yearly)) {
    return { end, reason: '统计区间不匹配' }
  }
  const base = Number(previous.indicatorValue)
  const delta = Number((Number(current.indicatorValue) - base).toFixed(6))
  const rate =
    base > 0 ? ((delta / base) * 100).toFixed(2) + '%' : base === 0 ? '基数为零' : '基数为负'
  return { end, base, delta, rate }
}
