<template>
  <ContentWrap>
    <template #header>{{ L.title }}</template>
    <div class="toolbar">
      <el-radio-group v-model="status" @change="load">
        <el-radio-button label="">{{ L.all }}</el-radio-button>
        <el-radio-button label="UNREAD">{{ L.unread }}</el-radio-button>
        <el-radio-button label="READ">{{ L.read }}</el-radio-button>
      </el-radio-group>
      <div class="toolbar-actions">
        <el-tag type="danger">{{ L.unreadCount }} {{ unreadCount }}</el-tag>
        <el-button :loading="loading" @click="load">{{ L.refresh }}</el-button>
        <el-button type="primary" :loading="refreshing" @click="refreshMessages">{{ L.generate }}</el-button>
      </div>
    </div>
    <el-alert :title="L.help" type="info" :closable="false" class="!mb-16px" />
    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="title" :label="L.message" min-width="200" show-overflow-tooltip />
      <el-table-column prop="content" :label="L.content" min-width="260" show-overflow-tooltip />
      <el-table-column :label="L.source" width="130"><template #default="{ row }">{{ sourceText(row.businessType) }}</template></el-table-column>
      <el-table-column :label="L.severity" width="105"><template #default="{ row }"><el-tag :type="severityType(row.severity)">{{ row.severity || '-' }}</el-tag></template></el-table-column>
      <el-table-column :label="L.status" width="100"><template #default="{ row }"><el-tag :type="row.status === 'UNREAD' ? 'danger' : 'success'">{{ row.status === 'UNREAD' ? L.unread : L.read }}</el-tag></template></el-table-column>
      <el-table-column prop="createTime" :label="L.createdTime" min-width="170" :formatter="dateFormatter" />
      <el-table-column prop="readTime" :label="L.readTime" min-width="170" :formatter="dateFormatter" />
      <el-table-column :label="L.action" width="100" fixed="right"><template #default="{ row }"><el-button v-if="row.status === 'UNREAD'" link type="primary" @click="markRead(row)">{{ L.markRead }}</el-button><span v-else>-</span></template></el-table-column>
    </el-table>
  </ContentWrap>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { dateFormatter } from '@/utils/formatTime'
import { DecisionMessageApi, type DecisionMessage } from '@/api/decision'

defineOptions({ name: 'DecisionMessage' })

const L = {
  title: '\u6d88\u606f\u4e2d\u5fc3', all: '\u5168\u90e8', unread: '\u672a\u8bfb', read: '\u5df2\u8bfb', unreadCount: '\u672a\u8bfb\u6d88\u606f', refresh: '\u5237\u65b0', generate: '\u751f\u6210\u63d0\u9192',
  help: '\u6839\u636e\u672a\u5173\u95ed\u7684\u8fd0\u8425\u9884\u8b66\u4e0e\u533b\u7597\u8d28\u91cf\u4e8b\u4ef6\u751f\u6210\u5f85\u529e\u6d88\u606f\uff0c\u540c\u4e00\u4e1a\u52a1\u53ea\u4f1a\u751f\u6210\u4e00\u6761\u6d88\u606f\u3002',
  message: '\u6d88\u606f\u6807\u9898', content: '\u5185\u5bb9', source: '\u6765\u6e90', severity: '\u7b49\u7ea7', status: '\u72b6\u6001', createdTime: '\u521b\u5efa\u65f6\u95f4', readTime: '\u9605\u8bfb\u65f6\u95f4', action: '\u64cd\u4f5c', markRead: '\u6807\u8bb0\u5df2\u8bfb',
  generated: '\u5df2\u751f\u6210', refreshed: '\u5217\u8868\u5df2\u5237\u65b0', marked: '\u5df2\u6807\u8bb0\u5df2\u8bfb', alert: '\u8fd0\u8425\u9884\u8b66', quality: '\u8d28\u91cf\u4e8b\u4ef6'
}
const message = useMessage()
const status = ref('')
const list = ref<DecisionMessage[]>([])
const unreadCount = ref(0)
const loading = ref(false)
const refreshing = ref(false)

const load = async () => {
  loading.value = true
  try {
    const [items, count] = await Promise.all([DecisionMessageApi.getList(status.value || undefined), DecisionMessageApi.getUnreadCount()])
    list.value = items
    unreadCount.value = count
  } finally { loading.value = false }
}
const refreshMessages = async () => {
  refreshing.value = true
  try {
    const count = await DecisionMessageApi.refresh()
    message.success(`${L.generated} ${count} ${L.message}`)
    await load()
  } finally { refreshing.value = false }
}
const markRead = async (row: DecisionMessage) => {
  await DecisionMessageApi.markRead(row.id)
  message.success(L.marked)
  await load()
}
const sourceLabels: Record<string, string> = {
  DAILY_BRIEF: '运营日报', ALERT: L.alert, QUALITY_EVENT: L.quality,
  SYNC_CHECK: 'HIS 对账待核', SYNC_EXECUTION: '同步失败', SYNC_PARTIAL: '同步部分成功'
}
const sourceText = (value: string) => value?.startsWith('ALERT_DUE_') ? '办理逾期' : sourceLabels[value] || value
const severityType = (value?: string) => value === 'CRITICAL' || value === 'HIGH' ? 'danger' : value === 'MEDIUM' ? 'warning' : 'info'

load()
</script>

<style scoped lang="scss">
.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.toolbar-actions { display: flex; align-items: center; gap: 8px; }
</style>
