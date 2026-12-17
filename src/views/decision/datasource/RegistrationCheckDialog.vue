<template>
  <el-dialog :model-value="true" title="HIS 每日有效挂号人次对账" width="min(1080px, 96vw)"
    append-to-body @update:model-value="emit('close')">
    <div class="filters">
      <el-date-picker v-model="range" type="daterange" value-format="YYYY-MM-DD"
        range-separator="至" :clearable="false" :disabled="loading" />
      <el-button type="primary" :loading="loading" @click="compare">开始对账</el-button>
      <el-input v-model="keyword" placeholder="科室名称或编码" clearable style="width: 180px" />
      <el-checkbox v-model="onlyDiff">只看异常</el-checkbox>
    </div>
    <el-alert v-if="failed" type="error" title="对账未完成，请检查数据源和指标配置后重试" :closable="false" />
    <div v-if="checked && scoped.length" class="summary">
      <span>HIS：{{ totals.his }} 人次</span>
      <span>平台：{{ totals.invalid ? '数值异常' : totals.platform + ' 人次' }}</span>
      <span>净差额：{{ totals.invalid ? '无法计算' : totals.platform - totals.his }}</span>
      <strong :class="{ warn: totals.errors }">异常 {{ totals.errors }} / {{ scoped.length }} 项</strong>
    </div>
    <el-table v-loading="loading" :data="pageRows" border max-height="460" :empty-text="emptyText">
      <el-table-column prop="date" label="挂号日期" width="120" />
      <el-table-column prop="deptCode" label="科室编码" width="115" />
      <el-table-column prop="deptName" label="科室名称" min-width="145" />
      <el-table-column label="HIS 人次" width="100" align="right">
        <template #default="{ row }">{{ row.hisCount ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="平台人次" width="100" align="right">
        <template #default="{ row }">{{ row.factRows && !row.invalid ? row.platformCount : '-' }}</template>
      </el-table-column>
      <el-table-column label="平台减 HIS" width="115" align="right">
        <template #default="{ row }">{{ row.invalid ? '-' : row.difference }}</template>
      </el-table-column>
      <el-table-column label="核对结果" min-width="145">
        <template #default="{ row }">
          <el-tag :type="row.status === '一致' ? 'success' : 'warning'">{{ row.status }}</el-tag>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination v-if="visibleRows.length > pageSize" v-model:current-page="page"
      :total="visibleRows.length" :page-size="pageSize" layout="total, prev, pager, next" />
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { ElMessage } from 'element-plus'
import { DecisionSyncApi, type RegistrationCheck } from '@/api/decision'

const emit = defineEmits(['close'])
const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD')
const range = ref([yesterday, yesterday])
const loading = ref(false)
const failed = ref(false)
const checked = ref(false)
const keyword = ref('')
const onlyDiff = ref(false)
const rows = ref<RegistrationCheck[]>([])
function reset() {
  checked.value = false
  failed.value = false
  rows.value = []
}
watch(range, reset)
async function compare() {
  reset()
  const [start, end] = range.value || []
  if (!start || !end || dayjs(end).diff(start, 'day') > 30) {
    ElMessage.warning('请选择不超过 31 天的日期范围')
    return
  }
  loading.value = true
  try {
    rows.value = await DecisionSyncApi.compareRegistration(start, end)
    checked.value = true
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
const scoped = computed(() => rows.value.filter(r =>
  r.deptName.includes(keyword.value.trim()) || r.deptCode.includes(keyword.value.trim())))
const visibleRows = computed(() => onlyDiff.value ? scoped.value.filter(r => r.status !== '一致') : scoped.value)
const page = ref(1)
const pageSize = 50
watch(visibleRows, () => { page.value = 1 })
const pageRows = computed(() => visibleRows.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const totals = computed(() => scoped.value.reduce((acc, r) => {
  acc.his += r.hisCount ?? 0
  acc.platform += r.platformCount
  acc.invalid ||= r.invalid
  if (r.status !== '一致') acc.errors++
  return acc
}, { his: 0, platform: 0, invalid: false, errors: 0 }))
const emptyText = computed(() => {
  if (!checked.value) return failed.value ? '未取得对账结果' : '尚未对账'
  if (!rows.value.length) return '双方均无挂号记录，无法核对'
  return scoped.value.length ? '当前范围未发现异常' : '没有匹配的科室'
})
</script>

<style scoped>
.filters, .summary { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
.summary { font-variant-numeric: tabular-nums; }
.warn { color: var(--el-color-danger); }
</style>
