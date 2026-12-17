<template>
  <el-dialog :model-value="true" :title="deptName + ' · 科室运营画像'" width="min(1160px, 96vw)"
    append-to-body @update:model-value="emit('close')">
    <div class="profile-bar">
      <span>{{ range[0] }} 至 {{ range[1] }}</span>
      <el-radio-group v-model="filter" :disabled="loading">
        <el-radio-button label="all">有快照 {{ matching.length }}</el-radio-button>
        <el-radio-button label="flat">持平 {{ counts.flat }}</el-radio-button>
        <el-radio-button label="up">上升 {{ counts.up }}</el-radio-button>
        <el-radio-button label="down">下降 {{ counts.down }}</el-radio-button>
        <el-radio-button label="missing">无法比较 {{ counts.missing }}</el-radio-button>
      </el-radio-group>
      <el-input v-model="keyword" placeholder="指标名称或编码" clearable style="width: 190px" />
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table v-else v-loading="loading" :data="visibleRows" border max-height="520"
      :empty-text="rows.length ? '没有符合条件的指标' : '所选范围内没有科室指标快照'">
      <el-table-column prop="domain" label="领域" width="95" sortable />
      <el-table-column label="指标名称" min-width="165">
        <template #default="{row}">
          <el-button link type="primary" @click="emit('select', row.id)">{{ row.name }}</el-button>
        </template>
      </el-table-column>
      <el-table-column prop="end" label="最新统计期" min-width="148" sortable>
        <template #default="{row}">
          {{ row.start }}<template v-if="row.end !== row.start"><br />至 {{ row.end }}</template>
        </template>
      </el-table-column>
      <el-table-column label="本期值" min-width="125" align="right">
        <template #default="{row}">{{ row.value }} {{ row.unit }}</template>
      </el-table-column>
      <el-table-column v-for="col in columns" :key="col.key" :label="col.label" min-width="178">
        <template #default="{row}">
          <template v-if="row[col.key]">
            <span>{{ row[col.key].reason || row[col.key].rate }}</span>
            <div class="base">{{ row[col.key].end }} · {{ row[col.key].base ?? '无可比值' }}</div>
          </template>
          <span v-else>{{ row.valid ? '不适用' : '本期缺数' }}</span>
        </template>
      </el-table-column>
    </el-table>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { DecisionDepartmentAnalysisApi, type DecisionMetric } from '@/api/decision'
import { profileRows } from './profile'

const props = defineProps<{
  deptCode: string
  deptName: string
  range: [string, string]
  metrics: DecisionMetric[]
}>()
const emit = defineEmits<{ (e: 'select', id: number): void; (e: 'close'): void }>()
const loading = ref(true)
const error = ref('')
const filter = ref('all')
const keyword = ref('')
const columns = [{ key: 'prior', label: '环比 / 上期值' }, { key: 'year', label: '同比 / 同期值' }]
const rows = ref<ReturnType<typeof profileRows>>([])
const matching = computed(() => rows.value.filter(row =>
  (row.name + ' ' + row.code).toLowerCase().includes(keyword.value.trim().toLowerCase())))
const counts = computed(() => ({
  flat: matching.value.filter(r => r.direction === 'flat').length,
  up: matching.value.filter(r => r.direction === 'up').length,
  down: matching.value.filter(r => r.direction === 'down').length,
  missing: matching.value.filter(r => r.direction === 'missing').length
}))
const visibleRows = computed(() => matching.value.filter(r => filter.value === 'all' || filter.value === r.direction))
onMounted(async () => {
  try {
    const data = await DecisionDepartmentAnalysisApi.profile(props.deptCode, props.range[0], props.range[1])
    rows.value = profileRows(props.metrics, data)
  } catch (e: any) {
    error.value = e?.msg || e?.message || '科室画像加载失败'
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.profile-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; margin-bottom: 16px; }
.base { color: var(--el-text-color-secondary); font-size: 12px; }
</style>
