<template>
  <ContentWrap>
    <div class="dashboard-header">
      <div><h2>医院运营辅助决策系统</h2><p>卡片和图表由“驾驶舱配置”统一维护。</p></div>
      <div class="header-actions">
        <el-date-picker v-model="dateRange" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
          start-placeholder="开始日期" end-placeholder="结束日期" :shortcuts="dateShortcuts" :clearable="false"
          unlink-panels class="date-range" @change="handleRangeChange" />
        <span class="refresh-time">更新时间：{{ refreshedAt }}</span>
        <el-tag :type="healthStatus === 'UP' ? 'success' : 'danger'">平台状态：{{ healthStatus }}</el-tag>
        <DataHealth :is-stale="isStale" />
        <el-button :loading="loading" @click="loadDashboard">刷新</el-button>
      </div>
    </div>
  </ContentWrap>
  <el-alert v-if="staleCount || missingCount" type="warning" :closable="false" class="mb-16">
    <template #title>当前有 {{ staleCount }} 项指标待更新，{{ missingCount }} 项指标在所选区间暂无数据。</template>
  </el-alert>
  <el-row :gutter="16">
    <el-col v-for="card in visibleCards" :key="card.key" :xs="24" :sm="12" :md="8" :lg="6" class="mb-16">
      <el-card shadow="never" class="metric-card">
        <div class="metric-title">{{ card.title }}</div><div class="metric-value">{{ displayValue(card) }}</div>
        <div class="metric-meta">
          <el-tag v-if="card.config.showStatus !== false" size="small" :type="statusType(card.metric.dataStatus)">{{ statusText(card.metric.dataStatus) }}</el-tag>
          <span v-if="card.config.showUpdateTime !== false">{{ card.metric.dataTime ? `数据日期：${card.metric.dataTime}` : '所选区间暂无数据' }}</span>
        </div>
      </el-card>
    </el-col>
  </el-row>
  <el-empty v-if="!loading && !visibleCards.length" description="暂无可展示的指标卡片，请先计算指标或维护驾驶舱配置" />
  <el-row :gutter="16">
    <el-col v-for="chart in charts" :key="chart.config.id" :xs="24" :sm="24" :md="12" :lg="12" class="mb-16">
      <el-card shadow="never" class="chart-card">
        <template #header><div class="chart-title"><span>{{ chart.config.title }}</span><span class="chart-axis">{{ axisDescription(chart.config) }}</span></div></template>
        <Echart v-if="chart.records.length" :height="320" :options="chart.options" @series-click="openDepartment(chart, $event)" />
        <el-empty v-else description="所选区间暂无可用指标数据" />
      </el-card>
    </el-col>
  </el-row>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import type { EChartsOption } from 'echarts'
import dayjs from 'dayjs'
import DataHealth from './DataHealth.vue'
import { useRouter } from 'vue-router'
import { checkPermi } from '@/utils/permission'
import { formatDate } from '@/utils/formatTime'
import { DecisionApi, DecisionDashboardApi, DecisionDashboardConfigApi, DecisionMetricApi,
  type DecisionDashboardMetric, type DecisionDashboardWidget, type DecisionDimensionCodeMapping,
  type DecisionIndicatorSnapshot, type DecisionMetric } from '@/api/decision'

defineOptions({ name: 'DecisionDashboard' })
type CardView = { key: string; title: string; metric: DecisionDashboardMetric; config: DecisionDashboardWidget }
type ChartView = { config: DecisionDashboardWidget; records: DecisionIndicatorSnapshot[]; options: EChartsOption }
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
const healthStatus = ref('CHECKING'), loading = ref(false), metrics = ref<DecisionDashboardMetric[]>([])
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
  const configs = cardConfigs.value.length ? cardConfigs.value : metrics.value.map(item => defaultCard(item.metricId))
  return configs.map((config, index) => ({ key: String(config.id || `default-${index}`), title: config.title || metricName(config.metricId), config,
    metric: metrics.value.find(item => item.metricId === config.metricId) || { metricId: config.metricId, dataStatus: 'MISSING' } }))
})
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
  return cutoff.diff(last, 'day') >= 2
}

const metricFromSnapshots = (metricId: number, source: DecisionIndicatorSnapshot[]): DecisionDashboardMetric => {
  const latest = source.at(-1)
  if (!latest) return { metricId, dataStatus: 'MISSING' }
  const period = catalog.value.find(item => item.id === metricId)?.aggregationPeriod || 'DAY'
  return { metricId, value: Number(latest.indicatorValue), dataTime: latest.periodEndDate,
    dataStatus: isStale(latest.periodEndDate, period, dateRange.value[1]) ? 'STALE' : 'NORMAL' }
}
const chartOptions = (config: DecisionDashboardWidget, records: DecisionIndicatorSnapshot[]): EChartsOption => {
  const ranking = config.widgetType === 'RANKING', category = records.map(item => ranking ? labelFor(item.dimensionType, item.dimensionCode) : item.periodEndDate)
  const horizontal = ranking && config.axisDirection !== 'VERTICAL', seriesType = config.chartType === 'BAR' ? 'bar' : 'line'
  return { grid: { left: 30, right: 20, top: 20, bottom: 30, containLabel: true }, tooltip: { trigger: 'axis' },
    xAxis: horizontal ? { type: 'value', name: metricUnit(config.metricId) } : { type: 'category', data: category, name: ranking ? '维度' : '统计周期' },
    yAxis: horizontal ? { type: 'category', data: category, name: '维度' } : { type: 'value', name: metricUnit(config.metricId) },
    series: [{ type: seriesType, data: records.map(item => item.indicatorValue), smooth: seriesType === 'line' }] }
}
const loadDashboard = async () => {
  loading.value = true
  try {
    const [startDate, endDate] = dateRange.value
    const [health, metricList, widgetList, mappingList] = await Promise.all([DecisionApi.getHealth(), DecisionMetricApi.getList(), DecisionDashboardConfigApi.getWidgets(undefined, 1), DecisionDashboardConfigApi.getMappings(undefined, 1)])
    healthStatus.value = health.status; catalog.value = metricList.filter(item => item.status === 1); mappings.value = mappingList
    const chartConfigs = widgetList.filter(item => item.widgetType !== 'CARD')
    widgets.value = chartConfigs.length ? widgetList : [...widgetList, ...(metricList[0]?.id ? defaultCharts(metricList[0].id) : [])]
    const cache = new Map<string, Promise<DecisionIndicatorSnapshot[]>>()
    const loadTrend = (metricId: number, dimensionType?: string) => {
      const key = `${metricId}:${dimensionType || ''}`
      if (!cache.has(key)) cache.set(key, DecisionDashboardApi.getTrend(metricId, { dimensionType: dimensionType || undefined, startDate, endDate }).then(items => items.map(normalize)))
      return cache.get(key)!
    }
    const metricIds = Array.from(new Set(widgets.value.map(item => item.metricId)))
    const totals = new Map<number, DecisionIndicatorSnapshot[]>()
    await Promise.all(metricIds.map(async id => {
      totals.set(id, await aggregateByPeriod(id, await loadTrend(id)))
    }))
    metrics.value = metricIds.map(id => metricFromSnapshots(id, totals.get(id)!))
    charts.value = await Promise.all(widgets.value.filter(item => item.widgetType !== 'CARD').map(async config => {
      try {
        let records: DecisionIndicatorSnapshot[]
        if (config.widgetType === 'TREND') records = totals.get(config.metricId) || []
        else {
          const source = await loadTrend(config.metricId, config.dimensionType), period = source.map(item => item.periodEndDate).sort().at(-1)
          records = period ? (await DecisionDashboardApi.getRanking(config.metricId, period, config.dimensionType, config.displayLimit || 10)).map(normalize) : []
        }
        return { config, records, options: chartOptions(config, records) }
      } catch { return { config, records: [], options: chartOptions(config, []) } }
    }))
    refreshedAt.value = formatDate(new Date(), 'YYYY-MM-DD HH:mm:ss')
  } catch { healthStatus.value = 'UNAVAILABLE' } finally { loading.value = false }
}
const handleRangeChange = () => { if (dateRange.value?.length === 2) loadDashboard() }
const displayValue = (card: CardView) => card.metric.dataStatus === 'MISSING' ? '-' : Number(card.metric.value || 0).toLocaleString('zh-CN', { minimumFractionDigits: card.config.decimalPlaces || 0, maximumFractionDigits: card.config.decimalPlaces || 0 }) + (card.config.unit || metricUnit(card.config.metricId) || '')
const statusType = (status: string) => status === 'NORMAL' ? 'success' : status === 'STALE' ? 'warning' : 'danger'
const statusText = (status: string) => status === 'NORMAL' ? '正常' : status === 'STALE' ? '待更新' : '缺失'
const axisDescription = (config: DecisionDashboardWidget) => config.widgetType === 'TREND' ? '横轴：统计周期　纵轴：指标值' : config.axisDirection === 'VERTICAL' ? '横轴：维度　纵轴：指标值' : '横轴：指标值　纵轴：维度'
onMounted(loadDashboard)
</script>

<style scoped lang="scss">
.dashboard-header,.header-actions,.metric-meta,.chart-title{display:flex;align-items:center}.dashboard-header,.chart-title{justify-content:space-between;gap:16px}.header-actions{gap:12px;flex-wrap:wrap;justify-content:flex-end}.date-range{width:260px}.refresh-time,.metric-meta,.chart-axis{color:var(--el-text-color-secondary);font-size:13px}.dashboard-header h2,.dashboard-header p{margin:0}.dashboard-header p{margin-top:8px}.metric-card{min-height:136px}.chart-card{height:100%}.metric-title{color:var(--el-text-color-secondary)}.metric-value{margin:16px 0;color:var(--el-text-color-primary);font-size:28px;font-weight:600}.metric-meta{justify-content:space-between;gap:8px}@media(max-width:768px){.dashboard-header{align-items:flex-start;flex-direction:column}.header-actions{width:100%;justify-content:flex-start}.date-range{width:100%}.chart-axis{display:none}}
</style>
