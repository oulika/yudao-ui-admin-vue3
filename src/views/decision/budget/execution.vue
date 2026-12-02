<template>
  <ContentWrap>
    <template #header><span>预算执行分析</span></template>
    <el-form :inline="true"><el-form-item label="预算版本"><el-select v-model="versionId" filterable placeholder="请选择预算版本" class="select"><el-option v-for="item in versions" :key="item.id" :label="item.versionName + '（' + item.budgetYear + '）'" :value="item.id" /></el-select></el-form-item><el-form-item><el-button type="primary" :disabled="!versionId" @click="load">查询</el-button></el-form-item></el-form>
    <el-row :gutter="16" class="summary"><el-col :span="8"><div>预算合计<strong>{{ money(totals.budget) }}</strong></div></el-col><el-col :span="8"><div>实际支出<strong>{{ money(totals.actual) }}</strong></div></el-col><el-col :span="8"><div>支出偏差<strong :class="totals.variance > 0 ? 'danger' : 'success'">{{ money(totals.variance) }}</strong></div></el-col></el-row>
    <el-table v-loading="loading" :data="records" border><el-table-column prop="periodMonth" label="月份" width="110"/><el-table-column label="科室" min-width="130"><template #default="{row}">{{ deptName(row.deptId) }}</template></el-table-column><el-table-column prop="subjectCode" label="科目编码" width="130"/><el-table-column prop="subjectName" label="科目名称" min-width="160"/><el-table-column label="预算金额" align="right"><template #default="{row}">{{ money(row.budgetAmount) }}</template></el-table-column><el-table-column label="实际支出" align="right"><template #default="{row}">{{ money(row.actualAmount) }}</template></el-table-column><el-table-column label="偏差金额" align="right"><template #default="{row}"><el-text :type="row.varianceAmount > 0 ? 'danger' : 'success'">{{ money(row.varianceAmount) }}</el-text></template></el-table-column></el-table>
  </ContentWrap>
</template>
<script lang="ts" setup>
import { computed, ref } from 'vue'
import { DecisionBudgetApi, DecisionBudgetExecutionApi, DecisionDimensionApi, type DecisionBudgetExecution, type DecisionBudgetVersion, type DecisionDept } from '@/api/decision'
defineOptions({ name: 'DecisionBudgetExecution' })
const loading = ref(false); const versionId = ref<number>(); const versions = ref<DecisionBudgetVersion[]>([]); const records = ref<DecisionBudgetExecution[]>([]); const depts = ref<DecisionDept[]>([])
const money = (value?: number) => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); const deptName = (id?: number) => id ? depts.value.find((item) => item.id === id)?.deptName || '-' : '全院'
const totals = computed(() => records.value.reduce((result, item) => ({ budget: result.budget + Number(item.budgetAmount || 0), actual: result.actual + Number(item.actualAmount || 0), variance: result.variance + Number(item.varianceAmount || 0) }), { budget: 0, actual: 0, variance: 0 }))
const load = async () => { loading.value = true; try { records.value = await DecisionBudgetExecutionApi.getList(versionId.value as number) } finally { loading.value = false } }
const init = async () => { const result = await Promise.all([DecisionBudgetApi.getVersions(), DecisionDimensionApi.getDeptList()]); versions.value = result[0]; depts.value = result[1]; const published = versions.value.find((item) => item.status === 'PUBLISHED'); if (published?.id) { versionId.value = published.id; load() } }
init()
</script>
<style scoped>.select{width:280px}.summary{margin:8px 0 18px}.summary div{display:flex;flex-direction:column;gap:8px;padding:16px;background:var(--el-fill-color-lighter);border-left:4px solid var(--el-color-primary)}.summary strong{font-size:22px}.danger{color:var(--el-color-danger)}.success{color:var(--el-color-success)}</style>