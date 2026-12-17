import type { DecisionIndicatorSnapshot as Snapshot } from '@/api/decision'

export function reconciles(rows: Snapshot[], total: Snapshot) {
  const codes = new Set(rows.map(row => row.dimensionCode))
  return total.calculationBatchId != null && codes.size === rows.length &&
    rows.every(row => row.dimensionCode && row.calculationBatchId === total.calculationBatchId &&
      row.periodStartDate === total.periodStartDate && row.periodEndDate === total.periodEndDate &&
      row.metricVersionId === total.metricVersionId && row.indicatorValue != null) &&
    Math.abs(rows.reduce((sum, row) => sum + Number(row.indicatorValue), 0) - Number(total.indicatorValue)) < 0.000001
}

export function contribution(current: Snapshot[], prior: Snapshot[], totals: Snapshot[], type?: string) {
  if (!['SUM', 'COUNT'].includes(type || '')) return { reason: '当前指标口径不支持按科室分解增减额' }
  if (!current.length || !prior.length) return { reason: '缺少本期或上期科室数据' }
  const findTotal = (row: Snapshot) => totals.find(t => t.periodEndDate === row.periodEndDate)
  const now = findTotal(current[0]), before = findTotal(prior[0])
  if (!now || !before) return { reason: '缺少全院汇总，无法核对贡献率' }
  if (!now.metricVersionId || now.metricVersionId !== before.metricVersionId) return { reason: '两期指标版本不一致' }
  if (!reconciles(current, now) || !reconciles(prior, before)) return { reason: '科室合计或计算批次与全院快照不一致' }
  const old = new Map(prior.map(row => [row.dimensionCode, Number(row.indicatorValue)]))
  if (old.size !== current.length || current.some(row => !old.has(row.dimensionCode))) {
    return { reason: '两期科室范围不同，缺失科室未按零计算' }
  }
  const net = Number((Number(now.indicatorValue) - Number(before.indicatorValue)).toFixed(6))
  return { net }
}
