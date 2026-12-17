import request from '@/config/axios'

export interface MetricTarget {
  id?: number
  metricId?: number
  targetPeriod: string
  targetValue?: number
  direction: 'MIN' | 'MAX'
  valueMode: 'LATEST' | 'SUM'
  enabled: number
}

export interface TargetProgress {
  target: MetricTarget
  metricName?: string
  unit?: string
  asOf?: string
  actual?: number
  percent?: number
  expected?: number
  deviation?: number
  status: string
  warning: boolean
}

export const targetApi = {
  reconcile: (period: string) => request.post<number>({ url: '/decision/metric-target/reconcile', params: { period } }),
  list: (period: string) => request.get<TargetProgress[]>({ url: '/decision/metric-target/list', params: { period } }),
  save: (data: MetricTarget) => request.post<number>({ url: '/decision/metric-target/save', data })
}
