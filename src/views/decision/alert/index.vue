<template>
  <ContentWrap>
    <el-tabs v-model="activeTab" @tab-change="loadCurrent">
      <el-tab-pane label="????" name="alert">
        <div class="toolbar">
          <el-radio-group v-model="status" @change="getList">
            <el-radio-button label="">??</el-radio-button><el-radio-button label="OPEN">???</el-radio-button>
            <el-radio-button label="CONFIRMED">???</el-radio-button><el-radio-button label="PROCESSING">???</el-radio-button>
            <el-radio-button label="RESOLVED">???</el-radio-button><el-radio-button label="CLOSED">???</el-radio-button>
          </el-radio-group>
          <el-button :loading="loading" @click="getList">??</el-button>
        </div>
        <el-table v-loading="loading" :data="list" border>
          <el-table-column prop="title" label="????" min-width="180" show-overflow-tooltip />
          <el-table-column label="??" min-width="180"><template #default="{ row }">{{ metricLabel(row.metricId) }}</template></el-table-column>
          <el-table-column prop="dimensionCode" label="??" width="120"><template #default="{ row }">{{ row.dimensionCode || '??' }}</template></el-table-column>
          <el-table-column prop="actualValue" label="???" width="100" />
          <el-table-column prop="thresholdValue" label="??" width="100" />
          <el-table-column label="???" width="120"><template #default="{ row }">{{ row.ownerName || '???' }}</template></el-table-column>
          <el-table-column prop="severity" label="??" width="90"><template #default="{ row }"><el-tag :type="severityType(row.severity)">{{ severityText(row.severity) }}</el-tag></template></el-table-column>
          <el-table-column prop="status" label="??" width="100"><template #default="{ row }"><el-tag :type="statusType(row.status)">{{ statusText(row.status) }}</el-tag></template></el-table-column>
          <el-table-column prop="createTime" label="????" width="170" :formatter="dateFormatter" />
          <el-table-column label="??" width="250" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="showDetail(row)">??</el-button>
              <el-button v-if="row.status === 'OPEN'" link type="primary" @click="openAction(row, 'CONFIRM')">??</el-button>
              <el-button v-if="['OPEN','CONFIRMED','PROCESSING'].includes(row.status)" link type="warning" @click="openAction(row, 'ASSIGN')">??</el-button>
              <el-button v-if="['CONFIRMED','PROCESSING'].includes(row.status)" link type="success" @click="openAction(row, 'RESOLVE')">????</el-button>
              <el-button v-if="row.status === 'RESOLVED'" link type="danger" @click="openAction(row, 'VERIFY')">??</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
      <el-tab-pane label="????" name="rule">
        <div class="toolbar">
          <div class="rule-filter"><el-select v-model="ruleMetricId" filterable clearable placeholder="??????????" class="metric-select" @change="getRules"><el-option v-for="item in metrics" :key="item.id" :label="metricLabel(item.id!)" :value="item.id!" /></el-select></div>
          <el-button type="primary" @click="openRuleDialog()">????</el-button>
        </div>
        <el-table v-loading="ruleLoading" :data="rules" border>
          <el-table-column prop="ruleCode" label="????" min-width="130" /><el-table-column prop="ruleName" label="????" min-width="160" />
          <el-table-column label="??" min-width="200"><template #default="{ row }">{{ metricLabel(row.metricId) }}</template></el-table-column>
          <el-table-column label="????" min-width="140"><template #default="{ row }">{{ row.operatorType }} {{ row.thresholdValue }}</template></el-table-column>
          <el-table-column prop="dimensionType" label="????" width="120"><template #default="{ row }">{{ row.dimensionType || '??' }}</template></el-table-column>
          <el-table-column prop="severity" label="??" width="90"><template #default="{ row }"><el-tag :type="severityType(row.severity)">{{ severityText(row.severity) }}</el-tag></template></el-table-column>
          <el-table-column label="??" width="90"><template #default="{ row }"><el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '??' : '??' }}</el-tag></template></el-table-column>
          <el-table-column label="??" width="90"><template #default="{ row }"><el-button link type="primary" @click="openRuleDialog(row)">??</el-button></template></el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>

  <el-dialog v-model="actionVisible" :title="actionTitle" width="560px" destroy-on-close>
    <el-form label-width="90px">
      <el-form-item v-if="actionForm.action === 'ASSIGN'" label="???" required><el-select v-model="actionForm.ownerUserId" filterable class="!w-100%" placeholder="???????"><el-option v-for="user in users" :key="user.id" :label="`${user.nickname}?${user.username}?`" :value="user.id" /></el-select></el-form-item>
      <el-form-item v-if="actionForm.action === 'VERIFY'" label="????" required><el-radio-group v-model="actionForm.verificationResult"><el-radio label="PASS">???????</el-radio><el-radio label="REJECT">????????</el-radio></el-radio-group></el-form-item>
      <el-form-item :label="actionForm.action === 'RESOLVE' ? '????' : '??'" :required="actionForm.action === 'RESOLVE'"><el-input v-model="actionForm.remark" type="textarea" :rows="4" placeholder="????????????????" /></el-form-item>
    </el-form>
    <template #footer><el-button @click="actionVisible = false">??</el-button><el-button type="primary" :loading="saving" @click="submitAction">??</el-button></template>
  </el-dialog>

  <el-drawer v-model="detailVisible" title="??????????" size="620px">
    <el-descriptions v-if="currentAlert" :column="2" border>
      <el-descriptions-item label="????" :span="2">{{ currentAlert.title }}</el-descriptions-item><el-descriptions-item label="??">{{ metricLabel(currentAlert.metricId) }}</el-descriptions-item><el-descriptions-item label="??">{{ statusText(currentAlert.status) }}</el-descriptions-item>
      <el-descriptions-item label="???">{{ currentAlert.actualValue }}</el-descriptions-item><el-descriptions-item label="??">{{ currentAlert.thresholdValue }}</el-descriptions-item><el-descriptions-item label="???">{{ currentAlert.ownerName || '???' }}</el-descriptions-item><el-descriptions-item label="????">{{ formatTime(currentAlert.createTime) }}</el-descriptions-item>
      <el-descriptions-item v-if="currentAlert.handlingResult" label="????" :span="2">{{ currentAlert.handlingResult }}</el-descriptions-item>
    </el-descriptions>
    <el-divider content-position="left">????</el-divider>
    <el-empty v-if="!actions.length" description="??????" />
    <el-timeline v-else><el-timeline-item v-for="item in actions" :key="item.id" :timestamp="formatTime(item.createTime)" placement="top"><div class="timeline-title">{{ actionText(item.actionType) }} ? {{ item.operatorName || '??' }}</div><div>{{ statusText(item.fromStatus) }} ? {{ statusText(item.toStatus) }}</div><div v-if="item.ownerName">????{{ item.ownerName }}</div><div v-if="item.actionRemark" class="timeline-remark">{{ item.actionRemark }}</div></el-timeline-item></el-timeline>
  </el-drawer>

  <el-dialog v-model="ruleDialogVisible" :title="ruleForm.id ? '??????' : '??????'" width="620px" destroy-on-close>
    <el-form ref="ruleFormRef" :model="ruleForm" :rules="ruleRules" label-width="100px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="????" prop="ruleCode"><el-input v-model="ruleForm.ruleCode" /></el-form-item></el-col><el-col :span="12"><el-form-item label="????" prop="ruleName"><el-input v-model="ruleForm.ruleName" /></el-form-item></el-col></el-row>
      <el-form-item label="??" prop="metricId"><el-select v-model="ruleForm.metricId" filterable class="!w-100%" placeholder="???????????"><el-option v-for="item in metrics" :key="item.id" :label="metricLabel(item.id!)" :value="item.id!" /></el-select></el-form-item>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="????" prop="operatorType"><el-select v-model="ruleForm.operatorType" class="!w-100%"><el-option v-for="item in operators" :key="item" :label="item" :value="item" /></el-select></el-form-item></el-col><el-col :span="12"><el-form-item label="??" prop="thresholdValue"><el-input-number v-model="ruleForm.thresholdValue" class="!w-100%" /></el-form-item></el-col></el-row>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="????"><el-select v-model="ruleForm.severity" class="!w-100%"><el-option v-for="item in severities" :key="item" :label="severityText(item)" :value="item" /></el-select></el-form-item></el-col><el-col :span="12"><el-form-item label="????"><el-input v-model="ruleForm.dimensionType" placeholder="??????" /></el-form-item></el-col></el-row>
      <el-form-item label="??"><el-radio-group v-model="ruleForm.status"><el-radio :value="1">??</el-radio><el-radio :value="0">??</el-radio></el-radio-group></el-form-item>
    </el-form>
    <template #footer><el-button @click="ruleDialogVisible = false">??</el-button><el-button type="primary" :loading="saving" @click="saveRule">??</el-button></template>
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
const status = ref(''); const ruleMetricId = ref<number>(); const list = ref<DecisionAlert[]>([]); const rules = ref<DecisionAlertRule[]>([]); const metrics = ref<DecisionMetric[]>([]); const users = ref<UserVO[]>([])
const actionVisible = ref(false); const detailVisible = ref(false); const ruleDialogVisible = ref(false); const currentAlert = ref<DecisionAlert>(); const actions = ref<DecisionAlertAction[]>([]); const ruleFormRef = ref<FormInstance>()
const operators = ['>', '>=', '<', '<=']; const severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const emptyRule = (): DecisionAlertRule => ({ ruleCode: '', ruleName: '', metricId: undefined as unknown as number, operatorType: '>', thresholdValue: 0, severity: 'MEDIUM', dimensionType: '', status: 1 })
const ruleForm = reactive<DecisionAlertRule>(emptyRule()); const actionForm = reactive<DecisionAlertActionRequest>({ id: 0, action: 'CONFIRM', remark: '' })
const ruleRules: FormRules = { ruleCode: [{ required: true, message: '???????', trigger: 'blur' }], ruleName: [{ required: true, message: '???????', trigger: 'blur' }], metricId: [{ required: true, message: '?????', trigger: 'change' }], operatorType: [{ required: true, message: '???????', trigger: 'change' }], thresholdValue: [{ required: true, message: '?????', trigger: 'change' }] }
const actionTitle = computed(() => ({ CONFIRM: '????', ASSIGN: '?????', RESOLVE: '??????', VERIFY: '??????' }[actionForm.action]))
const metricLabel = (id: number) => { const item = metrics.value.find(metric => metric.id === id); return item ? `${item.metricName}?${item.metricCode}?` : `?? ${id}` }
const getList = async () => { loading.value = true; try { list.value = await DecisionAlertApi.getList(status.value || undefined) } finally { loading.value = false } }
const getRules = async () => { ruleLoading.value = true; try { rules.value = await DecisionAlertApi.getRuleList(ruleMetricId.value) } finally { ruleLoading.value = false } }
const loadCurrent = () => activeTab.value === 'alert' ? getList() : getRules()
const openAction = (row: DecisionAlert, action: DecisionAlertActionRequest['action']) => { Object.assign(actionForm, { id: row.id, action, ownerUserId: row.ownerUserId, ownerName: row.ownerName, remark: '', verificationResult: action === 'VERIFY' ? 'PASS' : undefined }); actionVisible.value = true }
const submitAction = async () => { if (actionForm.action === 'ASSIGN') { const user = users.value.find(item => item.id === actionForm.ownerUserId); if (!user) return message.warning('??????'); actionForm.ownerName = user.nickname } if (actionForm.action === 'RESOLVE' && !actionForm.remark?.trim()) return message.warning('???????'); saving.value = true; try { await DecisionAlertApi.action({ ...actionForm }); message.success('????'); actionVisible.value = false; await getList(); if (detailVisible.value) await showDetail({ id: actionForm.id } as DecisionAlert) } finally { saving.value = false } }
const showDetail = async (row: DecisionAlert) => { [currentAlert.value, actions.value] = await Promise.all([DecisionAlertApi.get(row.id), DecisionAlertApi.getActions(row.id)]); detailVisible.value = true }
const openRuleDialog = (row?: DecisionAlertRule) => { Object.assign(ruleForm, emptyRule(), row || {}); ruleDialogVisible.value = true }
const saveRule = async () => { if (!await ruleFormRef.value?.validate()) return; saving.value = true; try { ruleForm.id ? await DecisionAlertApi.updateRule(ruleForm) : await DecisionAlertApi.createRule(ruleForm); message.success('????'); ruleDialogVisible.value = false; await getRules() } finally { saving.value = false } }
const formatTime = (value?: string) => value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '-'
const severityType = (v: string) => v === 'HIGH' || v === 'CRITICAL' ? 'danger' : v === 'MEDIUM' ? 'warning' : 'info'
const severityText = (v: string) => ({ LOW: '?', MEDIUM: '?', HIGH: '?', CRITICAL: '??' }[v] || v)
const statusType = (v: string) => ({ OPEN: 'danger', CONFIRMED: 'warning', PROCESSING: 'primary', RESOLVED: 'warning', CLOSED: 'success' }[v] || 'info') as any
const statusText = (v?: string) => ({ OPEN: '???', CONFIRMED: '???', PROCESSING: '???', RESOLVED: '???', CLOSED: '???' }[v || ''] || v || '??')
const actionText = (v: string) => ({ TRIGGER: '????', CONFIRM: '????', ASSIGN: '?????', RESOLVE: '????', VERIFY: '????' }[v] || v)
Promise.all([DecisionMetricApi.getList().then(data => metrics.value = data), getSimpleUserList().then(data => users.value = data), getList()])
</script>

<style scoped lang="scss">
.toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}.rule-filter{display:flex;gap:12px}.metric-select{width:320px}.timeline-title{font-weight:600;margin-bottom:4px}.timeline-remark{margin-top:6px;color:var(--el-text-color-secondary);white-space:pre-wrap}
</style>
