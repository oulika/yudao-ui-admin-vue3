import dayjs from 'dayjs'
import type { DecisionIndicatorSnapshot as Snapshot } from '@/api/decision'

export function dailySeries(records: Snapshot[], start: string, end: string) {
  const byDate = new Map(records.map(row => [row.periodEndDate, row.indicatorValue]))
  const dates: string[] = []
  const values: (number | '-')[] = []
  const today = dayjs().format('YYYY-MM-DD')
  const first = dayjs(start)
  const days = dayjs(end < today ? end : today).diff(first, 'day') + 1
  if (days > 3660) throw new RangeError('日趋势区间过长')
  for (let i = 0; i < days; i++) {
    const date = first.add(i, 'day').format('YYYY-MM-DD')
    const value = byDate.get(date)
    dates.push(date)
    values.push(value != null && Number.isFinite(Number(value)) ? Number(value) : '-')
  }
  return { dates, values }
}

export function latestRanking(source: Snapshot[], dimension: string, limit: number, totals: Snapshot[]) {
  const rows = source.filter(r => r.dimensionType === dimension && r.dimensionCode && r.dataStatus === 'NORMAL')
  const date = rows.reduce((latest, r) => r.periodEndDate > latest ? r.periodEndDate : latest, '')
  const current = rows.filter(r => r.periodEndDate === date)
  if (!current.length) return { records: [], date, issue: '' }
  const reference = totals.find(r => r.periodEndDate === date) || current[0]
  if (new Set(current.map(r => r.dimensionCode)).size !== current.length ||
      current.some(r => !r.calculationBatchId || r.calculationBatchId !== reference.calculationBatchId ||
        !r.metricVersionId || r.metricVersionId !== reference.metricVersionId ||
        r.periodStartDate !== reference.periodStartDate || r.indicatorValue == null ||
        !Number.isFinite(Number(r.indicatorValue)))) {
    return { records: [], date, issue: '快照重复、数值无效或批次与口径不一致，暂不排名' }
  }
  current.sort((a, b) => Number(b.indicatorValue) - Number(a.indicatorValue) ||
    String(a.dimensionCode).localeCompare(String(b.dimensionCode)))
  return { records: current.slice(0, Math.max(1, Math.min(limit, 100))), date, issue: '' }
}
