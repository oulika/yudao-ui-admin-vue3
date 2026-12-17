<template>
  <el-button @click="visible = true">数据健康</el-button>
  <el-drawer v-model="visible" title="数据健康中心" size="min(920px, 100%)" @open="refresh">
    <div class="tools">
      <span>截至今日 · {{ issues }} 项需关注</span>
      <el-switch v-model="onlyIssues" active-text="仅看异常" />
      <el-button :loading="loading" @click="refresh">刷新</el-button>
    </div>
    <el-tabs v-model="tab" @tab-change="refresh">
      <el-tab-pane label="指标时效" name="metrics" />
      <el-tab-pane v-if="checkPermi(['decision:data-source:query'])" label="同步任务" name="tasks" />
    </el-tabs>
    <el-alert v-if="failed" title="状态读取失败，请重新刷新" type="error" :closable="false" />
    <el-table v-else v-loading="loading" :data="filtered" border
      :empty-text="onlyIssues && rows.length ? '暂无异常' : '暂无启用项'">
      <el-table-column prop="name" :label="tab === 'metrics' ? '指标' : '同步任务'" min-width="160" />
      <el-table-column label="状态" width="124">
        <template #default="{ row }">
          <el-tag :type="row.issue ? 'warning' : 'success'">{{ row.label }}</el-tag>
        </template>
      </el-table-column>
      <template v-if="tab === 'metrics'">
        <el-table-column prop="periodEnd" label="最新统计截止日" width="140" />
        <el-table-column prop="updated" label="快照生成时间" min-width="178" />
      </template>
      <template v-else>
        <el-table-column prop="checkNotice" label="最近对账提示" min-width="230" show-overflow-tooltip />
        <el-table-column prop="created" label="最近任务创建时间" width="178" />
        <el-table-column prop="finished" label="完成时间" width="178" />
        <el-table-column prop="rejected" label="失败行" width="80" />
        <el-table-column prop="retries" label="重试" width="68" />
        <el-table-column label="下次调度" width="178">
          <template #default="{ row }">{{ row.scheduled ? row.nextRun || '未安排' : '手动' }}</template>
        </el-table-column>
      </template>
    </el-table>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import dayjs from 'dayjs'
import request from '@/config/axios'
import { checkPermi } from '@/utils/permission'

const props = defineProps<{ isStale: (date: string, period: string, end: string) => boolean }>()
const visible = ref(false), loading = ref(false), failed = ref(false), onlyIssues = ref(false)
const tab = ref('metrics')
interface HealthRow {
  checkNotice?: string
  name: string
  status?: string
  period?: string
  periodEnd?: string
  rejected?: number
  scheduled?: number
  nextRun?: string
}
const rows = ref<(HealthRow & { label: string; issue: boolean })[]>([])
const issues = computed(() => rows.value.filter(row => row.issue).length)
const filtered = computed(() => onlyIssues.value ? rows.value.filter(row => row.issue) : rows.value)
const labels: Record<string, string> = {
  SUCCESS: '成功', FAILED: '失败', PARTIAL: '部分失败', RUNNING: '执行中', PENDING: '待执行'
}
function status(row: HealthRow) {
  if (tab.value === 'metrics') {
    if (!row.periodEnd) return '无快照'
    if (row.status !== 'NORMAL') return '数据缺失'
    return props.isStale(row.periodEnd, row.period || 'DAY', dayjs().format('YYYY-MM-DD')) ? '待更新' : '正常'
  }
  if (row.status === 'FAILED') return '失败'
  if (row.checkNotice) return '成功，待核'
  if (row.rejected) return '部分失败'
  if (row.scheduled && (!row.nextRun || dayjs(row.nextRun).isBefore(dayjs().subtract(5, 'minute')))) return '调度异常'
  return row.status ? labels[row.status] || row.status : '未执行'
}
let sequence = 0
async function refresh() {
  const current = ++sequence
  loading.value = true
  failed.value = false
  rows.value = []
  try {
    const data: HealthRow[] = await request.get({ url: '/decision/dashboard/health/' + tab.value })
    if (current !== sequence) return
    rows.value = data.map(row => {
      const label = status(row)
      return { ...row, label, issue: !['正常', '成功', '执行中', '待执行'].includes(label) }
    }).sort((a, b) => Number(b.issue) - Number(a.issue))
  } catch {
    if (current === sequence) failed.value = true
  } finally {
    if (current === sequence) loading.value = false
  }
}
</script>
<style scoped>
.tools { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.tools span { margin-right: auto; }
</style>
