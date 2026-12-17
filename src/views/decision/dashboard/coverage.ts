import dayjs from 'dayjs'
import type { DecisionIndicatorSnapshot } from '@/api/decision'

export interface TaskHealth {
  templateCode: string
  status?: string
  checkNotice?: string
}

export function syncWarning(code: string, tasks: TaskHealth[] | null) {
  const group = code.match(/^HIS_(LOS|IPF|MYJ|ZYJ)_/)
  const template = group ? group[0] + 'SYNC' : /^HIS_(GH|ZY)_/.test(code) ? code + '_SYNC' : ''
  if (!template) return ''
  if (!tasks) return '同步状态读取失败'
  const task = tasks.find(item => item.templateCode === template)
  if (!task) return '未找到启用的内置同步任务'
  if (task.checkNotice) return task.checkNotice
  if (task.status === 'FAILED') return '最近同步失败'
  if (task.status === 'PARTIAL_SUCCESS') return '最近同步部分失败'
  return task.status ? '' : '内置同步任务尚未执行'
}

export function dailyCoverage(source: DecisionIndicatorSnapshot[], start: string, end: string) {
  const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD')
  const cutoff = end < yesterday ? end : yesterday
  if (start > cutoff) return { text: '区间内无已结束自然日', missing: 0 }
  const days = dayjs(cutoff).diff(dayjs(start), 'day') + 1
  const dates = new Set(source.filter(row => row.periodStartDate === row.periodEndDate &&
    row.periodEndDate >= start && row.periodEndDate <= cutoff && row.dataStatus === 'NORMAL' &&
    row.indicatorValue != null && Number.isFinite(Number(row.indicatorValue))).map(row => row.periodEndDate))
  const missing = days - dates.size
  let text = '日快照覆盖 ' + dates.size + '/' + days + ' 天'
  if (missing > 0) {
    let first = dayjs(start)
    while (dates.has(first.format('YYYY-MM-DD'))) first = first.add(1, 'day')
    text += '，首缺 ' + first.format('YYYY-MM-DD')
  }
  return { text, missing }
}
