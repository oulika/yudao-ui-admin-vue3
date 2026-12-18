<template>
  <ContentWrap>
    <div class="dashboard-header">
      <div><h2>医院运营辅助决策系统</h2><p>运营变化与数据核对</p></div>
      <div class="header-actions">
        <el-date-picker v-model="dateRange" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
          start-placeholder="开始日期" end-placeholder="结束日期" :shortcuts="dateShortcuts" :clearable="false"
          unlink-panels class="date-range" @change="handleRangeChange" />
        <span class="refresh-time">页面刷新：{{ refreshedAt }}</span>
        <el-tag :type="healthStatus === 'UP' ? 'success' : 'danger'">平台状态：{{ healthStatus }}</el-tag>
        <DataHealth :is-stale="isStale" />
        <el-button :loading="loading" @click="loadDashboard">刷新</el-button>
      </div>
    </div>
  </ContentWrap>
  <el-alert v-if="!loading && (staleCount || missingCount || reviewCount)" type="warning" :closable="false" class="mb-16">
    <template #title>待更新 {{ staleCount }} 项，区间无数据 {{ missingCount }} 项，覆盖或同步待核 {{ reviewCount }} 项。</template>
  </el-alert>
  <ContentWrap v-if="focus.length" :title="'运营变化 · 截至 '+cutoff+' 的 7 天与此前 7 天'">
    <el-table :data="focus" size="small">
      <el-table-column prop="name" label="指标" min-width="175" />
      <el-table-column prop="previous" label="前 7 天" align="right" width="95" />
      <el-table-column prop="current" label="近 7 天" align="right" width="95" />
      <el-table-column prop="delta" label="增减量" align="right" width="90" />
      <el-table-column prop="change" label="变化率" align="right" min-width="105" />
      <el-table-column label="核对重点" min-width="260">
        <template #default="{row}">{{ row.issue || row.question }}</template>
      </el-table-column>
    </el-table>
  </ContentWrap>
  <el-row :gutter="16">
    <el-col v-for="card in visibleCards" :key="card.key" :xs="24" :sm="12" :md="8" :lg="6" class="mb-16">
      <el-card shadow="never" class="metric-card">
        <div class="metric-title">{{ card.title }}</div><div class="metric-value">{{ displayValue(card) }}</div>
        <div class="metric-meta">
          <el-tag v-if="card.config.showStatus !== false" size="small" :type="statusType(card.metric.dataStatus)">{{ statusText(card.metric.dataStatus) }}</el-tag>
          <span v-if="card.config.showUpdateTime !== false">{{ card.metric.dataTime ? `数据日期：${card.metric.dataTime}` : '所选区间暂无数据' }}</span>
        </div>
        <div v-if="card.config.showUpdateTime !== false && card.metric.computedAt" class="detail">计算时间：{{ card.metric.computedAt }}</div>
        <template v-if="card.config.showStatus !== false">
          <div v-if="card.metric.coverage" class="detail" :class="{ review: card.metric.coverage.missing }">{{ card.metric.coverage.text }}</div>
          <div v-if="card.metric.warning" class="detail review">{{ card.metric.warning }}</div>
        </template>
      </el-card>
    </el-col>
  </el-row>
  <el-empty v-if="!loading && !visibleCards.length" description="暂无可展示的指标卡片，请先计算指标或维护驾驶舱配置" />
  <el-row :gutter="16">
    <el-col v-for="chart in charts" :key="chart.config.id" :xs="24" :sm="24" :md="12" :lg="12" class="mb-16">
      <el-card shadow="never" class="chart-card">
        <template #header>
          <div class="chart-title"><span>{{ chart.config.title }}</span><span class="chart-axis">{{ axisDescription(chart.config) }}</span></div>
          <div v-if="chart.caption" class="detail" :class="{ review: chart.review }">{{ chart.caption }}</div>
        </template>
        <Echart v-if="chart.records.length" :height="320" :options="chart.options" @series-click="openDepartment(chart, $event)" />
        <el-empty v-else :description="chart.issue || '所选区间暂无可用指标数据'" />
      </el-card>
    </el-col>
  </el-row>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import type { EChartsOption } from 'echarts'
import dayjs from 'dayjs'
import { weekly, questions } from './weekly'
import DataHealth from './DataHealth.vue'
import { dailySeries, latestRanking } from './chartData'
import request from '@/config/axios'
import { dailyCoverage, syncWarning, type TaskHealth } from './coverage'
import { useRouter } from 'vue-router'
import { checkPermi } from '@/utils/permission'
import { formatDate } from '@/utils/formatTime'
import { DecisionApi, DecisionDashboardApi, DecisionDashboardConfigApi, DecisionMetricApi,
  type DecisionDashboardMetric, type DecisionDashboardWidget, type DecisionDimensionCodeMapping,
  type DecisionIndicatorSnapshot, type DecisionMetric } from '@/api/decision'

defineOptions({ name: 'DecisionDashboard' })
type CardMetric = Omit<DecisionDashboardMetric, 'dataStatus'> & {
  dataStatus: DecisionDashboardMetric['dataStatus'] | 'REVIEW'
  computedAt?: string
  coverage?: ReturnType<typeof dailyCoverage>
  warning?: string
}
type CardView = { key: string; title: string; metric: CardMetric; config: DecisionDashboardWidget }
type ChartView = { config: DecisionDashboardWidget; records: DecisionIndicatorSnapshot[]; options: EChartsOption; caption?: string; review?: boolean; issue?: string }
const router = useRouter()
function openDepartment(chart: ChartView, index: number) {
  const row = chart.records[index]
  if (chart.config.widgetType !== 'RANKING' || row?.dimensionType !== 'DEPT' || !row.dimensionCode) return
  if (!checkPermi(['decision:department-analysis:query'])) return
  router.push({ path: '/decision/department-analysis', query: {
    metricId: String(chart.config.metricId), deptCode: row.dimensionCode,
    startDate: dateRange.value[0], endDate: row.periodEndDate
  } })
}
const healthStatus = ref('CHECKING'), loading = ref(false), metrics = ref<CardMetric[]>([])
const catalog = ref<DecisionMetric[]>([]), widgets = ref<DecisionDashboardWidget[]>([])
const mappings = ref<DecisionDimensionCodeMapping[]>([]), charts = ref<ChartView[]>([]), refreshedAt = ref('-')
const dateRange = ref<[string, string]>([dayjs().subtract(29, 'day').format('YYYY-MM-DD'), dayjs().format('YYYY-MM-DD')])
const rangeFromDays = (days: number): [Date, Date] => [dayjs().subtract(days - 1, 'day').startOf('day').toDate(), dayjs().endOf('day').toDate()]
const dateShortcuts = [
  { text: '最近 7 天', value: () => rangeFromDays(7) }, { text: '最近 30 天', value: () => rangeFromDays(30) },
  { text: '最近 90 天', value: () => rangeFromDays(90) },
  { text: '本月', value: () => [dayjs().startOf('month').toDate(), dayjs().endOf('day').toDate()] },
  { text: '今年', value: () => [dayjs().startOf('year').toDate(), dayjs().endOf('day').toDate()] }
]
const metricName = (id: number) => catalog.value.find(item => item.id === id)?.metricName || `指标 ${id}`
const metricUnit = (id: number) => catalog.value.find(item => item.id === id)?.unit || ''
const defaultCard = (metricId: number): DecisionDashboardWidget => ({ widgetType: 'CARD', metricId, title: metricName(metricId), decimalPlaces: 2, showStatus: true, showUpdateTime: true, status: 1 })
const defaultCharts = (metricId: number): DecisionDashboardWidget[] => [
  { id: -1, widgetType: 'TREND', metricId, title: `${metricName(metricId)}趋势`, chartType: 'LINE', defaultDays: 30, status: 1 },
  { id: -2, widgetType: 'RANKING', metricId, title: `${metricName(metricId)}科室排名`, dimensionType: 'DEPT', chartType: 'BAR', axisDirection: 'HORIZONTAL', defaultDays: 30, displayLimit: 10, status: 1 }
]
const cardConfigs = computed(() => widgets.value.filter(item => item.widgetType === 'CARD' && item.status === 1))
const visibleCards = computed<CardView[]>(() => {
  if (loading.value && !metrics.value.length) return []
  const configs = cardConfigs.value.length ? cardConfigs.value : metrics.value.map(item => defaultCard(item.metricId))
  return configs.map((config, index) => ({ key: String(config.id || `default-${index}`), title: config.title || metricName(config.metricId), config,
    metric: metrics.value.find(item => item.metricId === config.metricId) || { metricId: config.metricId, dataStatus: 'MISSING' } }))
})
const reviewCount = computed(() => visibleCards.value.filter(c => c.metric.dataTime && (c.metric.warning || c.metric.coverage?.missing)).length)
const staleCount = computed(() => visibleCards.value.filter(item => item.metric.dataStatus === 'STALE').length)
const missingCount = computed(() => visibleCards.value.filter(item => item.metric.dataStatus === 'MISSING').length)
const labelFor = (type?: string, code?: string) => mappings.value.find(item => item.dimensionType === type && item.sourceCode === code)?.displayName || code || '全院'
const dateText = (value: unknown) => Array.isArray(value) ? value.map((p, i) => i ? String(p).padStart(2, '0') : String(p)).join('-') : String(value || '')
const normalize = (item: DecisionIndicatorSnapshot): DecisionIndicatorSnapshot => ({ ...item, periodStartDate: dateText(item.periodStartDate), periodEndDate: dateText(item.periodEndDate) })
const aggregateByPeriod = async (metricId: number, source: DecisionIndicatorSnapshot[]) => {
  const periods = new Map<string, DecisionIndicatorSnapshot[]>()
  for (const item of source) {
    if (!periods.has(item.periodEndDate)) periods.set(item.periodEndDate, [])
    periods.get(item.periodEndDate)!.push(item)
  }
  const totals: DecisionIndicatorSnapshot[] = []
  let versions: Awaited<ReturnType<typeof DecisionMetricApi.getVersions>> | undefined
  for (const items of periods.values()) {
    const total = items.find(item => !item.dimensionType && !item.dimensionCode)
    if (total) {
      totals.push(total)
      continue
    }
    const first = items[0]
    if (!items.every(i => i.dimensionType === 'DEPT' && i.dimensionCode && i.periodStartDate === first.periodStartDate &&
      i.calculationBatchId === first.calculationBatchId && i.metricVersionId === first.metricVersionId)) continue
    versions ??= await DecisionMetricApi.getVersions(metricId).catch(() => [])
    const version = versions.find(v => v.id === first.metricVersionId)
    if (!version) continue
    let type: string
    try { type = JSON.parse(version.calculationRule).type } catch { continue }
    if (!['SUM', 'COUNT'].includes(type)) continue
    totals.push({ ...first, dimensionType: undefined, dimensionCode: undefined,
      indicatorValue: items.reduce((sum, i) => sum + Number(i.indicatorValue), 0) })
  }
  return totals.sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))
}

function isStale(date: string, period: string, end: string) {
  const cutoff = dayjs(end).isAfter(dayjs()) ? dayjs() : dayjs(end)
  const last = dayjs(date)
  if (period === 'WEEK') return cutoff.diff(last, 'day') >= 7
  const months = period === 'MONTH' ? 1 : period === 'QUARTER' ? 3 : period === 'YEAR' ? 12 : 0
  if (months) return !cutoff.isBefore(last.add(months, 'month').endOf('month'), 'day')
  return cutoff.diff(last, 'day') >= (cutoff.isSame(dayjs(), 'day') ? 2 : 1)
}

const metricFromSnapshots = (metricId: number, source: DecisionIndicatorSnapshot[], tasks?: TaskHealth[] | null): CardMetric => {
  const config = catalog.value.find(item => item.id === metricId)
  const period = config?.aggregationPeriod || 'DAY'
  const coverage = period === 'DAY' ? dailyCoverage(source, dateRange.value[0], dateRange.value[1]) : undefined
  const warning = tasks === undefined ? '' : syncWarning(config?.metricCode || '', tasks)
  const latest = source.at(-1)
  if (!latest || latest.indicatorValue == null || !Number.isFinite(Number(latest.indicatorValue)))
    return { metricId, dataStatus: 'MISSING', coverage, warning }
  const time = (latest as DecisionIndicatorSnapshot & { createTime?: string | number }).createTime
  return { metricId, value: Number(latest.indicatorValue), dataTime: latest.periodEndDate, coverage, warning,
    computedAt: time && dayjs(time).isValid() ? dayjs(time).format('YYYY-MM-DD HH:mm:ss') : undefined,
    dataStatus: isStale(latest.periodEndDate, period, dateRange.value[1]) ? 'STALE' : warning || coverage?.missing ? 'REVIEW' : 'NORMAL' }
}
const chartOptions = (config: DecisionDashboardWidget, records: DecisionIndicatorSnapshot[]): EChartsOption => {
  const ranking = config.widgetType === 'RANKING'
  const daily = !ranking && records.length && catalog.value.find(m => m.id === config.metricId)?.aggregationPeriod === 'DAY'
    ? dailySeries(records, dateRange.value[0], dateRange.value[1]) : undefined
  const category = daily?.dates ?? records.map(item => ranking ? labelFor(item.dimensionType, item.dimensionCode) : item.periodEndDate)
  const data = daily?.values ?? records.map(item => item.indicatorValue)
  const horizontal = ranking && config.axisDirection !== 'VERTICAL', seriesType = config.chartType === 'BAR' ? 'bar' : 'line'
  return { grid: { left: 30, right: 20, top: 20, bottom: 30, containLabel: true }, tooltip: { trigger: 'axis' },
    xAxis: horizontal ? { type: 'value', name: metricUnit(config.metricId) } : { type: 'category', data: category, name: ranking ? '维度' : '统计周期' },
    yAxis: horizontal ? { type: 'category', data: category, name: '维度', inverse: true } : { type: 'value', name: metricUnit(config.metricId) },
    series: [seriesType === 'bar' ? { type: 'bar', data } : { type: 'line', data, connectNulls: false, showAllSymbol: !!daily }] }
}
let sequence = 0
const focus=ref<Array<ReturnType<typeof weekly> & {name:string; question:string}>>([])
const cutoff=computed(()=>dateRange.value[1] < dayjs().format('YYYY-MM-DD') ? dateRange.value[1] : dayjs().subtract(1,'day').format('YYYY-MM-DD'))
const loadDashboard = async () => {
  const run = ++sequence
  loading.value = true
  focus.value=[]
  metrics.value = []
  charts.value = []
  refreshedAt.value = '-'
  try {
    const [startDate, endDate] = dateRange.value
    const [health, metricList, widgetList, mappingList] = await Promise.all([DecisionApi.getHealth(), DecisionMetricApi.getList(), DecisionDashboardConfigApi.getWidgets(undefined, 1), DecisionDashboardConfigApi.getMappings(undefined, 1)])
    if (run !== sequence) return
    healthStatus.value = health.status; catalog.value = metricList.filter(item => item.status === 1); mappings.value = mappingList
    const taskQuery = endDate >= dayjs().format('YYYY-MM-DD') && checkPermi(['decision:data-source:query'])
      ? request.get<TaskHealth[]>({ url: '/decision/dashboard/health/tasks' }).catch(() => null) : undefined
    const chartConfigs = widgetList.filter(item => item.widgetType !== 'CARD')
    widgets.value = chartConfigs.length ? widgetList : [...widgetList, ...(metricList[0]?.id ? defaultCharts(metricList[0].id) : [])]
    const cache = new Map<string, Promise<DecisionIndicatorSnapshot[]>>()
    const loadTrend = (metricId: number, dimensionType?: string) => {
      const key = `${metricId}:${dimensionType || ''}`
      if (!cache.has(key)) cache.set(key, DecisionDashboardApi.getTrend(metricId, { dimensionType: dimensionType || undefined, startDate, endDate }).then(items => items.map(normalize)))
      return cache.get(key)!
    }
    const compare = dayjs(cutoff.value).diff(dayjs(startDate),'day') >= 13
      ? catalog.value.filter(m=>m.id && m.aggregationPeriod==='DAY' && Object.prototype.hasOwnProperty.call(questions,m.metricCode)) : []
    const metricIds = Array.from(new Set([...widgets.value.map(item => item.metricId), ...compare.map(m=>m.id!)]))
    const totals = new Map<number, DecisionIndicatorSnapshot[]>()
    const errors = new Set<number>()
    await Promise.all(metricIds.map(async id => {
      try {
        totals.set(id, await aggregateByPeriod(id, await loadTrend(id)))
      } catch {
        errors.add(id)
        totals.set(id, [])
      }
    }))
    const tasks = await taskQuery
    if (run !== sequence) return
    metrics.value = metricIds.map(id => errors.has(id)
      ? { metricId: id, dataStatus: 'MISSING' as const, warning: '指标读取失败，请刷新重试' }
      : metricFromSnapshots(id, totals.get(id)!, tasks))
    focus.value=compare.map(m=>{
      const id=m.id!
      const warning=metrics.value.find(x=>x.metricId===id)?.warning
      const rows=totals.get(id) || []
      const result=errors.has(id)?{issue:'指标读取失败'}:warning?{issue:warning}:!rows.length?
        {issue:'暂无汇总快照，请核对导入治理中的模板、执行记录和指标版本'}:weekly(rows,cutoff.value)
      return {name:m.metricName+'（'+(m.unit || '次')+'）',question:questions[m.metricCode],...result}
    })
    const loadedCharts = await Promise.all(widgets.value.filter(item => item.widgetType !== 'CARD').map(async config => {
      try {
        if (errors.has(config.metricId)) throw new Error('读取失败')
        const records = totals.get(config.metricId) || []
        const metric = metrics.value.find(m => m.metricId === config.metricId)
        if (config.widgetType === 'TREND') {
          const caption = metric?.coverage?.text || (metric?.dataTime ? '数据截至 ' + metric.dataTime : '')
          return { config, records, caption, review: metric?.dataStatus !== 'NORMAL', options: chartOptions(config, records) }
        }
        const rank = latestRanking(await loadTrend(config.metricId), config.dimensionType || 'DEPT', config.displayLimit || 10, records)
        const period = catalog.value.find(m => m.id === config.metricId)?.aggregationPeriod || 'DAY'
        const behind = !!rank.date && (isStale(rank.date, period, endDate) || rank.date < (metric?.dataTime || ''))
        const caption = rank.date ? '排名统计日：' + rank.date + (behind ? ' · 待更新' : '') : ''
        return { config, records: rank.records, caption, review: behind || !!rank.issue, issue: rank.issue,
          options: chartOptions(config, rank.records) }
      } catch (error) {
        return { config, records: [], options: chartOptions(config, []),
          issue: error instanceof RangeError ? '日趋势最多显示 3660 天，请缩短日期范围' : '图表读取失败，请刷新重试' }
      }
    }))
    if (run !== sequence) return
    charts.value = loadedCharts
    refreshedAt.value = formatDate(new Date(), 'YYYY-MM-DD HH:mm:ss')
  } catch { if (run === sequence) healthStatus.value = 'UNAVAILABLE' } finally { if (run === sequence) loading.value = false }
}
const handleRangeChange = () => { if (dateRange.value?.length === 2) loadDashboard() }
const displayValue = (card: CardView) => card.metric.dataStatus === 'MISSING' ? '-' : Number(card.metric.value || 0).toLocaleString('zh-CN', { minimumFractionDigits: card.config.decimalPlaces || 0, maximumFractionDigits: card.config.decimalPlaces || 0 }) + (card.config.unit || metricUnit(card.config.metricId) || '')
const statusType = (status: string) => status === 'NORMAL' ? 'success' : status === 'MISSING' ? 'danger' : 'warning'
const statusText = (status: string) => status === 'NORMAL' ? '正常' : status === 'STALE' ? '待更新' : status === 'REVIEW' ? '待核' : '缺失'
const axisDescription = (config: DecisionDashboardWidget) => config.widgetType === 'TREND' ? '横轴：统计周期　纵轴：指标值' : config.axisDirection === 'VERTICAL' ? '横轴：维度　纵轴：指标值' : '横轴：指标值　纵轴：维度'
onMounted(loadDashboard)
</script>

<style scoped lang="scss">
.detail { margin-top: 6px; font-size: 13px; color: var(--el-text-color-secondary); overflow-wrap: anywhere; }
.review { color: var(--el-color-warning-dark-2); }
.dashboard-header,.header-actions,.metric-meta,.chart-title{display:flex;align-items:center}.dashboard-header,.chart-title{justify-content:space-between;gap:16px}.header-actions{gap:12px;flex-wrap:wrap;justify-content:flex-end}.date-range{width:260px}.refresh-time,.metric-meta,.chart-axis{color:var(--el-text-color-secondary);font-size:13px}.dashboard-header h2,.dashboard-header p{margin:0}.dashboard-header p{margin-top:8px}.metric-card{min-height:136px}.chart-card{height:100%}.metric-title{color:var(--el-text-color-secondary)}.metric-value{margin:16px 0;color:var(--el-text-color-primary);font-size:28px;font-weight:600}.metric-meta{justify-content:space-between;gap:8px}@media(max-width:768px){.dashboard-header{align-items:flex-start;flex-direction:column}.header-actions{width:100%;justify-content:flex-start}.date-range{width:100%}.chart-axis{display:none}}
</style>
