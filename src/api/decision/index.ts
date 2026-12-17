import request from '@/config/axios'

export interface DecisionHealth {
  status: string
}

export const DecisionApi = {
  getHealth: async (): Promise<DecisionHealth> => {
    return await request.get({ url: '/decision/health' })
  }
}

export interface DecisionDataSource {
  id?: number
  sourceCode: string
  sourceName: string
  sourceType: string
  jdbcUrl: string
  username?: string
  passwordConfigKey: string
  status?: number
  remark?: string
}

export interface DecisionDataSourceTestResult { sourceId: number; sourceCode: string; databaseProduct: string; databaseVersion: string; message: string }
export const DecisionDataSourceApi = {
  getList: async (sourceType?: string): Promise<DecisionDataSource[]> => await request.get({ url: '/decision/data-source/list', params: { sourceType } }),
  create: async (data: DecisionDataSource): Promise<number> => await request.post({ url: '/decision/data-source/create', data }),
  update: async (data: DecisionDataSource): Promise<void> => { await request.put({ url: '/decision/data-source/update', data }) },
  testConnection: async (id: number): Promise<DecisionDataSourceTestResult> => await request.post({ url: '/decision/data-source/test-connection', params: { id } })
}
export interface DecisionDataMapping {
  id?: number
  mappingCode: string
  mappingName: string
  sourceId?: number
  targetTable: string
  mappingJson: string
  requiredColumns?: string
  status?: number
}

export interface DecisionImportBatch {
  id?: number
  batchNo: string
  sourceType: string
  sourceId?: number
  mappingId: number
  fileUrl?: string
  fileName: string
  status: string
  totalCount: number
  successCount: number
  failureCount: number
  createTime?: string
}

export interface DecisionDataQualityIssue {
  id: number
  rowNo?: number
  fieldName?: string
  issueType: string
  issueMessage: string
  rawData?: string
  status: string
  resolvedBy?: number
  resolvedTime?: string
  resolutionRemark?: string
  correctedBatchId?: number
}

export const DecisionMappingApi = {
  getList: async (): Promise<DecisionDataMapping[]> => await request.get({ url: '/decision/data-mapping/list' }),
  create: async (data: DecisionDataMapping): Promise<number> => await request.post({ url: '/decision/data-mapping/create', data }),
  update: async (data: DecisionDataMapping): Promise<void> => { await request.put({ url: '/decision/data-mapping/update', data }) }
}

export interface DecisionExcelImportPreview {
  fileName: string
  importType: string
  periodMonth?: string
  sheets: number
  sampleRows: string[][]
}

export const DecisionImportApi = {
  getBatchList: async (status?: string): Promise<DecisionImportBatch[]> => await request.get({ url: '/decision/import/batch/list', params: { status } }),
  getIssues: async (batchId: number): Promise<DecisionDataQualityIssue[]> => await request.get({ url: '/decision/import/quality-issue/list', params: { batchId } }),
  exportIssues: async (batchId: number) => await request.download({ url: '/decision/import/quality-issue/export', params: { batchId } }),
  previewExcel: async (data: FormData): Promise<DecisionExcelImportPreview> => await request.upload({ url: '/decision/import/excel/preview', data }),
  confirmExcel: async (data: FormData): Promise<number> => await request.upload({ url: '/decision/import/excel/confirm', data }),
  recalculate: async (batchId: number): Promise<void> => { await request.put({ url: '/decision/import/batch/recalculate', params: { batchId } }) },
  resolveIssue: async (id: number, correctedBatchId?: number, remark?: string): Promise<void> => { await request.put({ url: '/decision/import/quality-issue/resolve', params: { id, correctedBatchId, remark } }) },
  ignoreIssue: async (id: number, remark?: string): Promise<void> => { await request.put({ url: '/decision/import/quality-issue/ignore', params: { id, remark } }) }
}
export interface DecisionDashboardMetric {
  metricId: number
  dimensionType?: string
  dimensionCode?: string
  value?: number
  dataStatus: 'NORMAL' | 'STALE' | 'MISSING'
  dataTime?: string
}

export interface DecisionDashboardWidget { id?: number; widgetType: 'CARD'|'TREND'|'RANKING'; metricId: number; title: string; dimensionType?: string; chartType?: 'LINE'|'BAR'; axisDirection?: 'HORIZONTAL'|'VERTICAL'; defaultDays?: number; displayLimit?: number; unit?: string; decimalPlaces?: number; showStatus?: boolean; showUpdateTime?: boolean; sort?: number; status?: number }
export interface DecisionDimensionCodeMapping { id?: number; dimensionType: string; sourceCode: string; displayName: string; sort?: number; status?: number }
export const DecisionDashboardConfigApi = {
  getWidgets: async (widgetType?: string, status?: number): Promise<DecisionDashboardWidget[]> => await request.get({ url: '/decision/dashboard-config/widget/list', params: { widgetType, status } }),
  createWidget: async (data: DecisionDashboardWidget): Promise<number> => await request.post({ url: '/decision/dashboard-config/widget/create', data }),
  updateWidget: async (data: DecisionDashboardWidget): Promise<void> => { await request.put({ url: '/decision/dashboard-config/widget/update', data }) },
  deleteWidget: async (id: number): Promise<void> => { await request.delete({ url: '/decision/dashboard-config/widget/delete', params: { id } }) },
  getMappings: async (dimensionType?: string, status?: number): Promise<DecisionDimensionCodeMapping[]> => await request.get({ url: '/decision/dashboard-config/mapping/list', params: { dimensionType, status } }),
  createMapping: async (data: DecisionDimensionCodeMapping): Promise<number> => await request.post({ url: '/decision/dashboard-config/mapping/create', data }),
  updateMapping: async (data: DecisionDimensionCodeMapping): Promise<void> => { await request.put({ url: '/decision/dashboard-config/mapping/update', data }) },
  deleteMapping: async (id: number): Promise<void> => { await request.delete({ url: '/decision/dashboard-config/mapping/delete', params: { id } }) }
}
export interface DecisionIndicatorSnapshot { calculationBatchId: number; metricVersionId: number; id: number; metricId: number; dimensionType?: string; dimensionCode?: string; indicatorValue: number; periodStartDate: string; periodEndDate: string; dataStatus: string }
export interface DecisionCalculationBatch { id: number; batchNo: string; metricId: number; metricVersionId: number; periodType: string; periodStartDate: string; periodEndDate: string; status: string; sourceCount: number; snapshotCount: number; startedTime?: string; finishedTime?: string; errorMessage?: string }
export interface DecisionCalculationRequest { metricId: number; periodType: string; periodStartDate: string; periodEndDate: string }
export const DecisionDashboardApi = {
  getLatestMetrics: async (metricIds?: number[]): Promise<DecisionDashboardMetric[]> => await request.get({ url: '/decision/dashboard/latest-metrics', params: { metricIds: metricIds?.join(',') } }),
  calculate: async (data: DecisionCalculationRequest): Promise<number> => await request.post({ url: '/decision/indicator/calculate', data }),
  getCalculationBatches: async (metricId?: number): Promise<DecisionCalculationBatch[]> => await request.get({ url: '/decision/indicator/batch/list', params: { metricId } }),
  getTrend: async (metricId: number, params?: { dimensionType?: string; dimensionCode?: string; startDate?: string; endDate?: string }): Promise<DecisionIndicatorSnapshot[]> => await request.get({ url: '/decision/indicator/trend', params: { metricId, ...params } }),
  getRanking: async (metricId: number, periodEndDate: string, dimensionType?: string, limit?: number): Promise<DecisionIndicatorSnapshot[]> => await request.get({ url: '/decision/indicator/ranking', params: { metricId, periodEndDate, dimensionType, limit } }),
  exportSnapshots: async (params: { metricId: number; hospitalOnly?: boolean; dimensionType?: string; dimensionCode?: string; startDate?: string; endDate?: string }) => await request.download({ url: '/decision/dashboard/export-excel', params })
}
export interface DecisionAlert { dueDate?: string; id: number; targetId?: number; ruleId?: number; metricId: number; dimensionType?: string; dimensionCode?: string; severity: string; status: string; actualValue: number; thresholdValue: number; title: string; content?: string; ownerUserId?: number; ownerName?: string; createTime?: string; confirmedTime?: string; handlingResult?: string; handledTime?: string; verifierName?: string; verificationResult?: string; verifiedTime?: string; closedTime?: string; remark?: string }
export interface DecisionAlertAction { id: number; alertId: number; actionType: string; fromStatus?: string; toStatus: string; operatorName?: string; ownerUserId?: number; ownerName?: string; actionRemark?: string; createTime?: string }
export interface DecisionAlertRule { id?: number; ruleCode: string; ruleName: string; metricId: number; operatorType: string; thresholdValue: number; severity: string; dimensionType?: string; status: number }
export interface DecisionAlertActionRequest { dueDate?: string; id: number; action: 'CONFIRM'|'ASSIGN'|'RESOLVE'|'VERIFY'; ownerUserId?: number; ownerName?: string; remark?: string; verificationResult?: 'PASS'|'REJECT' }
export const DecisionAlertApi = {
  getList: async (status?: string): Promise<DecisionAlert[]> => await request.get({ url: '/decision/alert/list', params: { status } }),
  get: async (id: number): Promise<DecisionAlert> => await request.get({ url: '/decision/alert/get', params: { id } }),
  getActions: async (id: number): Promise<DecisionAlertAction[]> => await request.get({ url: '/decision/alert/action/list', params: { id } }),
  action: async (data: DecisionAlertActionRequest): Promise<void> => { await request.put({ url: '/decision/alert/action', data }) },
  confirm: async (id: number, remark?: string): Promise<void> => { await request.put({ url: '/decision/alert/confirm', data: { id, remark } }) },
  close: async (id: number, remark?: string): Promise<void> => { await request.put({ url: '/decision/alert/close', data: { id, remark } }) },
  getRuleList: async (metricId?: number, status?: number): Promise<DecisionAlertRule[]> => await request.get({ url: '/decision/alert/rule/list', params: { metricId, status } }),
  createRule: async (data: DecisionAlertRule): Promise<number> => await request.post({ url: '/decision/alert/rule/create', data }),
  updateRule: async (data: DecisionAlertRule): Promise<void> => { await request.put({ url: '/decision/alert/rule/update', data }) }
}
export interface DecisionOrg { id?: number; orgCode: string; orgName: string; status: number; sort?: number }
export interface DecisionDept { id?: number; orgId?: number; deptCode: string; deptName: string; parentId?: number; status: number; sort?: number }
export interface DecisionStaff { id?: number; staffCode: string; staffName: string; deptId?: number; jobTitle?: string; employmentStatus: number; effectiveDate?: string; endDate?: string }

export const DecisionDimensionApi = {
  getOrgList: async (status?: number): Promise<DecisionOrg[]> => await request.get({ url: '/decision/dimension/org/list', params: { status } }),
  createOrg: async (data: DecisionOrg): Promise<number> => await request.post({ url: '/decision/dimension/org/create', data }),
  updateOrg: async (data: DecisionOrg): Promise<void> => { await request.put({ url: '/decision/dimension/org/update', data }) },
  getDeptList: async (orgId?: number, status?: number): Promise<DecisionDept[]> => await request.get({ url: '/decision/dimension/dept/list', params: { orgId, status } }),
  createDept: async (data: DecisionDept): Promise<number> => await request.post({ url: '/decision/dimension/dept/create', data }),
  updateDept: async (data: DecisionDept): Promise<void> => { await request.put({ url: '/decision/dimension/dept/update', data }) },
  getStaffList: async (deptId?: number, employmentStatus?: number): Promise<DecisionStaff[]> => await request.get({ url: '/decision/dimension/staff/list', params: { deptId, employmentStatus } }),
  createStaff: async (data: DecisionStaff): Promise<number> => await request.post({ url: '/decision/dimension/staff/create', data }),
  updateStaff: async (data: DecisionStaff): Promise<void> => { await request.put({ url: '/decision/dimension/staff/update', data }) }
}
export interface DecisionSqlTemplate { id?: number; templateCode: string; templateName: string; sourceId?: number; sourceType: string; sqlContent: string; parameterSchema?: string; mappingId?: number; scheduleEnabled?: number; scheduleCron?: string; nextRunTime?: string; maxRetryCount?: number; incrementalField?: string; incrementalValue?: string; status: number; versionNo?: string }
export interface DecisionSyncExecution { id: number; templateId: number; triggerType: string; status: string; parameterJson?: string; importBatchId?: number; retryCount?: number; readCount?: number; successCount?: number; failureCount?: number; startedTime?: string; finishedTime?: string; errorMessage?: string }
export interface RegistrationCheck {
  date: string
  deptCode: string
  deptName: string
  hisCount: number | null
  platformCount: number
  difference: number
  factRows: number
  invalid: boolean
  status: string
}

export const DecisionSyncApi = {
  backfill: (templateId: number, firstMonth: string, lastMonth: string): Promise<number> =>
    request.post({ url: '/decision/sync/backfill', params: { templateId, firstMonth, lastMonth } }),
  compareRegistration: (startDate: string, endDate: string): Promise<RegistrationCheck[]> =>
    request.get({ url: '/decision/sync/registration-reconciliation', params: { startDate, endDate }, timeout: 45000 }),
  latest: (): Promise<DecisionSyncExecution[]> => request.get({ url: '/decision/sync/execution/latest' }),
  getTemplates: async (): Promise<DecisionSqlTemplate[]> => await request.get({ url: '/decision/sql-template/list' }),
  createTemplate: async (data: DecisionSqlTemplate): Promise<number> => await request.post({ url: '/decision/sql-template/create', data }),
  updateTemplate: async (data: DecisionSqlTemplate): Promise<void> => { await request.put({ url: '/decision/sql-template/update', data }) },
  trigger: async (templateId: number, parameterJson = '{}'): Promise<number> => await request.post({ url: '/decision/sync/trigger', data: { templateId, parameterJson } }),
  retry: async (id: number): Promise<number> => await request.post({ url: '/decision/sync/retry', params: { id } }),
  getExecutions: async (templateId?: number): Promise<DecisionSyncExecution[]> => await request.get({ url: '/decision/sync/execution/list', params: { templateId } })
}
export interface DecisionMetric { id?: number; metricCode: string; metricName: string; domain: string; unit?: string; aggregationPeriod: string; sourceType?: string; ownerDeptId?: number; status: number }
export interface DecisionMetricCalculationRule { type: 'SUM' | 'AVG' | 'COUNT' | 'RATIO' | 'YOY' | 'MOM'; baseType?: 'SUM' | 'AVG' | 'COUNT'; numeratorMetricId?: number; denominatorMetricId?: number; multiplier?: number; scale?: number }
export interface DecisionMetricVersion { id?: number; metricId: number; versionNo: string; effectiveStartDate: string; effectiveEndDate?: string; calculationRule: string; definition?: string; status?: number }
export const DecisionMetricApi = {
  getList: async (domain?: string): Promise<DecisionMetric[]> => await request.get({ url: '/decision/metric/list', params: { domain } }),
  create: async (data: DecisionMetric): Promise<number> => await request.post({ url: '/decision/metric/create', data }),
  update: async (data: DecisionMetric): Promise<void> => { await request.put({ url: '/decision/metric/update', data }) },
  getVersions: async (metricId: number): Promise<DecisionMetricVersion[]> => await request.get({ url: '/decision/metric/version/list', params: { metricId } }),
  createVersion: async (data: DecisionMetricVersion): Promise<number> => await request.post({ url: '/decision/metric/version/create', data }),
  updateVersion: async (data: DecisionMetricVersion): Promise<void> => { await request.put({ url: '/decision/metric/version/update', data }) },
  publishVersion: async (id: number): Promise<void> => { await request.put({ url: '/decision/metric/version/publish', params: { id } }) },
  getDataPreview: async (metricId: number, limit = 24): Promise<DecisionMetricDataPreview> => await request.get({ url: '/decision/metric/data-preview', params: { metricId, limit } })
}
export interface DecisionFinanceMonthly {
  id?: number
  periodMonth: string
  deptId?: number
  subjectCode: string
  subjectName: string
  financeType: 'INCOME' | 'EXPENSE' | 'RECEIVABLE'
  amount: number
  sourceBatchNo?: string
  remark?: string
  createTime?: string
}

export const DecisionFinanceApi = {
  getMonthlyList: async (params?: { periodMonth?: string; deptId?: number; financeType?: string }): Promise<DecisionFinanceMonthly[]> => await request.get({ url: '/decision/finance/monthly/list', params }),
  createMonthly: async (data: DecisionFinanceMonthly): Promise<number> => await request.post({ url: '/decision/finance/monthly/create', data }),
  updateMonthly: async (data: DecisionFinanceMonthly): Promise<void> => { await request.put({ url: '/decision/finance/monthly/update', data }) },
  getBalanceSheet: async (periodMonth?: string): Promise<DecisionBalanceSheet> => await request.get({ url: '/decision/finance/monthly/balance-sheet', params: { periodMonth } })
}

export interface DecisionBalanceSheetLine {
  statementSide: 'LEFT' | 'RIGHT'
  lineNo: number
  itemName: string
  currentAmount?: number
  openingAmount?: number
}

export interface DecisionBalanceSheet {
  periodMonth?: string
  periods: string[]
  batchId?: number
  summary: { assetTotal: number; liabilityTotal: number; netAssetTotal: number; balanceTotal: number }
  lines: DecisionBalanceSheetLine[]
}

export interface DecisionCostAllocationRule { id?: number; ruleCode: string; ruleName: string; subjectCode: string; targetDeptId: number; allocationRatio: number; status: number; remark?: string }
export interface DecisionCostAllocationBatch { id: number; periodMonth: string; status: string; sourceAmount: number; allocatedAmount: number; errorMessage?: string; createTime?: string }
export interface DecisionCostAllocationDetail { id: number; batchId: number; sourceFinanceId: number; subjectCode: string; targetDeptId: number; allocationRatio: number; allocatedAmount: number }
export const DecisionCostApi = {
  getRules: async (params?: { subjectCode?: string; status?: number }): Promise<DecisionCostAllocationRule[]> => await request.get({ url: '/decision/cost/allocation/rule/list', params }),
  createRule: async (data: DecisionCostAllocationRule): Promise<number> => await request.post({ url: '/decision/cost/allocation/rule/create', data }),
  updateRule: async (data: DecisionCostAllocationRule): Promise<void> => { await request.put({ url: '/decision/cost/allocation/rule/update', data }) },
  execute: async (periodMonth: string): Promise<number> => await request.post({ url: '/decision/cost/allocation/execute', data: { periodMonth } }),
  getBatches: async (): Promise<DecisionCostAllocationBatch[]> => await request.get({ url: '/decision/cost/allocation/batch/list' }),
  getDetails: async (batchId: number): Promise<DecisionCostAllocationDetail[]> => await request.get({ url: '/decision/cost/allocation/detail/list', params: { batchId } })
}
export interface DecisionBudgetVersion { id?: number; versionCode: string; versionName: string; budgetYear: number; status?: string; remark?: string }
export interface DecisionBudgetItem { id?: number; versionId: number; periodMonth: string; deptId?: number; subjectCode: string; subjectName: string; budgetAmount: number }
export const DecisionBudgetApi = { getVersions: async (): Promise<DecisionBudgetVersion[]> => await request.get({url:'/decision/budget/version/list'}), createVersion: async(data:DecisionBudgetVersion):Promise<number>=>await request.post({url:'/decision/budget/version/create',data}), updateVersion: async(data:DecisionBudgetVersion):Promise<void>=>{await request.put({url:'/decision/budget/version/update',data})}, publishVersion: async(id:number):Promise<void>=>{await request.put({url:'/decision/budget/version/publish',params:{id}})}, getItems:async(versionId:number):Promise<DecisionBudgetItem[]>=>await request.get({url:'/decision/budget/item/list',params:{versionId}}), createItem:async(data:DecisionBudgetItem):Promise<number>=>await request.post({url:'/decision/budget/item/create',data}), updateItem:async(data:DecisionBudgetItem):Promise<void>=>{await request.put({url:'/decision/budget/item/update',data})} }
export interface DecisionBudgetExecution { budgetItemId: number; periodMonth: string; deptId?: number; subjectCode: string; subjectName: string; budgetAmount: number; actualAmount: number; varianceAmount: number }
export const DecisionBudgetExecutionApi = { getList: async (versionId: number): Promise<DecisionBudgetExecution[]> => await request.get({ url: '/decision/budget/execution/list', params: { versionId } }) }
export interface DecisionPerformanceScheme{id?:number;schemeCode:string;schemeName:string;effectiveYear:number;status?:string;remark?:string}
export const DecisionPerformanceApi={getSchemes:async():Promise<DecisionPerformanceScheme[]>=>await request.get({url:'/decision/performance/scheme/list'}),createScheme:async(data:DecisionPerformanceScheme):Promise<number>=>await request.post({url:'/decision/performance/scheme/create',data}),publish:async(id:number):Promise<void>=>{await request.put({url:'/decision/performance/scheme/publish',params:{id}})}}
export interface DecisionPerformanceResult { id?: number; schemeId: number; periodMonth: string; staffId: number; deptId?: number; score: number; bonusAmount: number; remark?: string }
export const DecisionPerformanceResultApi = { getList: async (schemeId: number): Promise<DecisionPerformanceResult[]> => await request.get({ url: '/decision/performance/result/list', params: { schemeId } }), create: async (data: DecisionPerformanceResult): Promise<number> => await request.post({ url: '/decision/performance/result/create', data }) }
export interface DecisionHrStructure { deptId?: number; jobTitle: string; staffCount: number; activeCount: number }
export const DecisionHrApi = { getStructure: async (): Promise<DecisionHrStructure[]> => await request.get({ url: '/decision/hr/structure' }) }
export interface DecisionQualityIndicator { id?: number; indicatorCode: string; indicatorName: string; unit?: string; direction: string; thresholdValue?: number; status: number; remark?: string }
export const DecisionQualityApi = { getIndicators: async (): Promise<DecisionQualityIndicator[]> => await request.get({ url: '/decision/quality/indicator/list' }), createIndicator: async (data: DecisionQualityIndicator): Promise<number> => await request.post({ url: '/decision/quality/indicator/create', data }) }

export interface DecisionQualityRecord { id?: number; indicatorId: number; periodMonth: string; deptId?: number; indicatorValue: number; remark?: string }
export const DecisionQualityRecordApi = { getList: async (indicatorId: number): Promise<DecisionQualityRecord[]> => await request.get({ url: '/decision/quality/record/list', params: { indicatorId } }), create: async (data: DecisionQualityRecord): Promise<number> => await request.post({ url: '/decision/quality/record/create', data }) }

export interface DecisionQualityEvent { id?: number; eventNo: string; eventType: string; eventTitle: string; deptId?: number; occurTime: string; severity: string; status?: string; handlerId?: number; handledTime?: string; handlingOpinion?: string; rectificationFiles?: string; reviewerId?: number; reviewResult?: string; reviewedTime?: string; closeTime?: string; remark?: string }
export const DecisionQualityEventApi = {
  getList: async (status?: string): Promise<DecisionQualityEvent[]> => await request.get({ url: '/decision/quality/event/list', params: { status } }),
  create: async (data: DecisionQualityEvent): Promise<number> => await request.post({ url: '/decision/quality/event/create', data }),
  handle: async (id: number, opinion: string, rectificationFiles?: string): Promise<void> => { await request.put({ url: '/decision/quality/event/handle', params: { id, opinion, rectificationFiles } }) },
  review: async (id: number, result: 'APPROVED' | 'REJECTED'): Promise<void> => { await request.put({ url: '/decision/quality/event/review', params: { id, result } }) },
  close: async (id: number): Promise<void> => { await request.put({ url: '/decision/quality/event/close', params: { id } }) }
}

export interface DecisionKnowledgeArticle { id?: number; articleCode: string; title: string; category: string; content: string; tags?: string; sourceReference?: string; status: number; updateTime?: string }
export const DecisionKnowledgeApi = {
  getArticleList: async (params?: { category?: string; keyword?: string }): Promise<DecisionKnowledgeArticle[]> => await request.get({ url: '/decision/knowledge/article/list', params }),
  createArticle: async (data: DecisionKnowledgeArticle): Promise<number> => await request.post({ url: '/decision/knowledge/article/create', data }),
  updateArticle: async (data: DecisionKnowledgeArticle): Promise<void> => { await request.put({ url: '/decision/knowledge/article/update', data }) }
}
export interface DecisionQualityReview { id?: number; reviewType: string; reviewDate: string; deptId?: number; subjectName: string; score?: number; result: string; issueDescription?: string; rectificationStatus: string; remark?: string }
export const DecisionQualityReviewApi = { getList: async (reviewType?: string, rectificationStatus?: string): Promise<DecisionQualityReview[]> => await request.get({ url: '/decision/quality/review/list', params: { reviewType, rectificationStatus } }), create: async (data: DecisionQualityReview): Promise<number> => await request.post({ url: '/decision/quality/review/create', data }), update: async (data: DecisionQualityReview): Promise<void> => { await request.put({ url: '/decision/quality/review/update', data }) } }
export interface DecisionMessage { id: number; messageType: string; title: string; content?: string; severity?: string; businessType: string; businessId: number; status: 'UNREAD' | 'READ'; createTime?: string; readTime?: string }
export const DecisionMessageApi = {
  getList: async (status?: string): Promise<DecisionMessage[]> => await request.get({ url: '/decision/message/list', params: { status } }),
  getUnreadCount: async (): Promise<number> => await request.get({ url: '/decision/message/unread-count' }),
  refresh: async (): Promise<number> => await request.put({ url: '/decision/message/refresh' }),
  markRead: async (id: number): Promise<void> => { await request.put({ url: '/decision/message/read', params: { id } }) }
}
export interface DecisionOperationReport { oaStatus?: string; oaTime?: string; oaNote?: string; remark?: string; id: number; reportType: string; reportPeriod: string; periodStartDate: string; periodEndDate: string; metricCount: number; snapshotCount: number; openAlertCount: number; status: string; generatedTime?: string }
export interface DailyBriefRow {
  name: string
  unit?: string
  value?: number
  prior?: number
  change: string
  lastWeek?: number
  weekChange: string
  analysis: string
}
export const DecisionOperationReportApi = {
  pushDaily: (id: number) => request.post<string>({ url: '/decision/operation/report/daily/push', params: { id }, timeout: 40000 }),
  verifyDaily: (id: number, received: boolean) => request.post<boolean>({ url: '/decision/operation/report/daily/verify', params: { id, received } }),
  generateDaily: (date: string) => request.post<number>({ url: '/decision/operation/report/daily', params: { date } }),
  brief: (id: number) => request.get<DailyBriefRow[]>({ url: '/decision/operation/report/daily', params: { id } }),
  exportBrief: (id: number) => request.download({ url: '/decision/operation/report/daily/export', params: { id } }),
  getList: async (reportType?: string): Promise<DecisionOperationReport[]> => await request.get({ url: '/decision/operation/report/list', params: { reportType } }),
  generate: async (reportType: string, referenceDate?: string): Promise<number> => await request.post({ url: '/decision/operation/report/generate', params: { reportType, referenceDate } }),
  exportExcel: async (reportType?: string) => await request.download({ url: '/decision/operation/report/export-excel', params: { reportType } })
}
export interface DecisionExcelMetricMapping { id?: number; mappingName: string; importType: string; itemName?: string; valueField: string; metricId: number; dimensionType?: string; useSourceDimension?: number; status?: number }
export const DecisionExcelMetricMappingApi = {
  getList: async (importType?: string): Promise<DecisionExcelMetricMapping[]> => await request.get({ url: '/decision/excel-metric-mapping/list', params: { importType } }),
  create: async (data: DecisionExcelMetricMapping): Promise<number> => await request.post({ url: '/decision/excel-metric-mapping/create', data }),
  update: async (data: DecisionExcelMetricMapping): Promise<number> => await request.put({ url: '/decision/excel-metric-mapping/update', data }),
  delete: async (id: number): Promise<void> => { await request.delete({ url: '/decision/excel-metric-mapping/delete', params: { id } }) }
}
export interface DecisionMetricDataPreview { facts: Record<string, any>[]; snapshots: Record<string, any>[] }
export interface DecisionMetricDetailQuery {
  id?: number
  metricId: number
  sourceId: number
  configName: string
  sqlContent: string
  columnsJson?: string
  defaultPageSize?: number
  maxRangeDays?: number
  exportRowLimit?: number
  queryTimeoutSeconds?: number
  status?: number
}
export interface DecisionDepartmentDetailPage {
  columns: string[]
  rows: Record<string, any>[]
  pageNo: number
  pageSize: number
  hasNext: boolean
  elapsedMillis: number
}
export const DecisionDepartmentAnalysisApi = {
  profile: (deptCode: string, startDate: string, endDate: string): Promise<DecisionIndicatorSnapshot[]> =>
    request.get({ url: '/decision/department-analysis/profile', params: { deptCode, startDate, endDate } }),
  getDetailConfig: async (metricId: number): Promise<DecisionMetricDetailQuery | null> =>
    await request.get({ url: '/decision/department-analysis/detail-config/get', params: { metricId } }),
  saveDetailConfig: async (data: DecisionMetricDetailQuery): Promise<number> =>
    await request.post({ url: '/decision/department-analysis/detail-config/save', data }),
  testDetailConfig: async (data: DecisionMetricDetailQuery, params: { metricId: number; deptCode: string; startDate: string; endDate: string }): Promise<DecisionDepartmentDetailPage> =>
    await request.post({ url: '/decision/department-analysis/detail-config/test', data, params }),
  getDetailPage: async (params: { metricId: number; deptCode: string; startDate: string; endDate: string; pageNo: number; pageSize: number }): Promise<DecisionDepartmentDetailPage> =>
    await request.get({ url: '/decision/department-analysis/detail/page', params }),
  exportDetails: async (params: { metricId: number; deptCode: string; startDate: string; endDate: string }) =>
    await request.download({ url: '/decision/department-analysis/detail/export', params })
}
