<template>
  <ContentWrap>
    <el-tabs v-model="activeTab" @tab-change="loadCurrent">
      <el-tab-pane label="告警中心" name="alert">
        <div class="toolbar">
          <el-radio-group v-model="status" @change="getList">
            <el-radio-button label="">全部</el-radio-button><el-radio-button label="OPEN">待确认</el-radio-button>
            <el-radio-button label="CONFIRMED">已确认</el-radio-button><el-radio-button label="PROCESSING">处理中</el-radio-button>
            <el-radio-button label="RESOLVED">待复核</el-radio-button><el-radio-button label="CLOSED">已关闭</el-radio-button>
          </el-radio-group>
          <el-select v-model="followUp" style="width:155px">
            <el-option label="全部督办事项" value="all" />
            <el-option label="待分派" value="unassigned" />
            <el-option label="今日到期" value="today" />
            <el-option label="已逾期" value="overdue" />
          </el-select>
          <el-checkbox v-model="targetOnly">只看目标预警</el-checkbox>
          <el-button :loading="loading" @click="getList">刷新</el-button>
        </div>
        <el-table v-loading="loading" :data="visibleAlerts" border>
          <el-table-column prop="title" label="告警事项" min-width="180" show-overflow-tooltip />
          <el-table-column label="指标" min-width="180"><template #default="{ row }">{{ metricLabel(row.metricId) }}</template></el-table-column>
          <el-table-column prop="dimensionCode" label="维度" width="120"><template #default="{ row }">{{ row.dimensionCode || '全院' }}</template></el-table-column>
          <el-table-column prop="actualValue" label="实际值" width="100" />
          <el-table-column prop="thresholdValue" label="阈值" width="100" />
          <el-table-column prop="dueDate" label="办理期限" width="120" />
          <el-table-column label="负责人" width="120"><template #default="{ row }">{{ row.ownerName || '未分配' }}</template></el-table-column>
          <el-table-column prop="severity" label="等级" width="90"><template #default="{ row }"><el-tag :type="severityType(row.severity)">{{ severityText(row.severity) }}</el-tag></template></el-table-column>
          <el-table-column prop="status" label="状态" width="100"><template #default="{ row }"><el-tag :type="statusType(row.status)">{{ statusText(row.status) }}</el-tag></template></el-table-column>
          <el-table-column prop="createTime" label="发现时间" width="170" :formatter="dateFormatter" />
          <el-table-column label="跟进提醒" width="128">
            <template #default="{ row }">
              <el-tag v-if="row.content?.startsWith('目标已停用')" type="info">目标已停用</el-tag>
              <el-tag v-else-if="row.content?.startsWith('指标已恢复')" type="success">指标已恢复</el-tag>
              <el-tag v-else-if="deadlineState(row) === 'overdue'" type="danger">{{ row.dueDate ? '办理逾期' : '超24小时未关闭' }}</el-tag>
              <el-tag v-else-if="deadlineState(row) === 'today'" type="warning">今日到期</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="250" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="showDetail(row)">详情</el-button>
              <el-button v-if="row.status === 'OPEN'" link type="primary" @click="openAction(row, 'CONFIRM')">确认</el-button>
              <el-button v-if="['OPEN','CONFIRMED','PROCESSING'].includes(row.status)" link type="warning" @click="openAction(row, 'ASSIGN')">分派</el-button>
              <el-button v-if="['CONFIRMED','PROCESSING'].includes(row.status)" link type="success" @click="openAction(row, 'RESOLVE')">提交处理</el-button>
              <el-button v-if="row.status === 'RESOLVED'" link type="danger" @click="openAction(row, 'VERIFY')">复核</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
      <el-tab-pane label="预警规则" name="rule">
        <div class="toolbar">
          <div class="rule-filter"><el-select v-model="ruleMetricId" filterable clearable placeholder="搜索指标名称或编码" class="metric-select" @change="getRules"><el-option v-for="item in metrics" :key="item.id" :label="metricLabel(item.id!)" :value="item.id!" /></el-select></div>
          <el-button type="primary" @click="openRuleDialog()">新增规则</el-button>
        </div>
        <el-table v-loading="ruleLoading" :data="rules" border>
          <el-table-column prop="ruleCode" label="规则编码" min-width="130" /><el-table-column prop="ruleName" label="规则名称" min-width="160" />
          <el-table-column label="指标" min-width="200"><template #default="{ row }">{{ metricLabel(row.metricId) }}</template></el-table-column>
          <el-table-column label="触发条件" min-width="140"><template #default="{ row }">{{ row.operatorType }} {{ row.thresholdValue }}</template></el-table-column>
          <el-table-column prop="dimensionType" label="维度范围" width="120"><template #default="{ row }">{{ row.dimensionType || '全部' }}</template></el-table-column>
          <el-table-column prop="severity" label="等级" width="90"><template #default="{ row }"><el-tag :type="severityType(row.severity)">{{ severityText(row.severity) }}</el-tag></template></el-table-column>
          <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag></template></el-table-column>
          <el-table-column label="操作" width="90"><template #default="{ row }"><el-button link type="primary" @click="openRuleDialog(row)">编辑</el-button></template></el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>

  <el-dialog v-model="actionVisible" :title="actionTitle" width="560px" destroy-on-close>
    <el-form label-width="90px">
      <el-form-item v-if="actionForm.action === 'ASSIGN'" label="负责人" required><el-select v-model="actionForm.ownerUserId" filterable class="!w-100%" placeholder="请选择负责人"><el-option v-for="user in users" :key="user.id" :label="`${user.nickname}（${user.username}）`" :value="user.id" /></el-select></el-form-item>
      <el-form-item v-if="actionForm.action === 'ASSIGN'" label="办理期限">
        <el-date-picker v-model="actionForm.dueDate" type="date" value-format="YYYY-MM-DD"
          :clearable="false" :disabled-date="disablePast" placeholder="默认自告警产生起24小时" />
      </el-form-item>
      <el-form-item v-if="actionForm.action === 'VERIFY'" label="复核结果" required><el-radio-group v-model="actionForm.verificationResult"><el-radio label="PASS">通过并关闭</el-radio><el-radio label="REJECT">退回继续处理</el-radio></el-radio-group></el-form-item>
      <el-form-item :label="actionForm.action === 'RESOLVE' ? '处理结果' : '备注'" :required="actionForm.action === 'RESOLVE'"><el-input v-model="actionForm.remark" type="textarea" :rows="4" placeholder="请填写处理说明或复核意见" /></el-form-item>
    </el-form>
    <template #footer><el-button @click="actionVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="submitAction">提交</el-button></template>
  </el-dialog>

  <el-drawer v-model="detailVisible" title="告警详情与处理记录" size="620px">
    <el-descriptions v-if="currentAlert" :column="2" border>
      <el-descriptions-item label="告警事项" :span="2">{{ currentAlert.title }}</el-descriptions-item><el-descriptions-item label="指标">{{ metricLabel(currentAlert.metricId) }}</el-descriptions-item><el-descriptions-item label="状态">{{ statusText(currentAlert.status) }}</el-descriptions-item>
      <el-descriptions-item label="实际值">{{ currentAlert.actualValue }}</el-descriptions-item><el-descriptions-item label="阈值">{{ currentAlert.thresholdValue }}</el-descriptions-item><el-descriptions-item label="负责人">{{ currentAlert.ownerName || '未分配' }}</el-descriptions-item><el-descriptions-item label="发现时间">{{ formatTime(currentAlert.createTime) }}</el-descriptions-item>
      <el-descriptions-item v-if="currentAlert.handlingResult" label="处理结果" :span="2">{{ currentAlert.handlingResult }}</el-descriptions-item>
      <el-descriptions-item label="最新监测" :span="2">{{ currentAlert.content }}</el-descriptions-item>
    </el-descriptions>
    <el-divider content-position="left">处理记录</el-divider>
    <el-empty v-if="!actions.length" description="暂无处理记录" />
    <el-timeline v-else><el-timeline-item v-for="item in actions" :key="item.id" :timestamp="formatTime(item.createTime)" placement="top"><div class="timeline-title">{{ actionText(item.actionType) }} · {{ item.operatorName || '系统' }}</div><div>{{ statusText(item.fromStatus) }} · {{ statusText(item.toStatus) }}</div><div v-if="item.ownerName">负责人：{{ item.ownerName }}</div><div v-if="item.actionRemark" class="timeline-remark">{{ item.actionRemark }}</div></el-timeline-item></el-timeline>
  </el-drawer>

  <el-dialog v-model="ruleDialogVisible" :title="ruleForm.id ? '编辑预警规则' : '新增预警规则'" width="620px" destroy-on-close>
    <el-form ref="ruleFormRef" :model="ruleForm" :rules="ruleRules" label-width="100px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="规则编码" prop="ruleCode"><el-input v-model="ruleForm.ruleCode" /></el-form-item></el-col><el-col :span="12"><el-form-item label="规则名称" prop="ruleName"><el-input v-model="ruleForm.ruleName" /></el-form-item></el-col></el-row>
      <el-form-item label="指标" prop="metricId"><el-select v-model="ruleForm.metricId" filterable class="!w-100%" placeholder="搜索指标名称或编码"><el-option v-for="item in metrics" :key="item.id" :label="metricLabel(item.id!)" :value="item.id!" /></el-select></el-form-item>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="比较符号" prop="operatorType"><el-select v-model="ruleForm.operatorType" class="!w-100%"><el-option v-for="item in operators" :key="item" :label="item" :value="item" /></el-select></el-form-item></el-col><el-col :span="12"><el-form-item label="阈值" prop="thresholdValue"><el-input-number v-model="ruleForm.thresholdValue" class="!w-100%" /></el-form-item></el-col></el-row>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="告警等级"><el-select v-model="ruleForm.severity" class="!w-100%"><el-option v-for="item in severities" :key="item" :label="severityText(item)" :value="item" /></el-select></el-form-item></el-col><el-col :span="12"><el-form-item label="维度类型"><el-input v-model="ruleForm.dimensionType" placeholder="如DEPT" /></el-form-item></el-col></el-row>
      <el-form-item label="状态"><el-radio-group v-model="ruleForm.status"><el-radio :value="1">启用</el-radio><el-radio :value="0">停用</el-radio></el-radio-group></el-form-item>
    </el-form>
    <template #footer><el-button @click="ruleDialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="saveRule">保存</el-button></template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from 'vue'
import dayjs from 'dayjs'
import type { FormInstance, FormRules } from 'element-plus'
import { dateFormatter } from '@/utils/formatTime'
import { getSimpleUserList, type UserVO } from '@/api/system/user'
import { DecisionAlertApi, DecisionMetricApi, type DecisionAlert, type DecisionAlertAction, type DecisionAlertActionRequest, type DecisionAlertRule, type DecisionMetric } from '@/api/decision'
defineOptions({ name: 'DecisionAlertCenter' })
const message = useMessage(); const activeTab = ref('alert'); const loading = ref(false); const ruleLoading = ref(false); const saving = ref(false)
const targetOnly = ref(false)
const followUp = ref('all')
const disablePast = (date: Date) => dayjs(date).isBefore(dayjs(), 'day')
const checkedTime = ref(dayjs())
function deadlineState(row: DecisionAlert) {
  if (row.status === 'CLOSED' || row.content?.startsWith('目标已停用') || row.content?.startsWith('指标已恢复')) return ''
  if (row.dueDate) {
    if (row.status !== 'PROCESSING') return ''
    const today = checkedTime.value.format('YYYY-MM-DD')
    return row.dueDate < today ? 'overdue' : row.dueDate === today ? 'today' : ''
  }
  return row.createTime && checkedTime.value.diff(dayjs(row.createTime), 'hour') >= 24 ? 'overdue' : ''
}
const status = ref(''); const ruleMetricId = ref<number>(); const list = ref<DecisionAlert[]>([]); const rules = ref<DecisionAlertRule[]>([]); const metrics = ref<DecisionMetric[]>([]); const users = ref<UserVO[]>([])
const visibleAlerts = computed(() => list.value.filter(row => {
  if (targetOnly.value && !row.targetId) return false
  if (followUp.value === 'all') return true
  if (followUp.value === 'unassigned') return !row.ownerUserId && ['OPEN','CONFIRMED','PROCESSING'].includes(row.status)
  return deadlineState(row) === followUp.value
}))
const actionVisible = ref(false); const detailVisible = ref(false); const ruleDialogVisible = ref(false); const currentAlert = ref<DecisionAlert>(); const actions = ref<DecisionAlertAction[]>([]); const ruleFormRef = ref<FormInstance>()
const operators = ['>', '>=', '<', '<=']; const severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const emptyRule = (): DecisionAlertRule => ({ ruleCode: '', ruleName: '', metricId: undefined as unknown as number, operatorType: '>', thresholdValue: 0, severity: 'MEDIUM', dimensionType: '', status: 1 })
const ruleForm = reactive<DecisionAlertRule>(emptyRule()); const actionForm = reactive<DecisionAlertActionRequest>({ id: 0, action: 'CONFIRM', remark: '' })
const ruleRules: FormRules = { ruleCode: [{ required: true, message: '请输入规则编码', trigger: 'blur' }], ruleName: [{ required: true, message: '请输入规则名称', trigger: 'blur' }], metricId: [{ required: true, message: '请选择指标', trigger: 'change' }], operatorType: [{ required: true, message: '请选择比较符号', trigger: 'change' }], thresholdValue: [{ required: true, message: '请输入阈值', trigger: 'change' }] }
const actionTitle = computed(() => ({ CONFIRM: '确认告警', ASSIGN: '分派负责人', RESOLVE: '提交处理结果', VERIFY: '复核处理结果' }[actionForm.action]))
const metricLabel = (id: number) => { const item = metrics.value.find(metric => metric.id === id); return item ? `${item.metricName}（${item.metricCode}）` : `指标 ${id}` }
const getList = async () => { loading.value = true; try { list.value = await DecisionAlertApi.getList(status.value || undefined); checkedTime.value = dayjs() } finally { loading.value = false } }
const getRules = async () => { ruleLoading.value = true; try { rules.value = await DecisionAlertApi.getRuleList(ruleMetricId.value) } finally { ruleLoading.value = false } }
const loadCurrent = () => activeTab.value === 'alert' ? getList() : getRules()
const openAction = (row: DecisionAlert, action: DecisionAlertActionRequest['action']) => { Object.assign(actionForm, { id: row.id, action, ownerUserId: row.ownerUserId, ownerName: row.ownerName, dueDate: action === 'ASSIGN' ? row.dueDate : undefined, remark: '', verificationResult: action === 'VERIFY' ? 'PASS' : undefined }); actionVisible.value = true }
const submitAction = async () => { if (actionForm.action === 'ASSIGN') { const user = users.value.find(item => item.id === actionForm.ownerUserId); if (!user) return message.warning('请选择负责人'); actionForm.ownerName = user.nickname } if (actionForm.action === 'RESOLVE' && !actionForm.remark?.trim()) return message.warning('请填写处理结果'); saving.value = true; try { await DecisionAlertApi.action({ ...actionForm }); message.success('操作成功'); actionVisible.value = false; await getList(); if (detailVisible.value) await showDetail({ id: actionForm.id } as DecisionAlert) } finally { saving.value = false } }
const showDetail = async (row: DecisionAlert) => { [currentAlert.value, actions.value] = await Promise.all([DecisionAlertApi.get(row.id), DecisionAlertApi.getActions(row.id)]); detailVisible.value = true }
const openRuleDialog = (row?: DecisionAlertRule) => { Object.assign(ruleForm, emptyRule(), row || {}); ruleDialogVisible.value = true }
const saveRule = async () => { if (!await ruleFormRef.value?.validate()) return; saving.value = true; try { ruleForm.id ? await DecisionAlertApi.updateRule(ruleForm) : await DecisionAlertApi.createRule(ruleForm); message.success('保存成功'); ruleDialogVisible.value = false; await getRules() } finally { saving.value = false } }
const formatTime = (value?: string) => value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '-'
const severityType = (v: string) => v === 'HIGH' || v === 'CRITICAL' ? 'danger' : v === 'MEDIUM' ? 'warning' : 'info'
const severityText = (v: string) => ({ LOW: '低', MEDIUM: '中', HIGH: '高', CRITICAL: '严重' }[v] || v)
const statusType = (v: string) => ({ OPEN: 'danger', CONFIRMED: 'warning', PROCESSING: 'primary', RESOLVED: 'warning', CLOSED: 'success' }[v] || 'info') as any
const statusText = (v?: string) => ({ OPEN: '待确认', CONFIRMED: '已确认', PROCESSING: '处理中', RESOLVED: '待复核', CLOSED: '已关闭' }[v || ''] || v || '未知')
const actionText = (v: string) => ({ DISABLE: '目标停用', UPDATE: '持续异常', RECOVER: '指标恢复', TRIGGER: '触发告警', CONFIRM: '确认告警', ASSIGN: '分派负责人', RESOLVE: '提交处理', VERIFY: '复核告警' }[v] || v)
Promise.all([DecisionMetricApi.getList().then(data => metrics.value = data), getSimpleUserList().then(data => users.value = data), getList()])
</script>

<style scoped lang="scss">
.toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}.rule-filter{display:flex;gap:12px}.metric-select{width:320px}.timeline-title{font-weight:600;margin-bottom:4px}.timeline-remark{margin-top:6px;color:var(--el-text-color-secondary);white-space:pre-wrap}
</style>
