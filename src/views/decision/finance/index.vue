<template>
  <ContentWrap>
    <template #header>
      <div class="toolbar">
        <span>财务月度台账</span>
        <el-button type="primary" @click="openDialog()">新增台账</el-button>
      </div>
    </template>
    <el-form :inline="true" class="filter-form">
      <el-form-item label="统计月份"><el-date-picker v-model="query.periodMonth" type="month" value-format="YYYY-MM" placeholder="全部月份" clearable /></el-form-item>
      <el-form-item label="科室"><el-select v-model="query.deptId" clearable filterable placeholder="全部科室" class="filter-control"><el-option v-for="dept in departments" :key="dept.id" :label="dept.deptName" :value="dept.id" /></el-select></el-form-item>
      <el-form-item label="收支类型"><el-select v-model="query.financeType" clearable placeholder="全部类型" class="filter-control"><el-option v-for="item in financeTypes" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
      <el-form-item><el-button type="primary" @click="load">查询</el-button><el-button @click="resetQuery">重置</el-button></el-form-item>
    </el-form>
    <el-row :gutter="16" class="summary-row">
      <el-col :xs="24" :sm="8"><div class="summary-card income"><span>本次查询收入</span><strong>{{ formatAmount(summary.income) }}</strong></div></el-col>
      <el-col :xs="24" :sm="8"><div class="summary-card expense"><span>本次查询支出</span><strong>{{ formatAmount(summary.expense) }}</strong></div></el-col>
      <el-col :xs="24" :sm="8"><div class="summary-card receivable"><span>本次查询应收</span><strong>{{ formatAmount(summary.receivable) }}</strong></div></el-col>
    </el-row>
    <el-table v-loading="loading" :data="records" border>
      <el-table-column prop="periodMonth" label="统计月份" width="110" />
      <el-table-column label="科室" min-width="130"><template #default="{ row }">{{ deptName(row.deptId) }}</template></el-table-column>
      <el-table-column prop="subjectCode" label="科目编码" width="130" />
      <el-table-column prop="subjectName" label="科目名称" min-width="160" />
      <el-table-column label="收支类型" width="100"><template #default="{ row }"><el-tag :type="typeTag(row.financeType)">{{ typeLabel(row.financeType) }}</el-tag></template></el-table-column>
      <el-table-column label="金额（元）" align="right" width="150"><template #default="{ row }">{{ formatAmount(row.amount) }}</template></el-table-column>
      <el-table-column prop="sourceBatchNo" label="来源批次" width="140" show-overflow-tooltip />
      <el-table-column prop="remark" label="备注" min-width="180" show-overflow-tooltip />
      <el-table-column label="操作" width="90" fixed="right"><template #default="{ row }"><el-button link type="primary" @click="openDialog(row)">编辑</el-button></template></el-table-column>
    </el-table>
  </ContentWrap>
  <el-dialog v-model="dialogVisible" :title="form.id ? '编辑月度台账' : '新增月度台账'" width="680px" destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="95px">
      <el-row :gutter="16">
        <el-col :span="12"><el-form-item label="统计月份" prop="periodMonth"><el-date-picker v-model="form.periodMonth" type="month" value-format="YYYY-MM" class="!w-100%" /></el-form-item></el-col>
        <el-col :span="12"><el-form-item label="收支类型" prop="financeType"><el-select v-model="form.financeType" class="!w-100%"><el-option v-for="item in financeTypes" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item></el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12"><el-form-item label="科室"><el-select v-model="form.deptId" clearable filterable class="!w-100%" placeholder="不填表示全院"><el-option v-for="dept in departments" :key="dept.id" :label="dept.deptName" :value="dept.id" /></el-select></el-form-item></el-col>
        <el-col :span="12"><el-form-item label="金额（元）" prop="amount"><el-input-number v-model="form.amount" :min="0" :precision="2" class="!w-100%" /></el-form-item></el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12"><el-form-item label="科目编码" prop="subjectCode"><el-input v-model="form.subjectCode" /></el-form-item></el-col>
        <el-col :span="12"><el-form-item label="科目名称" prop="subjectName"><el-input v-model="form.subjectName" /></el-form-item></el-col>
      </el-row>
      <el-form-item label="来源批次"><el-input v-model="form.sourceBatchNo" placeholder="财务导入批次或凭证批次" /></el-form-item>
      <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" :rows="3" /></el-form-item>
    </el-form>
    <template #footer><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存</el-button></template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { DecisionDimensionApi, DecisionFinanceApi, type DecisionDept, type DecisionFinanceMonthly } from '@/api/decision'

defineOptions({ name: 'DecisionFinanceMonthly' })
const message = useMessage()
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const records = ref<DecisionFinanceMonthly[]>([])
const departments = ref<DecisionDept[]>([])
const formRef = ref<FormInstance>()
const query = reactive<{ periodMonth?: string; deptId?: number; financeType?: string }>({})
const financeTypes = [{ value: 'INCOME', label: '收入' }, { value: 'EXPENSE', label: '支出' }, { value: 'RECEIVABLE', label: '应收' }] as const
const emptyForm = (): DecisionFinanceMonthly => ({ periodMonth: '', subjectCode: '', subjectName: '', financeType: 'INCOME', amount: 0 })
const form = reactive<DecisionFinanceMonthly>(emptyForm())
const rules: FormRules = { periodMonth: [{ required: true, message: '请选择统计月份', trigger: 'change' }], subjectCode: [{ required: true, message: '请填写科目编码', trigger: 'blur' }], subjectName: [{ required: true, message: '请填写科目名称', trigger: 'blur' }], financeType: [{ required: true, message: '请选择收支类型', trigger: 'change' }], amount: [{ required: true, message: '请填写金额', trigger: 'change' }] }
const deptName = (id?: number) => id ? departments.value.find((item) => item.id === id)?.deptName || '-' : '全院'
const typeLabel = (type: string) => financeTypes.find((item) => item.value === type)?.label || type
const typeTag = (type: string) => type === 'INCOME' ? 'success' : type === 'EXPENSE' ? 'danger' : 'warning'
const formatAmount = (value?: number) => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const summary = computed(() => records.value.reduce((result, item) => { if (item.financeType === 'INCOME') result.income += Number(item.amount || 0); if (item.financeType === 'EXPENSE') result.expense += Number(item.amount || 0); if (item.financeType === 'RECEIVABLE') result.receivable += Number(item.amount || 0); return result }, { income: 0, expense: 0, receivable: 0 }))
const load = async () => { loading.value = true; try { records.value = await DecisionFinanceApi.getMonthlyList(query) } finally { loading.value = false } }
const resetQuery = () => { Object.assign(query, { periodMonth: undefined, deptId: undefined, financeType: undefined }); load() }
const openDialog = (row?: DecisionFinanceMonthly) => { Object.assign(form, emptyForm(), row || {}); dialogVisible.value = true }
const save = async () => { if (!await formRef.value?.validate()) return; saving.value = true; try { if (form.id) await DecisionFinanceApi.updateMonthly(form); else await DecisionFinanceApi.createMonthly(form); message.success('保存成功'); dialogVisible.value = false; await load() } finally { saving.value = false } }
const initialize = async () => { departments.value = await DecisionDimensionApi.getDeptList(); await load() }
initialize()
</script>

<style scoped lang="scss">
.toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
.filter-form { margin-bottom: 4px; }.filter-control { width: 180px; }
.summary-row { margin: 8px 0 18px; }.summary-card { min-height: 82px; padding: 16px; border-left: 4px solid; background: var(--el-fill-color-lighter); display: flex; flex-direction: column; gap: 8px; }.summary-card strong { font-size: 22px; font-weight: 600; }.income { border-color: var(--el-color-success); }.expense { border-color: var(--el-color-danger); }.receivable { border-color: var(--el-color-warning); }
</style>