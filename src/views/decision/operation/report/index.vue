<template>
  <ContentWrap title="运营报表">
    <div class="toolbar">
      <el-radio-group v-model="reportType" :disabled="generating" @change="load">
        <el-radio-button label="">全部</el-radio-button>
        <el-radio-button v-for="(name, key) in types" :key="key" :label="key">{{ name }}</el-radio-button>
      </el-radio-group>
      <div class="actions">
        <el-button :loading="loading" @click="load">刷新</el-button>
        <el-button :loading="exporting" @click="exportExcel">导出清单</el-button>
        <template v-if="!reportType || reportType === 'DAILY'">
          <el-date-picker v-hasPermi="['decision:report:daily']" v-model="date" type="date"
            value-format="YYYY-MM-DD" :clearable="false" :disabled-date="disableDate" :disabled="generating" />
          <el-button v-hasPermi="['decision:report:daily']" type="primary" :loading="generating" @click="generate">生成日报</el-button>
        </template>
        <el-button v-else type="primary" :loading="generating" @click="generate">生成{{ types[reportType] }}</el-button>
      </div>
    </div>
    <el-table v-loading="loading" :data="list" border empty-text="暂无运营报表">
      <el-table-column label="类型" width="80">
        <template #default="{ row }">{{ types[row.reportType] }}</template>
      </el-table-column>
      <el-table-column prop="reportPeriod" label="报表周期" width="125" />
      <el-table-column label="统计区间" min-width="208">
        <template #default="{ row }">
          {{ formatDate(row.periodStartDate, 'YYYY-MM-DD') }}
          <span v-if="row.reportType !== 'DAILY'">至 {{ formatDate(row.periodEndDate, 'YYYY-MM-DD') }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="metricCount" label="指标数" width="80" />
      <el-table-column prop="snapshotCount" label="快照数" width="80" />
      <el-table-column prop="openAlertCount" label="生成时未关闭告警" width="145" />
      <el-table-column label="状态" width="96">
        <template #default="{ row }">
          <el-tag v-if="row.status === 'INCOMPLETE'" type="warning">有缺数</el-tag>
          <el-tag v-else type="success">已生成</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="generatedTime" label="生成时间" min-width="178" :formatter="dateFormatter" />
      <el-table-column label="OA 推送" min-width="160">
        <template #default="{ row }">
          <template v-if="row.reportType === 'DAILY'">
            <el-tooltip :content="row.oaNote || '未发送'" placement="top">
              <el-tag :type="oaTag(row.oaStatus)">{{ oaLabels[row.oaStatus] || '未发送' }}</el-tag>
            </el-tooltip>
            <div v-if="row.oaTime">{{ formatDate(row.oaTime) }}</div>
          </template>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="198" fixed="right">
        <template #default="{ row }">
          <el-button v-if="row.reportType === 'DAILY'" link type="primary" @click="show(row)">查看日报</el-button>
          <template v-if="row.reportType === 'DAILY'">
            <el-button v-if="canVerify(row)" v-hasPermi="['decision:report:push']" link type="warning"
              @click="pending = row">核实回执</el-button>
            <el-button v-else-if="row.status === 'GENERATED' && sendable.includes(row.oaStatus)"
              v-hasPermi="['decision:report:push']" link type="primary" :loading="busy === row.id"
              @click="push(row)">{{ row.oaStatus === 'READY' ? '推送 OA' : '重试推送' }}</el-button>
          </template>
        </template>
      </el-table-column>
    </el-table>
  </ContentWrap>
  <el-dialog v-if="pending" :model-value="true" title="核实 OA 接收情况" width="min(480px, 94vw)"
    @update:model-value="pending = undefined">
    请核实 OA 群是否收到 {{ pending.reportPeriod }} 的运营日报。标记为未收到后可手动重试，不会自动重发。
    <template #footer>
      <el-button :disabled="!!busy" @click="pending=undefined">取消</el-button>
      <el-button :disabled="!!busy" @click="verify(false)">未收到</el-button>
      <el-button :disabled="!!busy" type="primary" @click="verify(true)">已收到</el-button>
    </template>
  </el-dialog>
  <el-dialog v-model="visible" :title="(current?.reportPeriod || '') + ' 每日运营简报'" width="min(1160px, 96vw)">
    <div class="toolbar">
      <span>{{ current?.remark }} · 生成时未关闭告警 {{ current?.openAlertCount }} 条</span>
      <el-button :loading="exporting" @click="exportBrief">导出日报</el-button>
    </div>
    <el-alert v-if="error" :closable="false" type="error" title="日报明细读取失败，请重新打开" />
    <el-table v-else v-loading="detailLoading" :data="rows" border max-height="510">
      <el-table-column prop="name" label="指标" min-width="165" fixed />
      <el-table-column prop="unit" label="单位" width="66" />
      <el-table-column prop="value" label="当日" min-width="92" align="right">
        <template #default="{row}">{{ row.value ?? '缺数' }}</template>
      </el-table-column>
      <el-table-column prop="prior" label="前日" min-width="92" align="right" />
      <el-table-column prop="change" label="较前日" min-width="116" />
      <el-table-column prop="lastWeek" label="上周同日" min-width="102" align="right" />
      <el-table-column prop="weekChange" label="较上周同日" min-width="122" />
      <el-table-column prop="analysis" label="科室变动（较前日）" min-width="235" />
    </el-table>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import dayjs from 'dayjs'
import { dateFormatter, formatDate } from '@/utils/formatTime'
import download from '@/utils/download'
import { DecisionOperationReportApi as api, type DecisionOperationReport, type DailyBriefRow } from '@/api/decision'

defineOptions({ name: 'DecisionOperationReport' })
const message = useMessage()
const types: Record<string, string> = { DAILY: '日报', WEEKLY: '周报', MONTHLY: '月报' }
const reportType = ref('')
const list = ref<DecisionOperationReport[]>([])
const date = ref(dayjs().subtract(1, 'day').format('YYYY-MM-DD'))
const disableDate = (d: Date) => !dayjs(d).isBefore(dayjs(), 'day')
const loading = ref(false)
const generating = ref(false)
const exporting = ref(false)
const visible = ref(false)
const current = ref<DecisionOperationReport>()
const rows = ref<DailyBriefRow[]>([])
const detailLoading = ref(false)
const error = ref(false)
let requestId = 0
const busy = ref<number>()
const pending = ref<DecisionOperationReport>()
const sendable = ['READY', 'FAILED', 'AUTH_FAILED', 'CONFIG_ERROR']
const oaLabels: Record<string, string> = {
  READY: '未发送', SENT: '已接收', SENDING: '发送中', FAILED: '发送失败',
  AUTH_FAILED: '认证失败', UNKNOWN: '待核实', CONFIG_ERROR: '配置不完整'
}
const oaTag = (status: string) => status === 'SENT' ? 'success' : status === 'READY' ? 'info' : 'warning'
const canVerify = (row: DecisionOperationReport) => row.oaStatus === 'UNKNOWN' ||
  (row.oaStatus === 'SENDING' && row.oaTime && dayjs().diff(dayjs(formatDate(row.oaTime)), 'minute') >= 5)

async function push(row: DecisionOperationReport) {
  if (busy.value) return
  await message.confirm('确认将 ' + row.reportPeriod + ' 日报的全院指标摘要发送至配置的 OA 群？')
  busy.value = row.id
  try {
    const result = await api.pushDaily(row.id)
    message.info(result)
  } finally {
    busy.value = undefined
    await load()
  }
}

async function verify(received: boolean) {
  if (!pending.value || busy.value) return
  busy.value = pending.value.id
  try {
    await api.verifyDaily(pending.value.id, received)
    pending.value = undefined
    await load()
  } finally {
    busy.value = undefined
  }
}

async function load() {
  const id = ++requestId
  loading.value = true
  try {
    const data = await api.getList(reportType.value || undefined)
    if (id === requestId) list.value = data
  } finally {
    if (id === requestId) loading.value = false
  }
}

async function show(row: DecisionOperationReport) {
  current.value = row
  visible.value = true
  detailLoading.value = true
  rows.value = []
  error.value = false
  try {
    const result = await api.brief(row.id)
    if (current.value.id === row.id) rows.value = result
  } catch {
    if (current.value.id === row.id) error.value = true
  } finally {
    if (current.value.id === row.id) detailLoading.value = false
  }
}

async function generate() {
  const daily = !reportType.value || reportType.value === 'DAILY'
  if (daily && list.value.some(r => r.reportType === 'DAILY' && r.reportPeriod === date.value)) {
    await message.confirm('将按最新快照覆盖 ' + date.value + ' 的日报，确认重新生成？')
  }
  generating.value = true
  try {
    const id = daily ? await api.generateDaily(date.value) : await api.generate(reportType.value)
    message.success('报表已生成')
    await load()
    const report = list.value.find(r => r.id === id)
    if (daily && report) await show(report)
  } finally {
    generating.value = false
  }
}

async function exportExcel() {
  exporting.value = true
  try {
    download.excel(await api.exportExcel(reportType.value || undefined), '运营报表清单.xlsx')
  } finally {
    exporting.value = false
  }
}

async function exportBrief() {
  const row = current.value
  if (!row) return
  exporting.value = true
  try {
    download.excel(await api.exportBrief(row.id), row.reportPeriod + '每日运营简报.xlsx')
  } finally {
    exporting.value = false
  }
}
load()
</script>

<style scoped>
.toolbar, .actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.toolbar { justify-content: space-between; margin-bottom: 16px; }
.actions :deep(.el-date-editor) { width: 155px; }
</style>
