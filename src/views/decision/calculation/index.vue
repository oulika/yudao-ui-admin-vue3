<template>
  <ContentWrap title="指标计算">
    <el-form ref="formRef" :model="form" :rules="rules" inline class="calculation-form">
      <el-form-item label="指标" prop="metricId">
        <el-select v-model="form.metricId" filterable placeholder="请选择已发布口径的指标" class="metric-select">
          <el-option v-for="item in metrics" :key="item.id" :label="`${item.metricName}（${item.metricCode}）`" :value="item.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="统计周期" prop="periodType">
        <el-select v-model="form.periodType" class="period-select"><el-option v-for="item in periods" :key="item.value" :label="item.label" :value="item.value" /></el-select>
      </el-form-item>
      <el-form-item label="统计区间" prop="range">
        <el-date-picker v-model="form.range" type="daterange" value-format="YYYY-MM-DD" start-placeholder="开始日期" end-placeholder="结束日期" />
      </el-form-item>
      <el-form-item><el-button v-hasPermi="['decision:indicator:calculate']" type="primary" :loading="calculating" @click="calculate">执行计算</el-button></el-form-item>
    </el-form>
    <el-alert type="info" :closable="false" title="计算前请先在指标管理中发布覆盖该统计区间的指标版本，并在导入治理中将原始数据写入指标事实表。" />
  </ContentWrap>

  <ContentWrap title="计算批次">
    <template #header>
      <div class="toolbar"><span>计算批次</span><div><el-select v-model="queryMetricId" clearable filterable placeholder="全部指标" class="filter-select" @change="loadBatches"><el-option v-for="item in metrics" :key="item.id" :label="item.metricName" :value="item.id" /></el-select><el-button :loading="loading" @click="loadBatches">刷新</el-button></div></div>
    </template>
    <el-table v-loading="loading" :data="batches" border>
      <el-table-column prop="batchNo" label="批次号" min-width="210" />
      <el-table-column label="指标" min-width="180"><template #default="{ row }">{{ metricName(row.metricId) }}</template></el-table-column>
      <el-table-column prop="periodType" label="周期" width="90" />
      <el-table-column label="统计区间" min-width="210"><template #default="{ row }">{{ formatDate(row.periodStartDate, 'YYYY-MM-DD') }} 至 {{ formatDate(row.periodEndDate, 'YYYY-MM-DD') }}</template></el-table-column>
      <el-table-column prop="sourceCount" label="来源条数" width="100" />
      <el-table-column prop="snapshotCount" label="快照条数" width="100" />
      <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="row.status === 'SUCCESS' ? 'success' : row.status === 'RUNNING' ? 'warning' : 'danger'">{{ statusText(row.status) }}</el-tag></template></el-table-column>
      <el-table-column prop="finishedTime" label="完成时间" min-width="170" :formatter="dateFormatter" />
      <el-table-column prop="errorMessage" label="错误信息" min-width="220" show-overflow-tooltip />
    </el-table>
    <el-empty v-if="!loading && batches.length === 0" description="暂无计算批次" />
  </ContentWrap>
</template>

<script lang="ts" setup>
import { reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { dateFormatter, formatDate } from '@/utils/formatTime'
import { DecisionDashboardApi, DecisionMetricApi, type DecisionCalculationBatch, type DecisionMetric } from '@/api/decision'

defineOptions({ name: 'DecisionIndicatorCalculation' })
const message = useMessage()
const formRef = ref<FormInstance>()
const metrics = ref<DecisionMetric[]>([])
const batches = ref<DecisionCalculationBatch[]>([])
const loading = ref(false)
const calculating = ref(false)
const queryMetricId = ref<number>()
const now = new Date()
const formatLocalDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const firstDay = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 1))
const lastDay = formatLocalDate(new Date(now.getFullYear(), now.getMonth() + 1, 0))
const form = reactive<{ metricId?: number; periodType: string; range: string[] }>({ metricId: undefined, periodType: 'MONTH', range: [firstDay, lastDay] })
const periods = [{ label: '日', value: 'DAY' }, { label: '周', value: 'WEEK' }, { label: '月', value: 'MONTH' }, { label: '季度', value: 'QUARTER' }, { label: '年', value: 'YEAR' }]
const rules: FormRules = { metricId: [{ required: true, message: '请选择指标', trigger: 'change' }], periodType: [{ required: true, message: '请选择统计周期', trigger: 'change' }], range: [{ required: true, type: 'array', min: 2, message: '请选择统计区间', trigger: 'change' }] }
const metricName = (id: number) => metrics.value.find((item) => item.id === id)?.metricName || `指标 ${id}`
const statusText = (status: string) => status === 'SUCCESS' ? '成功' : status === 'RUNNING' ? '计算中' : status === 'FAILED' ? '失败' : status
const loadBatches = async () => { loading.value = true; try { batches.value = await DecisionDashboardApi.getCalculationBatches(queryMetricId.value) } finally { loading.value = false } }
const calculate = async () => { if (!await formRef.value?.validate() || !form.metricId) return; calculating.value = true; try { const batchId = await DecisionDashboardApi.calculate({ metricId: form.metricId, periodType: form.periodType, periodStartDate: form.range[0], periodEndDate: form.range[1] }); message.success(`计算完成，批次 ID：${batchId}`); queryMetricId.value = form.metricId; await loadBatches() } finally { calculating.value = false } }
const init = async () => { metrics.value = (await DecisionMetricApi.getList()).filter((item) => item.status === 1); await loadBatches() }
init()
</script>

<style scoped lang="scss">
.calculation-form { display: flex; flex-wrap: wrap; align-items: flex-start; }
.metric-select { width: 300px; }
.period-select { width: 120px; }
.toolbar { display: flex; align-items: center; justify-content: space-between; width: 100%; }
.toolbar > div { display: flex; gap: 12px; }
.filter-select { width: 220px; }
</style>
