<template>
  <ContentWrap>
    <template #header><div class="header-line"><span>字段映射</span><el-button type="primary" @click="openDialog()">新增映射</el-button></div></template>
    <el-table v-loading="mappingLoading" :data="mappings" border>
      <el-table-column prop="mappingCode" label="映射编码" min-width="130" /><el-table-column prop="mappingName" label="映射名称" min-width="160" />
      <el-table-column prop="targetTable" label="目标表" min-width="150" /><el-table-column prop="requiredColumns" label="必填表头" min-width="200" show-overflow-tooltip />
      <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag></template></el-table-column>
      <el-table-column label="操作" width="90"><template #default="{ row }"><el-button link type="primary" @click="openDialog(row)">编辑</el-button></template></el-table-column>
    </el-table>
  </ContentWrap>
  <ContentWrap>
    <template #header>导入批次</template>
    <el-table v-loading="batchLoading" :data="batches" border>
      <el-table-column prop="batchNo" label="批次号" min-width="210" /><el-table-column prop="fileName" label="文件名" min-width="180" show-overflow-tooltip />
      <el-table-column prop="sourceType" label="来源" width="100" /><el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="statusTag(row.status)">{{ row.status }}</el-tag></template></el-table-column>
      <el-table-column prop="failureCount" label="问题数" width="100" /><el-table-column prop="createTime" label="创建时间" min-width="170" />
      <el-table-column label="操作" width="110"><template #default="{ row }"><el-button link type="primary" @click="openIssue(row)">问题明细</el-button></template></el-table-column>
    </el-table>
  </ContentWrap>
  <el-dialog v-model="dialogVisible" :title="form.id ? '编辑映射' : '新增映射'" width="680px" destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px"><el-row :gutter="16"><el-col :span="12"><el-form-item label="映射编码" prop="mappingCode"><el-input v-model="form.mappingCode" /></el-form-item></el-col><el-col :span="12"><el-form-item label="映射名称" prop="mappingName"><el-input v-model="form.mappingName" /></el-form-item></el-col></el-row><el-form-item label="目标表" prop="targetTable"><el-input v-model="form.targetTable" placeholder="例如 decision_fact" /></el-form-item><el-form-item label="必填表头"><el-input v-model="form.requiredColumns" placeholder="以英文逗号分隔，例如 patient_id,dept_code" /></el-form-item><el-form-item label="映射定义" prop="mappingJson"><el-input v-model="form.mappingJson" type="textarea" :rows="5" placeholder='JSON，例如 {"patient_id":"患者ID"}' /></el-form-item><el-form-item label="状态"><el-radio-group v-model="form.status"><el-radio :value="1">启用</el-radio><el-radio :value="0">停用</el-radio></el-radio-group></el-form-item></el-form>
    <template #footer><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="submit">保存</el-button></template>
  </el-dialog>
  <el-dialog v-model="issueVisible" title="质量问题明细" width="760px"><el-table :data="issues" border><el-table-column prop="rowNo" label="行号" width="80" /><el-table-column prop="fieldName" label="字段" min-width="130" /><el-table-column prop="issueType" label="问题类型" min-width="180" /><el-table-column prop="issueMessage" label="问题说明" min-width="240" /></el-table></el-dialog>
</template>
<script lang="ts" setup>
import { reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { DecisionImportApi, DecisionMappingApi, type DecisionDataMapping, type DecisionDataQualityIssue, type DecisionImportBatch } from '@/api/decision'

defineOptions({ name: 'DecisionImportGovernance' })
const message = useMessage(); const mappingLoading = ref(false); const batchLoading = ref(false); const saving = ref(false); const dialogVisible = ref(false); const issueVisible = ref(false); const mappings = ref<DecisionDataMapping[]>([]); const batches = ref<DecisionImportBatch[]>([]); const issues = ref<DecisionDataQualityIssue[]>([]); const formRef = ref<FormInstance>()
const emptyForm = (): DecisionDataMapping => ({ mappingCode: '', mappingName: '', targetTable: '', mappingJson: '{}', requiredColumns: '', status: 1 }); const form = reactive<DecisionDataMapping>(emptyForm()); const rules: FormRules = { mappingCode: [{ required: true, message: '请填写映射编码', trigger: 'blur' }], mappingName: [{ required: true, message: '请填写映射名称', trigger: 'blur' }], targetTable: [{ required: true, message: '请填写目标表', trigger: 'blur' }], mappingJson: [{ required: true, message: '请填写映射定义', trigger: 'blur' }] }
const getMappings = async () => { mappingLoading.value = true; try { mappings.value = await DecisionMappingApi.getList() } finally { mappingLoading.value = false } }; const getBatches = async () => { batchLoading.value = true; try { batches.value = await DecisionImportApi.getBatchList() } finally { batchLoading.value = false } }; const openDialog = (row?: DecisionDataMapping) => { Object.assign(form, emptyForm(), row || {}); dialogVisible.value = true }; const submit = async () => { const valid = await formRef.value?.validate(); if (!valid) return; saving.value = true; try { if (form.id) await DecisionMappingApi.update(form); else await DecisionMappingApi.create(form); message.success('保存成功'); dialogVisible.value = false; await getMappings() } finally { saving.value = false } }; const openIssue = async (row: DecisionImportBatch) => { if (!row.id) return; issues.value = await DecisionImportApi.getIssues(row.id); issueVisible.value = true }; const statusTag = (status: string) => status === 'FAILED' ? 'danger' : status === 'PENDING' ? 'warning' : 'success'
getMappings(); getBatches()
</script>
<style scoped lang="scss">.header-line { display: flex; align-items: center; justify-content: space-between; }</style>