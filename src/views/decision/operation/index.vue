<template>
  <ContentWrap>
    <template #header>运营指标分析</template>
    <el-form inline class="query-form"
      ><el-form-item label="指标领域"
        ><el-select
          v-model="query.domain"
          clearable
          filterable
          placeholder="全部领域"
          @change="loadMetrics"
          ><el-option
            v-for="item in domains"
            :key="item"
            :label="item"
            :value="item" /></el-select></el-form-item
      ><el-form-item label="指标"
        ><el-select
          v-model="query.metricId"
          filterable
          placeholder="请选择指标"
          class="metric-select"
          ><el-option
            v-for="item in metrics"
            :key="item.id"
            :label="item.metricName + '（' + item.metricCode + '）'"
            :value="item.id" /></el-select></el-form-item
      ><el-form-item label="分析维度"
        ><el-select
          v-model="query.dimensionType"
          clearable
          placeholder="全院汇总"
          @change="query.dimensionCode = ''"
          ><el-option label="全院汇总" value="" /><el-option
            label="科室"
            value="DEPT" /></el-select></el-form-item
      ><el-form-item v-if="query.dimensionType === 'DEPT'" label="具体科室"
        ><el-select
          v-model="query.dimensionCode"
          filterable
          clearable
          allow-create
          default-first-option
          placeholder="科室名称或编码"
          style="width: 220px"
          ><el-option
            v-for="d in departments"
            :key="d.sourceCode"
            :label="d.displayName + ' (' + d.sourceCode + ')'"
            :value="d.sourceCode" /></el-select></el-form-item
      ><el-form-item label="统计区间"
        ><el-date-picker
          v-model="query.range"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始日期"
          end-placeholder="结束日期" /></el-form-item
      ><el-form-item
        ><el-button type="primary" :loading="loading" @click="queryData">分析</el-button
        ><el-button :loading="exportLoading" :disabled="!latest" @click="handleExport"
          >导出</el-button>
        <HospitalChange :range="query.range" :names="names" @inspect="inspectHospital" /></el-form-item
      ></el-form
    >
    <el-alert
      type="info"
      :closable="false"
      :title="
        selectedMetric
          ? selectedMetric.metricName +
            ' · ' +
            (selectedMetric.unit || '未设置单位') +
            ' · ' +
            selectedMetric.aggregationPeriod
          : '请从指标目录选择一个已配置的运营指标'
      "
    />
  </ContentWrap>
  <ContentWrap v-if="latest">
    <template #header
      >{{ selectedMetric?.metricName }} · {{ latest.periodStartDate }} 至
      {{ latest.periodEndDate }}
      <el-button link type="primary" :loading="definitionLoading" @click="showDefinition(latest)">
        查看口径
      </el-button></template
    >
    <el-dialog v-model="definitionVisible" :title="selectedMetric?.metricName + ' · 指标口径'" width="min(640px, 94%)">
      <p>统计期：{{ latest.periodStartDate }} 至 {{ latest.periodEndDate }}</p>
      <template v-if="snapshotVersion">
        <p>计算版本：{{ snapshotVersion.versionNo }} · {{ selectedMetric?.metricCode }}</p>
        <div style="white-space: pre-line; line-height: 1.9">{{ snapshotVersion.definition || '该版本尚未填写指标描述' }}</div>
      </template>
      <el-alert v-else title="未找到本次计算使用的指标版本，无法核实历史口径" type="warning" :closable="false" />
    </el-dialog>
    <div class="comparison">
      <div
        ><span>本期</span
        ><strong>{{ latest.indicatorValue }} {{ selectedMetric?.unit }}</strong></div
      >
      <div v-for="item in comparisons" :key="item.title">
        <span>{{ item.title }} · {{ item.end }}</span>
        <strong>{{ item.reason || item.rate }}</strong>
        <span v-if="!item.reason"
          >对照值 {{ item.base }}，变化 {{ item.delta! > 0 ? '+' : '' }}{{ item.delta }}</span
        >
      </div>
    </div>
    <div v-if="impactText" class="impact">{{ impactText }}</div>
  </ContentWrap>
  <el-empty v-else-if="searched && !loading" description="所选范围没有可用快照" />
  <template v-if="latest">
    <HisContext
      :range="query.range"
      v-if="selectedMetric && /^HIS_(GH_(TOTAL|VALID|RETURN|FEE|TREAT)|ZY_(IN|OUT)|LOS_(DAYS|N|D0|D7|LONG|BAD)|IPF_(TOTAL|DRUG|MAT|OTHER|BAD)|(MYJ|ZYJ)_(ORD|DONE|WAIT|BAD|EXEC))$/.test(selectedMetric.metricCode)"
      :order-prefix="selectedMetric.metricCode.match(/^HIS_(?:MYJ|ZYJ)_/)?.[0]"
      :charges="selectedMetric.metricCode.startsWith('HIS_IPF_')"
      :stays="selectedMetric.metricCode.startsWith('HIS_LOS_')"
      :metrics="metrics" :snapshot="latest" :outpatient="selectedMetric.metricCode.startsWith('HIS_GH_')"
      @select="selectRelated" />
    <RevenueFactors
      v-if="selectedMetric && selectedMetric.metricName.includes('收入') && ['元', '万元', '亿元'].includes(selectedMetric.unit || '')"
      :metric="selectedMetric" :income="latest" />
    <el-row :gutter="16"
      ><el-col :xs="24" :lg="14" class="mb-16"
        ><el-card shadow="never"
          ><template #header>趋势分析</template
          ><Echart :height="360" :options="trendOptions" /></el-card></el-col
      ><el-col :xs="24" :lg="10" class="mb-16"
        ><el-card shadow="never"
          ><template #header>科室排名 · {{ latest.periodEndDate }}</template
          ><Echart v-if="hasRanking" :height="360" :options="rankOptions" /><el-empty
            v-else
            description="本期没有科室数据" /></el-card></el-col
    ></el-row>
    <ContentWrap
      ><template #header>明细快照</template
      ><el-table v-loading="loading" :data="trend" border
        ><el-table-column
          prop="periodStartDate"
          label="开始日期"
          width="120"
          :formatter="dateFormatter"
        /><el-table-column
          prop="periodEndDate"
          label="结束日期"
          width="120"
          :formatter="dateFormatter"
        /><el-table-column prop="dimensionType" label="维度类型" min-width="120" /><el-table-column
          prop="dimensionCode"
          label="维度编码"
          min-width="140"
        /><el-table-column prop="indicatorValue" label="指标值" min-width="120" /><el-table-column
          prop="dataStatus"
          label="数据状态"
          width="100"
          ><template #default="{ row }"
            ><el-tag :type="row.dataStatus === 'NORMAL' ? 'success' : 'warning'">{{
              row.dataStatus
            }}</el-tag></template
          ></el-table-column
        ></el-table
      ></ContentWrap
    >
  </template>
</template>
<script lang="ts" setup>
import { computed, watch, onMounted, reactive, ref } from 'vue'
import { dateFormatter } from '@/utils/formatTime'
import type { EChartsOption } from 'echarts'
import download from '@/utils/download'
import {
  DecisionDashboardConfigApi,
  type DecisionDimensionCodeMapping,
  DecisionDashboardApi,
  DecisionMetricApi,
  type DecisionIndicatorSnapshot,
  type DecisionMetric
} from '@/api/decision'
import { comparison, priorDate } from './comparison'
import { contribution } from '../department/contribution'
import type { DecisionMetricVersion } from '@/api/decision'
import HisContext from './HisContext.vue'
import HospitalChange from './HospitalChange.vue'
import RevenueFactors from './RevenueFactors.vue'

defineOptions({ name: 'DecisionOperationAnalysis' })
const message = useMessage()
const loading = ref(false)
const exportLoading = ref(false)
const metrics = ref<DecisionMetric[]>([])
const trend = ref<DecisionIndicatorSnapshot[]>([])
const query = reactive<{
  domain: string
  metricId?: number
  dimensionType: string
  dimensionCode: string
  range?: string[]
}>({ domain: '', metricId: undefined, dimensionType: '', dimensionCode: '', range: undefined })
const domains = ['OUTPATIENT', 'INPATIENT', 'SURGERY', 'QUALITY', 'FINANCE', 'COST', 'HR', 'OTHER']
const selectedMetric = computed(() => metrics.value.find((item) => item.id === query.metricId))
const trendOptions = reactive<EChartsOption>({
  grid: { left: 30, right: 20, top: 25, bottom: 30, containLabel: true },
  tooltip: { trigger: 'axis' },
  xAxis: { type: 'category', data: [] },
  yAxis: { type: 'value' },
  series: [{ type: 'line', smooth: true, areaStyle: {}, data: [] }]
})
const rankOptions = reactive<EChartsOption>({
  grid: { left: 30, right: 20, top: 20, bottom: 30, containLabel: true },
  tooltip: { trigger: 'axis' },
  xAxis: { type: 'value' },
  yAxis: { type: 'category', data: [] },
  series: [{ type: 'bar', data: [] }]
})
const loadMetrics = async () => {
  const domain = query.domain
  const list = await DecisionMetricApi.getList(domain || undefined)
  if (domain !== query.domain) return
  metrics.value = list
  if (!metrics.value.some((item) => item.id === query.metricId)) query.metricId = undefined
}
const departments = ref<DecisionDimensionCodeMapping[]>([])
const names = computed(() => new Map(departments.value.map((d) => [d.sourceCode, d.displayName])))
const deptLabel = (code?: string) => (code ? names.value.get(code) || code : '未分配')
const latest = computed(() => trend.value[trend.value.length - 1])
const comparisons = ref<(ReturnType<typeof comparison> & { title: string })[]>([])
const impactText = ref('')
const searched = ref(false)
const hasRanking = ref(false)
let generation = 0
watch(
  query,
  () => {
    generation++
    trend.value = []
    searched.value = false
    loading.value = false
  },
  { flush: 'sync' }
)

function normalize(s: DecisionIndicatorSnapshot) {
  const date = (value: string) =>
    Array.isArray(value)
      ? value.map((v) => String(v).padStart(2, '0')).join('-')
      : String(value).slice(0, 10)
  return { ...s, periodStartDate: date(s.periodStartDate), periodEndDate: date(s.periodEndDate) }
}

const definitionLoading = ref(false)
const definitionVisible = ref(false)
const snapshotVersion = ref<DecisionMetricVersion>()
watch(latest, () => { definitionVisible.value = false })
async function showDefinition(snapshot: DecisionIndicatorSnapshot) {
  definitionLoading.value = true
  try {
    const versions = await DecisionMetricApi.getVersions(snapshot.metricId)
    if (latest.value !== snapshot) return
    snapshotVersion.value = versions.find(v => v.id != null && v.id === snapshot.metricVersionId)
    definitionVisible.value = true
  } finally {
    definitionLoading.value = false
  }
}

function inspectHospital(id: number, range: string[], all: DecisionMetric[], department?: string) {
  query.domain = ''
  query.metricId = undefined
  query.dimensionType = department ? 'DEPT' : ''
  query.dimensionCode = department || ''
  query.range = range
  metrics.value = all
  return selectRelated(id)
}

function selectRelated(id: number) {
  query.metricId = id
  return queryData()
}

async function queryData() {
  const metric = selectedMetric.value
  if (!metric?.id) return message.warning('请选择指标')
  const code = query.dimensionType ? query.dimensionCode?.trim() : undefined
  if (query.dimensionType && !code) return message.warning('请选择具体科室')
  const token = ++generation
  const period = metric.aggregationPeriod || 'MONTH'
  const [startDate, endDate] = query.range || []
  const scope = { dimensionType: query.dimensionType || undefined, dimensionCode: code }
  const matches = (s: DecisionIndicatorSnapshot) =>
    code
      ? s.dimensionType === 'DEPT' && s.dimensionCode === code
      : !s.dimensionType && !s.dimensionCode
  loading.value = true
  searched.value = false
  trend.value = []
  impactText.value = ''
  try {
    const records = (
      await DecisionDashboardApi.getTrend(metric.id, { ...scope, startDate, endDate })
    )
      .map(normalize)
      .filter(matches)
      .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))
    if (token !== generation) return
    const current = records[records.length - 1]
    if (!current) {
      searched.value = true
      return
    }
    const end = current.periodEndDate
    const previous = priorDate(end, period)
    const year = priorDate(end, period, true)
    const getPeriod = (date: string) =>
      DecisionDashboardApi.getTrend(metric.id!, { startDate: date, endDate: date }).then((list) =>
        list.map(normalize)
      )
    const [nowRows, oldRows, yearRows] = await Promise.all([
      getPeriod(end),
      getPeriod(previous),
      year === previous ? Promise.resolve([]) : getPeriod(year)
    ])
    if (token !== generation) return
    const ranking = nowRows
      .filter((s) => s.dimensionType === 'DEPT' && s.periodStartDate === current.periodStartDate)
      .sort((a, b) => Number(b.indicatorValue) - Number(a.indicatorValue))
    const old = oldRows.find(matches)
    const change = comparison(current, old, period, false)
    comparisons.value = [{ title: period === 'YEAR' ? '同比' : '环比', ...change }]
    if (year !== previous)
      comparisons.value.push({
        title: period === 'WEEK' ? '同比（前52周）' : '同比',
        ...comparison(current, yearRows.find(matches), period, true)
      })
    trend.value = records
    hasRanking.value = ranking.length > 0
    setCharts(records, ranking.slice(0, 10))
    if (code || !ranking.length || change.reason || !old) return
    const versions = await DecisionMetricApi.getVersions(metric.id)
    if (token !== generation) return
    const rule = versions.find((v) => v.id === current.metricVersionId)?.calculationRule
    let type = ''
    try {
      type = JSON.parse(rule || '{}').type
    } catch {
      type = ''
    }
    const prior = oldRows.filter((s) => s.dimensionType === 'DEPT')
    const impact = contribution(ranking, prior, [current, old], type)
    if (impact.reason) {
      impactText.value = impact.reason
      return
    }
    const bases = new Map(prior.map((s) => [s.dimensionCode, Number(s.indicatorValue)]))
    const changes = ranking
      .map((s) => ({
        name: deptLabel(s.dimensionCode),
        value: Number((Number(s.indicatorValue) - bases.get(s.dimensionCode)!).toFixed(6))
      }))
      .sort((a, b) => b.value - a.value)
    const up = changes[0],
      down = changes[changes.length - 1]
    impactText.value = [
      '全院较上期变化 ' + impact.net + (metric.unit || ''),
      up.value > 0 ? '增加最多：' + up.name + ' +' + up.value : '',
      down.value < 0 ? '减少最多：' + down.name + ' ' + down.value : ''
    ]
      .filter(Boolean)
      .join('；')
  } finally {
    if (token === generation) loading.value = false
  }
}

const handleExport = async () => {
  if (!query.metricId) return
  try {
    await message.exportConfirm()
    exportLoading.value = true
    const data = await DecisionDashboardApi.exportSnapshots({
      metricId: query.metricId,
      hospitalOnly: !query.dimensionType,
      dimensionType: query.dimensionType || undefined,
      dimensionCode: query.dimensionCode || undefined,
      startDate: query.range?.[0],
      endDate: query.range?.[1]
    })
    download.excel(data, '运营指标快照.xls')
  } finally {
    exportLoading.value = false
  }
}
const setCharts = (
  trendData: DecisionIndicatorSnapshot[],
  rankData: DecisionIndicatorSnapshot[]
) => {
  ;(trendOptions.xAxis as any).data = trendData.map((item) => item.periodEndDate)
  ;(trendOptions.series as any)[0].data = trendData.map((item) => item.indicatorValue)
  ;(rankOptions.yAxis as any).data = rankData.map((item) => deptLabel(item.dimensionCode)).reverse()
  ;(rankOptions.series as any)[0].data = rankData.map((item) => item.indicatorValue).reverse()
}
onMounted(async () => {
  await Promise.all([
    loadMetrics(),
    DecisionDashboardConfigApi.getMappings('DEPT', 1).then((v) => (departments.value = v))
  ])
})
</script>
<style scoped lang="scss">
.query-form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
}
.metric-select {
  width: 280px;
}
.comparison {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: 16px;
}
.comparison div {
  display: grid;
  align-content: start;
  gap: 6px;
  color: var(--el-text-color-secondary);
}
.comparison strong {
  font-size: 19px;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}
.impact {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color);
}
</style>
