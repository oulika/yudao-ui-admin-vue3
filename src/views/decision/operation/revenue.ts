import type { DecisionIndicatorSnapshot as Snapshot } from '@/api/decision'
import { comparison } from './comparison'

// Split the interaction term equally so the two effects reconcile to the observed change.
export function revenueFactors(
  income: Snapshot, before: Snapshot, count: Snapshot, oldCount: Snapshot, period: string
) {
  const all = [income, before, count, oldCount]
  if (all.some(s => s.dataStatus !== 'NORMAL' || s.indicatorValue == null ||
    !Number.isFinite(Number(s.indicatorValue)))) return { reason: '存在缺失或无效数值' }
  if (all.some(s => (s.dimensionType || '') !== (income.dimensionType || '') ||
    (s.dimensionCode || '') !== (income.dimensionCode || ''))) return { reason: '统计范围不同' }
  if (income.metricId !== before.metricId || count.metricId !== oldCount.metricId ||
    income.metricId === count.metricId || income.periodStartDate !== count.periodStartDate ||
    income.periodEndDate !== count.periodEndDate || before.periodStartDate !== oldCount.periodStartDate ||
    before.periodEndDate !== oldCount.periodEndDate) return { reason: '收入和业务量的两期统计区间不一致' }
  const reason = comparison(income, before, period, false).reason ||
    comparison(count, oldCount, period, false).reason
  if (reason) return { reason }
  const q1 = Number(count.indicatorValue), q0 = Number(oldCount.indicatorValue)
  if (![q1, q0].every(q => q > 0 && Number.isSafeInteger(q))) return { reason: '两期业务量均须为正整数' }
  const p1 = Number(income.indicatorValue) / q1, p0 = Number(before.indicatorValue) / q0
  const delta = Number((income.indicatorValue - before.indicatorValue).toFixed(6))
  const volume = Number(((q1 - q0) * (p0 + p1) / 2).toFixed(6))
  return { delta, volume, perVisit: Number((delta - volume).toFixed(6)), q0, q1, p0, p1 }
}
