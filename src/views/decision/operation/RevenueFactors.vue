<template>
  <ContentWrap>
    <template #header>收入变化分解 · {{ income.periodEndDate }} 对比 {{ previousEnd }}</template>
    <div class="pair">
      <span>{{ metric.metricName }} ÷</span>
      <el-select v-model="volumeId" filterable clearable placeholder="选择同口径业务量指标" style="width: 295px">
        <el-option v-for="m in options" :key="m.id" :label="m.metricName + '（' + m.unit + '）'" :value="m.id!" />
      </el-select>
      <el-checkbox v-model="confirmed" :disabled="!volumeId">两项指标覆盖同一业务范围</el-checkbox>
      <el-button type="primary" :disabled="!confirmed" :loading="loading" @click="calculate">分解变化</el-button>
    </div>
    <el-alert v-if="!options.length && !loading && !reason" title="没有相同统计周期的业务量指标" type="info" :closable="false" />
    <el-alert v-else-if="reason" :title="reason" type="warning" :closable="false" />
    <template v-if="result && result.delta != null">
      <el-table :data="factors" border>
        <el-table-column prop="name" label="变化因素" min-width="125" />
        <el-table-column prop="prior" label="上期" min-width="115" align="right" />
        <el-table-column prop="now" label="本期" min-width="115" align="right" />
        <el-table-column prop="impact" :label="'收入变化额（' + metric.unit + '）'" min-width="165" align="right" />
      </el-table>
      <p>收入净变化 {{ signed(result.delta) }} {{ metric.unit }}。业务量与次均收入的交互影响各分摊一半。</p>
    </template>
  </ContentWrap>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue'
import { DecisionDashboardApi, DecisionMetricApi, type DecisionIndicatorSnapshot, type DecisionMetric } from '@/api/decision'
import { priorDate } from './comparison'
import { revenueFactors } from './revenue'

const props = defineProps<{ metric: DecisionMetric; income: DecisionIndicatorSnapshot }>()
const volumeId = ref<number>()
const options = ref<DecisionMetric[]>([])
const confirmed = ref(false)
const reason = ref('')
const loading = ref(true)
const result = ref<ReturnType<typeof revenueFactors>>()
const previousEnd = computed(() => priorDate(props.income.periodEndDate, props.metric.aggregationPeriod))
const signed = (v: number) => (v > 0 ? '+' : '') + v.toLocaleString('zh-CN', { maximumFractionDigits: 6 })
const factors = computed(() => {
  const r = result.value
  if (r?.delta == null) return []
  const unit = options.value.find(m => m.id === volumeId.value)?.unit
  return [
    { name: '业务量（' + unit + '）', prior: r.q0, now: r.q1, impact: signed(r.volume) },
    { name: '次均收入（' + props.metric.unit + '/' + unit + '）', prior: Number(r.p0.toFixed(6)),
      now: Number(r.p1.toFixed(6)), impact: signed(r.perVisit) }
  ]
})
let generation = 0
watch(volumeId, () => { confirmed.value = false })
watch([volumeId, confirmed, () => props.income], () => {
  generation++
  result.value = undefined
  reason.value = ''
  loading.value = false
})
onMounted(async () => {
  try {
    const metrics = await DecisionMetricApi.getList()
    options.value = metrics.filter(m => m.id && m.id !== props.metric.id && m.status === 1 &&
      m.aggregationPeriod === props.metric.aggregationPeriod && ['人次', '人', '例', '次', '台', '床日'].includes(m.unit || ''))
  } catch {
    reason.value = '业务量指标加载失败'
  } finally {
    loading.value = false
  }
})
async function calculate() {
  if (!volumeId.value || !confirmed.value) return
  const token = ++generation
  const income = props.income
  loading.value = true
  reason.value = ''
  result.value = undefined
  const get = async (id: number, date: string) => {
    const rows = await DecisionDashboardApi.getTrend(id, {
      dimensionType: income.dimensionType || undefined, dimensionCode: income.dimensionCode || undefined,
      startDate: date, endDate: date
    })
    return rows.find(s => (s.dimensionType || '') === (income.dimensionType || '') &&
      (s.dimensionCode || '') === (income.dimensionCode || ''))
  }
  try {
    const [old, count, prior] = await Promise.all([
      get(income.metricId, previousEnd.value), get(volumeId.value, income.periodEndDate),
      get(volumeId.value, previousEnd.value)
    ])
    if (generation !== token) return
    if (!old || !count || !prior) { reason.value = '两期收入或业务量快照不完整，无法分解'; return }
    result.value = revenueFactors(income, old, count, prior, props.metric.aggregationPeriod)
    reason.value = result.value.reason || ''
  } catch {
    if (generation === token) reason.value = '读取对照数据失败，请重试'
  } finally {
    if (generation === token) loading.value = false
  }
}
</script>

<style scoped>
.pair { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
</style>
