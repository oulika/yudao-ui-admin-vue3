import type { DecisionImportBatch, DecisionSqlTemplate, DecisionSyncExecution } from '@/api/decision'

function scheduleTime(value: unknown): number {
  if (Array.isArray(value)) {
    const [year, month, day, hour = 0, minute = 0, second = 0] = value
    return new Date(year, month - 1, day, hour, minute, second).getTime()
  }
  if (typeof value === 'number' || (typeof value === 'string' && /^\d{13}$/.test(value))) {
    return Number(value)
  }
  return typeof value === 'string' ? Date.parse(value.replace(' ', 'T')) : NaN
}

export function batchProblem(batch: DecisionImportBatch) {
  if (batch.status === 'FAILED') return '导入失败'
  if (batch.status === 'PENDING' || batch.status === 'RUNNING') return ''
  // Excel 计算错误数并不是拒收的源数据行数。
  if (batch.status === 'PARTIAL_SUCCESS') return '部分成功，需核查'
  if (batch.totalCount !== batch.successCount + batch.failureCount) return '总行数与处理行数不符'
  if (batch.failureCount > 0) return '有失败记录'
  return ''
}

export function syncProblems(
  template: DecisionSqlTemplate, run: DecisionSyncExecution | undefined,
  batch: DecisionImportBatch | undefined, now: number
) {
  const issues: string[] = []
  if (template.status === 1 && template.scheduleEnabled === 1) {
    const next = scheduleTime(template.nextRunTime)
    if (!Number.isFinite(next)) issues.push('缺少下次调度时间')
    else if (next < now - 5 * 60000) issues.push('调度逾期超过5分钟')
  }
  if (!run) return issues
  if (run.status === 'FAILED') issues.push('执行失败')
  if (run.status === 'PARTIAL_SUCCESS') issues.push('部分成功')
  if (run.status === 'PENDING' && run.retryCount) issues.push('等待重试')
  if (run.status === 'SUCCESS' || run.status === 'PARTIAL_SUCCESS') {
    if (run.readCount == null || run.successCount == null || run.failureCount == null) {
      issues.push('执行计数缺失')
    } else if (run.readCount !== run.successCount + run.failureCount) {
      issues.push('读取与处理行数不符')
    }
    if (!batch) issues.push('未找到关联批次')
    else if (batch.totalCount !== run.readCount || batch.successCount !== run.successCount ||
      batch.failureCount !== run.failureCount || batch.status !== run.status) {
      issues.push('执行与批次记录不符')
    }
  }
  return issues
}
