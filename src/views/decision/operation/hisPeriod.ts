import type { DecisionIndicatorSnapshot as Snapshot } from '@/api/decision'
import dayjs from 'dayjs'

export const chargeCodes = ['HIS_IPF_TOTAL', 'HIS_IPF_DRUG', 'HIS_IPF_MAT', 'HIS_IPF_OTHER', 'HIS_IPF_BAD']

function chargeIssue([total, drug, material, other, bad]: number[]) {
  if (![total, drug, material, other].every(Number.isFinite) || !Number.isSafeInteger(bad) || bad < 0)
    return '记费数据缺失或异常，暂不计算占比。'
  if (bad) return '有 ' + bad + ' 条待核记录，请核对金额、费用科室和分类字典。'
  if (total <= 0 || Math.min(drug, material, other) < 0) return '总额非正或分类净额为负，请核对冲销。'
  if (Math.abs(total - drug - material - other) > 0.0000005) return '分类金额与记费总额不符。'
  return ''
}

export function chargeSummary(values: number[]) {
  const [total, drug, material] = values
  return chargeIssue(values) || '药品记费占比 ' + (100 * drug / total).toFixed(2) +
    '% · 材料记费占比 ' + (100 * material / total).toFixed(2) + '%（住院记费总额 ' +
    total.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + ' 元）'
}

export const registrationCodes = ['HIS_GH_TOTAL', 'HIS_GH_VALID', 'HIS_GH_RETURN']
export const stayCodes = ['HIS_LOS_DAYS', 'HIS_LOS_N', 'HIS_LOS_D0', 'HIS_LOS_D7', 'HIS_LOS_LONG', 'HIS_LOS_BAD']

export function stayIssue([days, n, same, short, long, bad]: number[]) {
  if (![days, n, same, short, long, bad].every(v => Number.isSafeInteger(v) && v >= 0))
    return '住院数据缺失或异常，暂不计算平均住院日。'
  if (bad) return '存在待核记录，请先核对住院号及入出院时间。'
  if (same + short + long !== n || days < short + 8 * long || (!long && days > short * 7))
    return '住院时长分组与汇总不一致，请核对同步结果。'
  return ''
}

function orderIssue([ordered, done, waiting, bad]: number[]) {
  if (![ordered, done, waiting, bad].every(v => Number.isSafeInteger(v) && v >= 0))
    return '开单数据缺失或异常，暂不计算完成率。'
  if (ordered !== done + waiting + bad) return '开单量与状态分项不符，请核对同步结果。'
  return bad ? '有 ' + bad + ' 单待核，请核对执行科室、状态及时间。' : ''
}

export function orderSummary(values: number[]) {
  const [ordered, done, waiting] = values
  return orderIssue(values) || (ordered
    ? '开单完成率 ' + (100 * done / ordered).toFixed(2) + '%（同批已执行 ' + done +
      ' 单 ÷ 开单 ' + ordered + ' 单），待执行 ' + waiting + ' 单'
    : '开单量为零，不计算完成率。')
}

// Reconcile before summing: opposite errors on two days must not cancel each other.
export function summarizePeriod(start: string, end: string, scope: Snapshot,
  kind: 'registration' | 'stays' | 'charges' | 'orders', series: { name: string; rows: Snapshot[] }[]) {
  const charges = kind === 'charges'
  const stays = kind === 'stays'
  const count = dayjs(end).diff(dayjs(start), 'day') + 1
  if (!Number.isInteger(count) || count < 1 || count > 366) return '请选择不超过366天的有效区间。'
  const maps = series.map(({ rows }) => {
    const days = new Map<string, Snapshot | null>()
    for (const row of rows) {
      if ((row.dimensionType || '') !== (scope.dimensionType || '') ||
          (row.dimensionCode || '') !== (scope.dimensionCode || '')) continue
      days.set(row.periodEndDate, days.has(row.periodEndDate) ? null : row)
    }
    return days
  })
  const versions = new Map<number, number>()
  const totals = series.map(() => 0)
  const issues: string[] = []
  for (let i = 0; i < count; i++) {
    const date = dayjs(start).add(i, 'day').format('YYYY-MM-DD')
    const values: number[] = []
    const errors: string[] = []
    maps.forEach((days, j) => {
      const row = days.get(date)
      const name = series[j].name
      if (!row || row.periodStartDate !== date || row.dataStatus !== 'NORMAL' ||
          row.indicatorValue == null || !Number.isFinite(Number(row.indicatorValue)) ||
          (!charges && (!Number.isSafeInteger(Number(row.indicatorValue)) || Number(row.indicatorValue) < 0)) ||
          !row.metricVersionId) {
        errors.push(name + (row === undefined ? '缺数' : row === null ? '重复' : '异常'))
      } else if (versions.has(j) && versions.get(j) !== row.metricVersionId) {
        errors.push(name + '版本变化')
      } else {
        versions.set(j, row.metricVersionId)
        values.push(Number(row.indicatorValue))
      }
    })
    const issue = errors.join('、') || (kind === 'orders' ? orderIssue(values) : charges ? chargeIssue(values) : stays ? stayIssue(values) :
      values[0] !== values[1] + values[2] ? '登记与未退、退号合计不一致' : '')
    if (issue) issues.push(date + '：' + issue)
    else values.forEach((v, index) => { totals[index] += v })
  }
  if (issues.length) return '区间暂不汇总，' + issues.length + ' 天待核。' + issues.slice(0, 3).join('；') +
    (issues.length > 3 ? '（仅列前3天）' : '')
  if (kind === 'orders') return '区间' + orderSummary(totals)
  if (charges) return '区间' + chargeSummary(totals)
  const [first, second, third] = totals
  if (stays) return second ? '区间平均住院日：' + (first / second).toFixed(2) + ' 天（' + first +
    ' 天 ÷ ' + second + ' 人次），住院8天及以上占比：' + (100 * totals[4] / second).toFixed(2) + '%'
    : '区间无有效出院人次，不计算平均住院日。'
  return first ? '区间退号占比：' + (100 * third / first).toFixed(2) + '%（' + third + ' 笔 ÷ ' +
    first + ' 笔），未退挂号 ' + second + ' 人次' : '区间登记为零，不计算退号占比。'
}
