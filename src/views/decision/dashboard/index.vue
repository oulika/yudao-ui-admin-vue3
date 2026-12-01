<template>
  <ContentWrap>
    <div class="dashboard-header"><div><h2>医院运营辅助决策系统</h2><p>数据来源、指标口径与计算批次均可追溯。</p></div><div class="header-actions"><span class="refresh-time">更新时间：{{ refreshedAt }}</span><el-tag :type="healthStatus === 'UP' ? 'success' : 'danger'">平台状态：{{ healthStatus }}</el-tag><el-button :loading="loading" @click="loadDashboard">刷新</el-button></div></div>
  </ContentWrap>
  <el-alert v-if="staleCount || missingCount" type="warning" :closable="false" class="mb-16"><template #title>当前有 {{ staleCount }} 项指标数据超过两天未刷新，{{ missingCount }} 项指标暂无可用数据。</template></el-alert>
  <el-row :gutter="16"><el-col v-for="metric in metrics" :key="`${metric.metricId}-${metric.dimensionCode || 'ALL'}`" :xs="24" :sm="12" :md="8" :lg="6" class="mb-16"><el-card shadow="never" class="metric-card"><div class="metric-title">指标 {{ metric.metricId }}<span v-if="metric.dimensionCode"> · {{ metric.dimensionCode }}</span></div><div class="metric-value">{{ displayValue(metric) }}</div><div class="metric-meta"><el-tag size="small" :type="statusType(metric.dataStatus)">{{ statusText(metric.dataStatus) }}</el-tag><span>{{ metric.dataTime || '暂无更新时间' }}</span></div></el-card></el-col></el-row>
  <el-empty v-if="!loading && metrics.length === 0" description="暂无已计算的指标快照，请完成数据导入并执行指标计算" />
</template>
<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { DecisionApi, DecisionDashboardApi, type DecisionDashboardMetric } from '@/api/decision'

defineOptions({ name: 'DecisionDashboard' })
const healthStatus = ref('CHECKING'); const loading = ref(false); const metrics = ref<DecisionDashboardMetric[]>([]); const refreshedAt = ref('-'); const staleCount = computed(() => metrics.value.filter((item) => item.dataStatus === 'STALE').length); const missingCount = computed(() => metrics.value.filter((item) => item.dataStatus === 'MISSING').length)
const loadDashboard = async () => { loading.value = true; try { const [health, result] = await Promise.all([DecisionApi.getHealth(), DecisionDashboardApi.getLatestMetrics()]); healthStatus.value = health.status; metrics.value = result; refreshedAt.value = new Date().toLocaleString('zh-CN', { hour12: false }) } catch { healthStatus.value = 'UNAVAILABLE' } finally { loading.value = false } }
const displayValue = (metric: DecisionDashboardMetric) => metric.dataStatus === 'MISSING' ? '-' : Number(metric.value || 0).toLocaleString('zh-CN', { maximumFractionDigits: 2 }); const statusType = (status: string) => status === 'NORMAL' ? 'success' : status === 'STALE' ? 'warning' : 'danger'; const statusText = (status: string) => status === 'NORMAL' ? '正常' : status === 'STALE' ? '待更新' : '缺失'
onMounted(loadDashboard)
</script>
<style scoped lang="scss">.dashboard-header,.header-actions,.metric-meta { display:flex; align-items:center; }.dashboard-header { justify-content:space-between; gap:16px; }.header-actions { gap:12px; }.refresh-time,.metric-meta { color:var(--el-text-color-secondary); font-size:13px; }.dashboard-header h2,.dashboard-header p { margin:0; }.dashboard-header p { margin-top:8px; }.metric-card { min-height:136px; }.metric-title { color:var(--el-text-color-secondary); }.metric-value { margin:16px 0; color:var(--el-text-color-primary); font-size:28px; font-weight:600; }.metric-meta { justify-content:space-between; gap:8px; } @media (max-width: 768px) { .dashboard-header { align-items:flex-start; flex-direction:column; }.header-actions { flex-wrap:wrap; } }</style>