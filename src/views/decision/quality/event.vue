<template>
  <ContentWrap>
    <template #header>质量事件管理</template>
    <div class="toolbar">
      <el-radio-group v-model="status" @change="load">
        <el-radio-button label="">全部</el-radio-button>
        <el-radio-button label="OPEN">待处理</el-radio-button>
        <el-radio-button label="HANDLING">处理中</el-radio-button>
        <el-radio-button label="CLOSED">已关闭</el-radio-button>
      </el-radio-group>
      <div>
        <el-button @click="load">刷新</el-button>
        <el-button type="primary" @click="openCreate">登记事件</el-button>
      </div>
    </div>
    <el-table v-loading="loading" :data="events" border>
      <el-table-column prop="eventNo" label="事件编号" min-width="130" />
      <el-table-column prop="eventType" label="事件类型" min-width="120" />
      <el-table-column prop="eventTitle" label="事件名称" min-width="200" show-overflow-tooltip />
      <el-table-column label="发生科室" min-width="130"><template #default="{ row }">{{ deptName(row.deptId) }}</template></el-table-column>
      <el-table-column prop="occurTime" label="发生时间" min-width="170" :formatter="dateFormatter" />
      <el-table-column label="等级" width="100"><template #default="{ row }"><el-tag :type="severityType(row.severity)">{{ row.severity }}</el-tag></template></el-table-column>
      <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="statusType(row.status)">{{ statusText(row.status) }}</el-tag></template></el-table-column>
      <el-table-column prop="handledTime" label="处理时间" min-width="170" :formatter="dateFormatter" />
      <el-table-column prop="closeTime" label="关闭时间" min-width="170" :formatter="dateFormatter" />
      <el-table-column label="操作" width="150" fixed="right"><template #default="{ row }"><el-button v-if="row.status === 'OPEN'" link type="primary" @click="handle(row)">开始处理</el-button><el-button v-if="row.status !== 'CLOSED'" link type="danger" @click="close(row)">关闭</el-button></template></el-table-column>
    </el-table>
  </ContentWrap>
  <el-dialog v-model="dialogVisible" title="登记质量事件" width="600px" destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="事件编号" prop="eventNo"><el-input v-model="form.eventNo" placeholder="如 QE-20261203-001" /></el-form-item></el-col><el-col :span="12"><el-form-item label="事件类型" prop="eventType"><el-input v-model="form.eventType" placeholder="如 不良事件" /></el-form-item></el-col></el-row>
      <el-form-item label="事件名称" prop="eventTitle"><el-input v-model="form.eventTitle" /></el-form-item>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="发生科室"><el-select v-model="form.deptId" clearable class="!w-100%"><el-option v-for="dept in depts" :key="dept.id" :label="dept.deptName" :value="dept.id" /></el-select></el-form-item></el-col><el-col :span="12"><el-form-item label="事件等级" prop="severity"><el-select v-model="form.severity" class="!w-100%"><el-option v-for="level in severities" :key="level" :label="level" :value="level" /></el-select></el-form-item></el-col></el-row>
      <el-form-item label="发生时间" prop="occurTime"><el-date-picker v-model="form.occurTime" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" class="!w-100%" /></el-form-item>
      <el-form-item label="事件说明"><el-input v-model="form.remark" type="textarea" :rows="3" maxlength="1000" show-word-limit /></el-form-item>
    </el-form>
    <template #footer><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存</el-button></template>
  </el-dialog>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { dateFormatter } from '@/utils/formatTime'
import type { FormInstance, FormRules } from 'element-plus'
import { DecisionDimensionApi, DecisionQualityEventApi, type DecisionDept, type DecisionQualityEvent } from '@/api/decision'

defineOptions({ name: 'DecisionQualityEvent' })

const message = useMessage()
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const status = ref('')
const events = ref<DecisionQualityEvent[]>([])
const depts = ref<DecisionDept[]>([])
const formRef = ref<FormInstance>()
const severities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const emptyForm = (): DecisionQualityEvent => ({ eventNo: '', eventType: '', eventTitle: '', occurTime: '', severity: 'MEDIUM', remark: '' })
const form = reactive<DecisionQualityEvent>(emptyForm())
const rules: FormRules = { eventNo: [{ required: true, message: '请填写事件编号', trigger: 'blur' }], eventType: [{ required: true, message: '请填写事件类型', trigger: 'blur' }], eventTitle: [{ required: true, message: '请填写事件名称', trigger: 'blur' }], occurTime: [{ required: true, message: '请选择发生时间', trigger: 'change' }], severity: [{ required: true, message: '请选择事件等级', trigger: 'change' }] }

const load = async () => { loading.value = true; try { events.value = await DecisionQualityEventApi.getList(status.value || undefined) } finally { loading.value = false } }
const openCreate = () => { Object.assign(form, emptyForm()); dialogVisible.value = true }
const save = async () => { if (!await formRef.value?.validate()) return; saving.value = true; try { await DecisionQualityEventApi.create(form); message.success('质量事件已登记'); dialogVisible.value = false; await load() } finally { saving.value = false } }
const handle = async (row: DecisionQualityEvent) => { await message.confirm('确认将该事件置为处理中？'); await DecisionQualityEventApi.handle(row.id as number); message.success('已开始处理'); await load() }
const close = async (row: DecisionQualityEvent) => { await message.confirm('确认关闭该质量事件？'); await DecisionQualityEventApi.close(row.id as number); message.success('事件已关闭'); await load() }
const deptName = (id?: number) => id ? depts.value.find((item) => item.id === id)?.deptName || '-' : '全院'
const severityType = (value: string) => value === 'CRITICAL' || value === 'HIGH' ? 'danger' : value === 'MEDIUM' ? 'warning' : 'info'
const statusType = (value?: string) => value === 'OPEN' ? 'danger' : value === 'HANDLING' ? 'warning' : 'success'
const statusText = (value?: string) => ({ OPEN: '待处理', HANDLING: '处理中', CLOSED: '已关闭' }[value || ''] || '-')

Promise.all([load(), DecisionDimensionApi.getDeptList()]).then(([, items]) => { depts.value = items })
</script>

<style scoped lang="scss">
.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
</style>