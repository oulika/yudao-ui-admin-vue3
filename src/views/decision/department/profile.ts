import type { DecisionIndicatorSnapshot as Snapshot, DecisionMetric } from '@/api/decision'
import { comparison, priorDate } from '../operation/comparison'

const domains: Record<string, string> = {
  OUTPATIENT: '门诊', INPATIENT: '住院', SURGERY: '手术', QUALITY: '质量',
  FINANCE: '财务', COST: '成本', HR: '人力', OTHER: '其他'
}

function valid(row?: Snapshot) {
  return row?.dataStatus === 'NORMAL' && row.indicatorValue != null && Number.isFinite(Number(row.indicatorValue))
}

export function profileRows(metrics: DecisionMetric[], snapshots: Snapshot[]) {
  const byMetric = new Map<number, Snapshot[]>()
  for (const row of snapshots) {
    const history = byMetric.get(row.metricId) || []
    history.push(row)
    byMetric.set(row.metricId, history)
  }
  return metrics.flatMap(metric => {
    if (!metric.id || metric.status !== 1) return []
    const history = byMetric.get(metric.id)
    if (!history?.length) return []
    const current = history.sort((a, b) => b.periodEndDate.localeCompare(a.periodEndDate))[0]
    const period = metric.aggregationPeriod || 'MONTH'
    const compare = (yearly: boolean) => {
      if (!valid(current)) return undefined
      const target = priorDate(current.periodEndDate, period, yearly)
      const previous = history.find(row => row.periodEndDate === target && valid(row))
      return comparison(current, previous, period, yearly)
    }
    const prior = period === 'YEAR' ? undefined : compare(false)
    const year = compare(true)
    const delta = (period === 'YEAR' ? year : prior)?.delta
    return [{
      id: metric.id, name: metric.metricName, code: metric.metricCode,
      domain: domains[metric.domain] || metric.domain, unit: metric.unit || '',
      start: current.periodStartDate, end: current.periodEndDate,
      valid: valid(current), value: valid(current) ? current.indicatorValue : '缺数',
      direction: delta == null ? 'missing' : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
      prior, year
    }]
  })
}
