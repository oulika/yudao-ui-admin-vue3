<template>
  <el-dialog :model-value="true" title="全院指标目标" width="min(1200px, 96vw)"
    append-to-body @update:model-value="emit('close')">
    <div class="target-tools">
      <el-radio-group v-model="mode">
        <el-radio-button label="year">年度</el-radio-button>
        <el-radio-button label="month">月度</el-radio-button>
      </el-radio-group>
      <el-date-picker v-if="mode === 'year'" v-model="year" type="year" value-format="YYYY" :clearable="false" />
      <el-date-picker v-else v-model="month" type="month" value-format="YYYY-MM" :clearable="false" />
      <el-checkbox v-model="warningsOnly">只看预警（{{ warningCount }}）</el-checkbox>
      <el-button :loading="loading" @click="load">刷新</el-button>
      <el-button v-hasPermi="['decision:target:write']" :loading="checking"
        :disabled="loading || !rows.length" @click="reconcile">同步到告警中心</el-button>
      <el-button v-hasPermi="['decision:target:write']" type="primary" @click="edit()">新增目标</el-button>
    </div>
    <el-alert v-if="failed" type="error" :closable="false" title="目标数据加载失败，请刷新重试" />
    <el-table v-else v-loading="loading" :data="filtered" border max-height="530"
      :empty-text="warningsOnly ? '本期无目标预警' : '本期尚未设置目标'">
      <el-table-column label="指标" min-width="175" fixed>
        <template #default="{ row }">{{ row.metricName || ('指标 #' + row.target.metricId) }}
          <div class="muted">{{ row.target.valueMode === 'SUM' ? '期内累计' : '最新值' }} · {{ row.unit || '无单位' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="目标值" width="125" align="right">
        <template #default="{ row }">{{ row.target.direction === 'MAX' ? '≤' : '≥' }} {{ row.target.targetValue }}</template>
      </el-table-column>
      <el-table-column label="数据截止" prop="asOf" width="118" />
      <el-table-column label="实际值" prop="actual" width="115" align="right" :formatter="numberText" />
      <el-table-column label="目标占比" prop="percent" width="112" sortable align="right">
        <template #default="{ row }">{{ row.percent == null ? '-' : row.percent + '%' }}</template>
      </el-table-column>
      <el-table-column label="计划值" prop="expected" width="110" align="right" :formatter="numberText" />
      <el-table-column label="实际减计划" prop="deviation" min-width="128" align="right" sortable :formatter="numberText" />
      <el-table-column label="进度状态" min-width="155">
        <template #default="{ row }">
          <el-tag :type="row.warning ? 'danger' : ['已达标', '进度正常'].includes(row.status) ? 'success' : 'info'">{{ row.status }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="80" fixed="right">
        <template #default="{ row }">
          <el-button v-hasPermi="['decision:target:write']" link type="primary" @click="edit(row.target)">编辑</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-dialog v-model="editing" :title="form.targetPeriod + (form.id ? ' 编辑目标' : ' 新增目标')"
      append-to-body width="min(510px, 94vw)" :close-on-click-modal="false">
      <el-form label-width="95px">
        <el-form-item label="指标" required>
          <el-select v-model="form.metricId" filterable :disabled="!!form.id" placeholder="搜索指标名称或编码">
            <el-option v-for="m in choices" :key="m.id" :value="m.id!" :label="m.metricName + ' (' + m.metricCode + ')'" />
          </el-select>
        </el-form-item>
        <el-form-item label="目标方向">
          <el-radio-group v-model="form.direction">
            <el-radio value="MIN">至少达到</el-radio><el-radio value="MAX">不超过</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="目标值" required>
          <el-input-number v-model="form.targetValue" :min="0.000001" :controls="false" />
          <span class="unit">{{ unit }}</span>
        </el-form-item>
        <el-form-item label="取值方式">
          <el-radio-group v-model="form.valueMode">
            <el-radio value="LATEST">最新值</el-radio><el-radio value="SUM">期内累计</el-radio>
          </el-radio-group>
          <div class="muted">{{ form.valueMode === 'SUM' ? '按已覆盖天数折算计划，仅适用于可累加的计数或求和指标。' : '按最近一期快照与目标比较，适用于比率、余额等指标。' }}</div>
        </el-form-item>
        <el-form-item label="启用"><el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editing=false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { ElMessage } from 'element-plus'
import type { DecisionMetric } from '@/api/decision'
import { targetApi, type MetricTarget, type TargetProgress } from '@/api/decision/targets'

const props = defineProps<{ metrics: DecisionMetric[] }>()
const emit = defineEmits(['close'])
const mode = ref('year')
const year = ref(dayjs().format('YYYY'))
const month = ref(dayjs().format('YYYY-MM'))
const period = computed(() => mode.value === 'year' ? year.value : month.value)
const loading = ref(false)
const saving = ref(false)
const checking = ref(false)
async function reconcile() {
  const selected = period.value
  checking.value = true
  try {
    const count = await targetApi.reconcile(selected)
    ElMessage.success(selected + ' 全部目标核对完成，新增告警 ' + count + ' 条')
    await load()
  } finally {
    checking.value = false
  }
}
const failed = ref(false)
const editing = ref(false)
const warningsOnly = ref(false)
const rows = ref<TargetProgress[]>([])
const warningCount = computed(() => rows.value.filter(r => r.warning).length)
const filtered = computed(() => rows.value.filter(r => !warningsOnly.value || r.warning))
const defaults = (): MetricTarget => ({ targetPeriod: period.value, direction: 'MIN', valueMode: 'LATEST', enabled: 1 })
const form = ref<MetricTarget>(defaults())
const choices = computed(() => props.metrics.filter(m => m.id === form.value.metricId ||
  (m.status === 1 && !rows.value.some(r => r.target.metricId === m.id))))
const unit = computed(() => props.metrics.find(m => m.id === form.value.metricId)?.unit)
const numberText = (_row: unknown, _column: unknown, value?: number) => value == null ? '-' : String(value)
let generation = 0
async function load() {
  const token = ++generation
  loading.value = true
  failed.value = false
  rows.value = []
  try {
    const list = await targetApi.list(period.value)
    if (token === generation) rows.value = list
  } catch {
    if (token === generation) failed.value = true
  } finally {
    if (token === generation) loading.value = false
  }
}
watch(period, () => { warningsOnly.value = false; load() }, { immediate: true })
function edit(target?: MetricTarget) {
  form.value = target ? { ...target } : defaults()
  editing.value = true
}
async function save() {
  if (!form.value.metricId || !form.value.targetValue) return ElMessage.warning('请选择指标并填写正数目标值')
  saving.value = true
  try {
    const { id, metricId, targetPeriod, targetValue, direction, valueMode, enabled } = form.value
    await targetApi.save({ id, metricId, targetPeriod, targetValue, direction, valueMode, enabled })
    editing.value = false
    warningsOnly.value = false
    ElMessage.success('目标已保存')
    await load()
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.target-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 16px; }
.muted { color: var(--el-text-color-secondary); font-size: 12px; line-height: 20px; }
.unit { margin-left: 10px; }
</style>
