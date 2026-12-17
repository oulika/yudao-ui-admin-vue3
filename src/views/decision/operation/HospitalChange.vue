<template>
  <el-button @click="open">全院变化对照</el-button>
  <el-dialog v-model="visible" title="全院变化对照" width="min(1120px, 96%)" append-to-body>
    <div class="controls">
      <el-select v-model="mode" :disabled="loading" style="width: 155px" aria-label="对照方式">
        <el-option v-for="(label, key) in modes" :key="key" :value="key" :label="label" />
      </el-select>
      <el-date-picker v-if="mode === 'month'" v-model="month" type="month" value-format="YYYY-MM"
        :clearable="false" :disabled="loading" :disabled-date="disableCurrentMonth" />
      <el-date-picker v-else v-model="dates" type="daterange" value-format="YYYY-MM-DD"
        :clearable="false" :disabled-date="disableToday" :disabled="loading" />
      <el-button type="primary" :loading="loading" :disabled="!period" @click="load">对照</el-button>
      <el-button v-hasPermi="['decision:report:daily']"
        :disabled="!rows.length || loading" @click="previewBrief">全量简报</el-button>
      <el-checkbox v-model="onlyIssues">仅看待核项</el-checkbox>
    </div>
    <p v-if="period">本期 {{ period.start }} 至 {{ period.end }}（{{ period.days }} 天），对照期 {{ period.priorStart }} 至 {{ period.priorEnd }}（{{ period.priorDays }} 天）</p>
    <p v-else-if="mode === 'year'">请选择不含今天、与去年同期不重叠的区间。2 月 29 日无对应日期时，请选择完整自然月。</p>
    <p v-else>请选择不含今天的连续 1 至 366 天。</p>
    <el-alert v-if="failed" type="warning" title="指标目录加载失败，请重试" :closable="false" />
    <el-table v-loading="loading" :data="shown" border :empty-text="emptyText">
      <el-table-column prop="group" label="业务" width="96" />
      <el-table-column label="指标" min-width="204">
        <template #default="{row}">
          <el-button v-if="row.id" link type="primary" @click="inspect(row.id)">{{ row.name }}</el-button>
          <span v-else>{{ row.name }}</span>
          <span v-if="row.unit">（{{ row.unit }}）</span>
        </template>
      </el-table-column>
      <el-table-column v-for="col in columns" :key="col.key" :label="col.label" min-width="108" align="right">
        <template #default="{row}">{{ format(row[col.key], col.key) }}</template>
      </el-table-column>
      <el-table-column label="核对情况" min-width="180">
        <template #default="{row}">{{ row.reason || '两期数据齐全' }}</template>
      </el-table-column>
      <el-table-column label="科室分析" width="102" fixed="right">
        <template #default="{row}">
          <el-button link type="primary" :disabled="row.delta == null" @click="breakDown(row)">拆解变化</el-button>
        </template>
      </el-table-column>
    </el-table>
    <section v-if="active">
      <h4>{{ active.name }} · 全院增减 {{ format(active.delta, 'delta') }} {{ active.unit }}</h4>
      <el-alert v-if="split.issue" :title="split.issue" type="warning" :closable="false" />
      <template v-else-if="split.rows.length">
        <p v-if="split.incomplete">{{ split.incomplete }} 个科室缺少日快照，不计算各自增减。全院变化扣除可比科室后剩余 {{ format(split.remainder, 'delta') }} {{ active.unit }}。</p>
        <p v-else>每日科室合计已与全院核对，按增减绝对值排序。</p>
        <el-table :data="split.rows" border max-height="320">
          <el-table-column label="科室" min-width="180">
            <template #default="{ row }">
              <el-button link type="primary" @click="inspect(active!.id!, row.code)">
                {{ names.get(row.code) || '未映射' }}（{{ row.code }}）
              </el-button>
            </template>
          </el-table-column>
          <el-table-column v-for="col in columns.slice(0, 3)" :key="col.key" :label="col.label" min-width="100" align="right">
            <template #default="{row}">{{ format(row[col.key], col.key) }}</template>
          </el-table-column>
          <el-table-column label="覆盖情况" width="125">
            <template #default="{row}">{{ row.missing ? '缺 ' + row.missing + ' 天' : '两期齐全' }}</template>
          </el-table-column>
        </el-table>
      </template>
    </section>
    <p>各项按日汇总，开单与执行按各自发生日统计。住院记费不是结算收入。同期变化不代表因果关系。</p>
  </el-dialog>
  <el-dialog v-model="briefVisible" title="全院运营变化简报" width="min(1040px, 96%)" append-to-body>
    <template v-if="brief">
      <p>{{ brief.subtitle }}</p>
      <div class="brief-table">
        <table>
          <thead><tr><th v-for="name in brief.header" :key="name">{{ name }}</th></tr></thead>
          <tbody><tr v-for="(line, i) in brief.table" :key="i">
            <td v-for="(value, j) in line" :key="j">{{ value }}</td>
          </tr></tbody>
        </table>
      </div>
      <section v-for="part in brief.sections" :key="part.title">
        <h4>{{ part.title }}</h4>
        <ul><li v-for="(line, i) in part.lines" :key="i">{{ line }}</li></ul>
      </section>
      <p>{{ brief.note }}</p>
    </template>
    <template #footer>
      <el-button @click="briefVisible = false">关闭</el-button>
      <el-button v-hasPermi="['decision:report:daily']" type="primary" @click="exportBrief">导出 HTML</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { departmentChange, type Breakdown } from './departmentChange'
import type { DecisionIndicatorSnapshot } from '@/api/decision'
import dayjs from 'dayjs'
import { DecisionDashboardApi, DecisionMetricApi, type DecisionMetric } from '@/api/decision'
import { changeWindow, compareHospital, hospitalMeasures, modes, type ChangeMode, type ChangeWindow } from './hospitalChange'
import { buildBrief, briefHtml, formatChange as format, type BriefCheck, type ChangeRow as Row, type PeriodBrief } from './periodBrief'
import download from '@/utils/download'

const props = defineProps<{ range?: string[]; names: Map<string, string> }>()
const emit = defineEmits<{ (e: 'inspect', id: number, dates: string[], metrics: DecisionMetric[], department?: string): void }>()
let catalog: DecisionMetric[] = []
const brief = ref<PeriodBrief>()
const briefVisible = ref(false)
const visible = ref(false)
const loading = ref(false)
const failed = ref(false)
const onlyIssues = ref(false)
const dates = ref<string[]>([])
const mode = ref<ChangeMode>('previous')
const month = ref(dayjs().subtract(1, 'month').format('YYYY-MM'))
const period = computed(() => changeWindow(mode.value === 'month'
  ? [month.value + '-01', dayjs(month.value + '-01').endOf('month').format('YYYY-MM-DD')]
  : dates.value, mode.value))
const rows = ref<Row[]>([])
const shown = computed(() => onlyIssues.value ? rows.value.filter(row => row.reason) : rows.value)
const emptyText = computed(() => rows.value.length ? '没有待核项' : '暂无对照结果')
const columns = computed(() => [
  { key: 'prior', label: '对照期' }, { key: 'current', label: '本期' },
  { key: 'delta', label: '增减量' }, { key: 'percent', label: '总量变幅' },
  ...(period.value?.days !== period.value?.priorDays ? [{ key: 'dailyPercent', label: '日均变幅' }] : [])
])
const disableCurrentMonth = (date: Date) => !dayjs(date).isBefore(dayjs(), 'month')
const disableToday = (date: Date) => !dayjs(date).isBefore(dayjs(), 'day')

let token = 0
let checks = new Map<number, BriefCheck>()
const active = ref<Row>()
const split = ref<Breakdown>({ rows: [] })
watch([rows, visible, onlyIssues], () => {
  active.value = undefined
  if (!visible.value || !rows.value.length) checks.clear()
}, { flush: 'sync' })
async function resolveSplit(row: Row, range: ChangeWindow, data: DecisionIndicatorSnapshot[]): Promise<BriefCheck> {
  if (!row.id || row.delta == null) return { rows: [], issue: '两期数据不可比' }
  const versionId = data.find(r => !r.dimensionType && !r.dimensionCode && r.periodEndDate === range.end)?.metricVersionId
  try {
    const versions = await DecisionMetricApi.getVersions(row.id)
    const version = versions.find(v => v.id === versionId && v.metricId === row.id)
    if (!version?.versionNo) return { rows: [], issue: '未找到快照对应的指标版本' }
    const rule = JSON.parse(version.calculationRule || '{}').type
    if (rule !== 'SUM') return { rows: [], issue: '未确认按日求和规则，暂不汇总' }
    return { ...departmentChange(data, range, row.delta, rule),
      versionNo: version.versionNo, definition: version.definition }
  } catch {
    return { rows: [], issue: '无法核对指标计算规则，请重试' }
  }
}
function breakDown(row: Row) {
  if (!row.id) return
  split.value = checks.get(row.id) || { rows: [], issue: '请重新对照' }
  active.value = row
}
watch([visible, rows], () => {
  briefVisible.value = false
  brief.value = undefined
}, { flush: 'sync' })
function previewBrief() {
  if (!period.value || !rows.value.length) return
  brief.value = buildBrief(period.value, rows.value, checks, props.names, dayjs().format('YYYY-MM-DD HH:mm:ss'))
  briefVisible.value = true
}
function exportBrief() {
  if (!brief.value || !period.value) return
  download.html(new Blob([briefHtml(brief.value)]), '全院运营变化简报_' + modes[mode.value] + '_' + period.value.start + '_' + period.value.end + '.html')
}
watch([dates, mode, month], () => { rows.value = []; failed.value = false }, { flush: 'sync' })
watch(visible, value => { if (!value) { token++; loading.value = false } }, { flush: 'sync' })
function open() {
  mode.value = 'previous'
  dates.value = props.range?.length === 2 ? [...props.range] :
    [7, 1].map(n => dayjs().subtract(n, 'day').format('YYYY-MM-DD'))
  onlyIssues.value = false
  visible.value = true
  if (period.value) load()
}
function inspect(id: number, department?: string) {
  if (!period.value) return
  visible.value = false
  emit('inspect', id, [period.value.start, period.value.end], catalog, department)
}
async function load() {
  const window = period.value
  if (!window) return
  const run = ++token
  const results = new Map<number, BriefCheck>()
  loading.value = true
  failed.value = false
  rows.value = []
  try {
    const metrics = await DecisionMetricApi.getList()
    if (run !== token) return
    const result = await Promise.all(hospitalMeasures.map(async ([group, code, name]): Promise<Row> => {
      const metric = metrics.find(m => m.metricCode === code)
      if (!metric?.id || metric.status !== 1 || metric.aggregationPeriod !== 'DAY')
        return { group, name, reason: '无可用日指标' }
      const info = { group, name: metric.metricName, id: metric.id, unit: metric.unit }
      try {
        const data = window.mode === 'year'
          ? (await Promise.all([
              DecisionDashboardApi.getTrend(metric.id, { startDate: window.priorStart, endDate: window.priorEnd }),
              DecisionDashboardApi.getTrend(metric.id, { startDate: window.start, endDate: window.end })
            ])).flat()
          : await DecisionDashboardApi.getTrend(metric.id, { startDate: window.priorStart, endDate: window.end })
        const row = { ...info, ...compareHospital(data, window, code === 'HIS_IPF_TOTAL') }
        if (row.delta == null || run !== token) return row
        const check = await resolveSplit(row, window, data)
        if (!check.versionNo) return { ...info, reason: check.issue || '未核实指标口径' }
        results.set(metric.id, check)
        return row
      } catch {
        return { ...info, reason: '读取失败，请重试' }
      }
    }))
    if (run === token) {
      catalog = metrics
      checks = results
      rows.value = result
    }
  } catch {
    if (run === token) failed.value = true
  } finally {
    if (run === token) loading.value = false
  }
}
</script>
<style scoped>
.brief-table { overflow-x: auto; }
.brief-table table { border-collapse: collapse; width: 100%; }
.brief-table th, .brief-table td { padding: 6px; border: 1px solid var(--el-border-color); white-space: nowrap; }
.brief-table td:nth-child(n+4) { text-align: right; }
section li { line-height: 1.8; white-space: pre-line; overflow-wrap: anywhere; }
.controls { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.controls :deep(.el-date-editor) { max-width: 360px; }
</style>
