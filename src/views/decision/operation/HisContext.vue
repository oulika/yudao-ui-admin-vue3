<template>
  <ContentWrap v-loading="loading">
    <template #header>{{ orderPrefix ? '医技开单与执行' : charges ? '住院记费结构' : outpatient ? '挂号结构核对' : stays ? '出院住院日结构' : '住院流量对照' }} · {{ snapshot.periodEndDate }}</template>
    <div class="related">
      <el-button v-for="item in related" :key="item.metricCode" :disabled="item.id === snapshot.metricId"
        @click="emit('select', item.id!)">
        {{ item.metricName }}：{{ values[item.metricCode] ?? '暂无可用值' }} {{ item.unit }}
      </el-button>
    </div>
    <p v-if="outpatient && !loading">{{ reconciliation }}</p>
    <span v-if="outpatient">按原挂号日及当前退号标记回算，不代表实际到诊或财务结算。差异请核对退号标记、归档范围和同步时间。</span>
    <template v-else-if="orderPrefix">
      <p v-if="!loading">{{ orderSummary(orderCodes.map(code => values[code])) }}</p>
      <span>按执行科室统计主单。完成率按开单日回看同步时的状态；实际执行量按执行日统计，可能含以前开单。待执行不等于逾期。</span>
    </template>
    <template v-else-if="charges">
      <p v-if="!loading">{{ chargeSummary(chargeCodes.map(code => values[code])) }}</p>
      <span>按记费日和费用科室统计，药品、材料分别除以住院记费总额。含负数冲销，不代表结算收入或全院药耗占比。</span>
    </template>
    <template v-else-if="stays">
      <p v-if="!loading">{{ staySummary }}</p>
      <span>仅统计出院状态 8，按入出院日期差计天，同日为 0 天。时长分组用于观察结构，不是考核标准。</span>
    </template>
    <span v-else>按病人科室归属。出院只含状态 8 至 98，入出院差额不代表在院人数变化。</span>
    <div v-if="(stays || outpatient || charges || orderPrefix) && range?.length === 2 && range[0] !== range[1]" class="period">
      <el-button type="primary" plain :loading="periodLoading" @click="loadPeriod">区间核算</el-button>
      {{ range[0] }} 至 {{ range[1] }}
      <p v-if="periodText">{{ periodText }}</p>
    </div>
    <el-alert v-if="failed" type="warning" title="部分关联指标读取失败，请重新分析" :closable="false" />
  </ContentWrap>
</template>
<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { DecisionDashboardApi, type DecisionIndicatorSnapshot, type DecisionMetric } from '@/api/decision'

import { registrationCodes, stayCodes, stayIssue, summarizePeriod, chargeCodes, chargeSummary, orderSummary } from './hisPeriod'
import dayjs from 'dayjs'

const props = defineProps<{ metrics: DecisionMetric[]; snapshot: DecisionIndicatorSnapshot; outpatient: boolean; stays: boolean; charges: boolean; range?: string[]; orderPrefix?: string }>()
const orderCodes = computed(() => ['ORD', 'DONE', 'WAIT', 'BAD'].map(k => props.orderPrefix + k))
const emit = defineEmits<{ (event: 'select', id: number): void }>()
const related = computed(() => {
  const codes = props.outpatient
    ? [...registrationCodes, 'HIS_GH_FEE', 'HIS_GH_TREAT']
    : props.stays
      ? stayCodes
      : props.charges ? chargeCodes : props.orderPrefix ? [...orderCodes.value, props.orderPrefix + 'EXEC'] : ['HIS_ZY_IN', 'HIS_ZY_OUT']
  return props.metrics.filter(m => m.id && m.status === 1 && m.aggregationPeriod === 'DAY' && codes.includes(m.metricCode))
    .sort((a, b) => codes.indexOf(a.metricCode) - codes.indexOf(b.metricCode))
})
const values = ref<Record<string, number>>({})
const loading = ref(true)
const failed = ref(false)
const periodText = ref('')
const periodLoading = ref(false)
async function loadPeriod() {
  const [startDate, endDate] = props.range || []
  if (!startDate || !endDate) return
  if (dayjs(endDate).diff(dayjs(startDate), 'day') >= 366) {
    periodText.value = '请选择不超过366天的有效区间。'
    return
  }
  periodLoading.value = true
  periodText.value = ''
  const scope = props.snapshot
  try {
    const kind = props.orderPrefix ? 'orders' : props.charges ? 'charges' : props.stays ? 'stays' : 'registration'
    const codes = { orders: orderCodes.value, charges: chargeCodes, stays: stayCodes, registration: registrationCodes }[kind]
    const series = await Promise.all(codes.map(async code => {
      const metric = related.value.find(m => m.metricCode === code)
      if (!metric?.id) return { name: code, rows: [] }
      const rows = await DecisionDashboardApi.getTrend(metric.id, {
        startDate, endDate, dimensionType: scope.dimensionType || undefined,
        dimensionCode: scope.dimensionCode || undefined
      })
      return { name: metric.metricName, rows }
    }))
    periodText.value = summarizePeriod(startDate, endDate, scope, kind, series)
  } catch {
    periodText.value = '读取区间数据失败，请重试。'
  } finally {
    periodLoading.value = false
  }
}
const staySummary = computed(() => {
  const { HIS_LOS_DAYS: days, HIS_LOS_N: n, HIS_LOS_D0: same, HIS_LOS_D7: short,
    HIS_LOS_LONG: long, HIS_LOS_BAD: bad } = values.value
  const issue = stayIssue([days, n, same, short, long, bad])
  if (issue) return issue
  if (!n) return '无有效出院人次，暂不计算平均住院日。'
  return '平均住院日：' + (days / n).toFixed(2) + ' 天（' + days + ' 天 ÷ ' + n +
    ' 人次） · 住院 8 天及以上占比：' + (long * 100 / n).toFixed(2) + '%'
})
const reconciliation = computed(() => {
  const { HIS_GH_TOTAL: total, HIS_GH_RETURN: returned, HIS_GH_VALID: valid } = values.value
  if (![total, returned, valid].every(n => Number.isSafeInteger(n) && n >= 0)) return '同日登记、未退、退号数据不全或异常，暂不计算退号占比。'
  if (total !== returned + valid) return '登记总笔数与未退、退号合计相差 ' + (total - returned - valid) + ' 笔，暂不计算退号占比。'
  return total ? '退号占比：' + (100 * returned / total).toFixed(2) + '%（退号笔数 ÷ 登记总笔数）' : '当日登记为零，不计算占比。'
})
onMounted(async () => {
  const s = props.snapshot
  await Promise.all(related.value.map(async m => {
    try {
      const rows = m.id === s.metricId ? [s] : await DecisionDashboardApi.getTrend(m.id!, {
        startDate: s.periodEndDate, endDate: s.periodEndDate,
        dimensionType: s.dimensionType || undefined, dimensionCode: s.dimensionCode || undefined
      })
      const matches = rows.filter(r => r.periodStartDate === s.periodEndDate && r.periodEndDate === s.periodEndDate &&
        (r.dimensionType || '') === (s.dimensionType || '') && (r.dimensionCode || '') === (s.dimensionCode || ''))
      const row = matches[0]
      if (matches.length === 1 && row.dataStatus === 'NORMAL' && row.indicatorValue != null &&
        Number.isFinite(Number(row.indicatorValue))) values.value[m.metricCode] = Number(row.indicatorValue)
    } catch {
      failed.value = true
    }
  }))
  loading.value = false
})
</script>
<style scoped>
.period { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--el-border-color); }
.related { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
.related .el-button { margin: 0; white-space: normal; height: auto; }
</style>
