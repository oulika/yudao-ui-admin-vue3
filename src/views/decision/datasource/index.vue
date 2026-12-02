<template>
  <ContentWrap>
    <div class="toolbar">
      <el-select v-model="sourceType" clearable placeholder="全部来源类型" @change="getList">
        <el-option v-for="item in sourceTypes" :key="item" :label="item" :value="item" />
      </el-select>
      <el-button type="primary" @click="openDialog()">新增数据源</el-button>
    </div>
    <el-table v-loading="loading" :data="list" border>
      <el-table-column prop="sourceCode" label="来源编码" min-width="130" />
      <el-table-column prop="sourceName" label="来源名称" min-width="160" />
      <el-table-column prop="sourceType" label="类型" width="110" />
      <el-table-column prop="jdbcUrl" label="连接地址" min-width="240" show-overflow-tooltip />
      <el-table-column prop="passwordConfigKey" label="凭据配置键" min-width="160" />
      <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag></template></el-table-column>
      <el-table-column label="操作" width="170" fixed="right"><template #default="{ row }"><el-button link type="success" @click="testConnection(row)">测试连接</el-button><el-button link type="primary" @click="openDialog(row)">编辑</el-button></template></el-table-column>
    </el-table>
  </ContentWrap>

  <el-dialog v-model="dialogVisible" :title="form.id ? '编辑数据源' : '新增数据源'" width="680px" destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="来源编码" prop="sourceCode"><el-input v-model="form.sourceCode" /></el-form-item></el-col><el-col :span="12"><el-form-item label="来源名称" prop="sourceName"><el-input v-model="form.sourceName" /></el-form-item></el-col></el-row>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="来源类型" prop="sourceType"><el-select v-model="form.sourceType" class="!w-100%"><el-option v-for="item in sourceTypes" :key="item" :label="item" :value="item" /></el-select></el-form-item></el-col><el-col :span="12"><el-form-item label="状态"><el-radio-group v-model="form.status"><el-radio :value="1">启用</el-radio><el-radio :value="0">停用</el-radio></el-radio-group></el-form-item></el-col></el-row>
      <el-form-item label="连接地址" prop="jdbcUrl"><el-input v-model="form.jdbcUrl" placeholder="jdbc:mysql://host:3306/database" /></el-form-item>
      <el-form-item label="用户名"><el-input v-model="form.username" /></el-form-item>
      <el-form-item label="凭据配置键" prop="passwordConfigKey"><el-input v-model="form.passwordConfigKey" placeholder="例如 DECISION_HIS_PASSWORD" /></el-form-item>
      <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" /></el-form-item>
    </el-form>
    <template #footer><el-button @click="dialogVisible = false">取消</el-button><el-button type="primary" :loading="saving" @click="submit">保存</el-button></template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { DecisionDataSourceApi, type DecisionDataSource } from '@/api/decision'

defineOptions({ name: 'DecisionDataSource' })

const message = useMessage()
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const sourceType = ref<string>()
const list = ref<DecisionDataSource[]>([])
const formRef = ref<FormInstance>()
const sourceTypes = ['MYSQL', 'SQLSERVER', 'ORACLE', 'EXCEL', 'CSV']
const emptyForm = (): DecisionDataSource => ({ sourceCode: '', sourceName: '', sourceType: 'MYSQL', jdbcUrl: '', username: '', passwordConfigKey: '', status: 1, remark: '' })
const form = reactive<DecisionDataSource>(emptyForm())
const rules: FormRules = { sourceCode: [{ required: true, message: '请填写来源编码', trigger: 'blur' }], sourceName: [{ required: true, message: '请填写来源名称', trigger: 'blur' }], sourceType: [{ required: true, message: '请选择来源类型', trigger: 'change' }], jdbcUrl: [{ required: true, message: '请填写连接地址', trigger: 'blur' }], passwordConfigKey: [{ required: true, message: '请填写凭据配置键', trigger: 'blur' }] }

const getList = async () => { loading.value = true; try { list.value = await DecisionDataSourceApi.getList(sourceType.value) } finally { loading.value = false } }
const openDialog = (row?: DecisionDataSource) => { Object.assign(form, emptyForm(), row || {}); dialogVisible.value = true }
const submit = async () => { const valid = await formRef.value?.validate(); if (!valid) return; saving.value = true; try { if (form.id) await DecisionDataSourceApi.update(form); else await DecisionDataSourceApi.create(form); message.success('保存成功'); dialogVisible.value = false; await getList() } finally { saving.value = false } }
const testConnection = async (row: DecisionDataSource) => { if (!row.id) return; const result = await DecisionDataSourceApi.testConnection(row.id); message.success(result.message + "：" + result.databaseProduct + " " + result.databaseVersion) }

getList()
</script>

<style scoped lang="scss">
.toolbar { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
</style>