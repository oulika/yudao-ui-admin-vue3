<template>
  <ExcelMetricMapping />
  <ContentWrap title="字段映射">
    <template #header><div class="toolbar"><el-button type="primary" @click="openMapping()">新增映射</el-button></div></template>
    <el-table v-loading="mappingLoading" :data="mappings" border>
      <el-table-column prop="mappingCode" label="映射编码" min-width="130" />
      <el-table-column prop="mappingName" label="映射名称" min-width="160" />
      <el-table-column prop="targetTable" label="目标表" min-width="170" />
      <el-table-column prop="requiredColumns" label="必填字段" min-width="180" show-overflow-tooltip />
      <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag></template></el-table-column>
      <el-table-column label="操作" width="90"><template #default="{ row }"><el-button link type="primary" @click="openMapping(row)">编辑</el-button></template></el-table-column>
    </el-table>
  </ContentWrap>

  <ContentWrap title="导入批次">
    <template #header><div class="toolbar"><el-button type="primary" @click="openImport">导入 Excel</el-button></div></template>
    <el-table v-loading="batchLoading" :data="batches" border>
      <el-table-column prop="batchNo" label="批次号" min-width="210" />
      <el-table-column prop="fileName" label="来源/文件" min-width="180" show-overflow-tooltip />
      <el-table-column prop="status" label="状态" width="120" />
      <el-table-column prop="totalCount" label="总数" width="80" />
      <el-table-column prop="successCount" label="成功" width="80" />
      <el-table-column prop="failureCount" label="失败" width="80" />
      <el-table-column prop="createTime" label="创建时间" min-width="170" :formatter="dateFormatter" />
      <el-table-column label="操作" width="180"><template #default="{ row }">
        <el-button link type="primary" @click="showIssues(row)">问题明细</el-button>
        <el-button v-if="row.failureCount > 0" link @click="exportIssues(row)">下载错误</el-button>
        <el-button v-if="row.sourceType === 'EXCEL'" link type="success" v-hasPermi="['decision:import:execute']" @click="recalculate(row)">重新计算</el-button>
      </template></el-table-column>
    </el-table>
  </ContentWrap>

  <ContentWrap title="数据同步任务">
    <template #header><div class="toolbar"><div><el-button type="primary" @click="openTemplate()">新增模板</el-button><el-button :loading="syncLoading" @click="loadSync">刷新</el-button></div></div></template>
    <el-table v-loading="syncLoading" :data="templates" border>
      <el-table-column prop="templateCode" label="模板编码" min-width="130" />
      <el-table-column prop="templateName" label="模板名称" min-width="170" />
      <el-table-column label="目标映射" min-width="150"><template #default="{ row }">{{ mappingName(row.mappingId) }}</template></el-table-column>
      <el-table-column label="调度" min-width="180"><template #default="{ row }">{{ row.scheduleEnabled === 1 ? row.scheduleCron : '手工' }}</template></el-table-column>
      <el-table-column prop="nextRunTime" label="下次执行" min-width="165" :formatter="dateFormatter" />
      <el-table-column prop="incrementalValue" label="当前游标" min-width="140" show-overflow-tooltip />
      <el-table-column label="操作" width="260" fixed="right"><template #default="{ row }">
        <el-button link type="primary" @click="openTemplate(row)">编辑</el-button>
        <el-button link type="success" :loading="triggeringId === row.id" @click="trigger(row)">立即同步</el-button>
        <el-button link @click="showExecutions(row)">执行历史</el-button>
      </template></el-table-column>
    </el-table>
  </ContentWrap>

  <el-dialog v-model="mappingVisible" :title="mappingForm.id ? '编辑映射' : '新增映射'" width="720px" destroy-on-close>
    <el-form ref="mappingFormRef" :model="mappingForm" :rules="mappingRules" label-width="100px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="映射编码" prop="mappingCode"><el-input v-model="mappingForm.mappingCode" /></el-form-item></el-col><el-col :span="12"><el-form-item label="映射名称" prop="mappingName"><el-input v-model="mappingForm.mappingName" /></el-form-item></el-col></el-row>
      <el-form-item label="数据源"><el-select v-model="mappingForm.sourceId" clearable filterable class="!w-100%"><el-option v-for="item in sources" :key="item.id" :label="item.sourceName" :value="item.id" /></el-select></el-form-item>
      <el-form-item label="目标表" prop="targetTable"><el-select v-model="mappingForm.targetTable" class="!w-100%"><el-option v-for="item in targetTables" :key="item" :label="item" :value="item" /></el-select></el-form-item>
      <el-form-item label="必填字段"><el-input v-model="mappingForm.requiredColumns" placeholder="目标字段，以英文逗号分隔" /></el-form-item>
      <el-form-item label="映射定义" prop="mappingJson"><el-input v-model="mappingForm.mappingJson" type="textarea" :rows="9" placeholder='{"fields":{"period_month":"month"},"keyFields":["period_month"],"requiredFields":["period_month"],"types":{"amount":"DECIMAL"}}' /></el-form-item>
      <el-form-item label="状态"><el-radio-group v-model="mappingForm.status"><el-radio :value="1">启用</el-radio><el-radio :value="0">停用</el-radio></el-radio-group></el-form-item>
    </el-form>
    <template #footer><el-button @click="mappingVisible=false">取消</el-button><el-button type="primary" :loading="saving" @click="saveMapping">保存</el-button></template>
  </el-dialog>

  <el-dialog v-model="templateVisible" :title="templateForm.id ? '编辑同步模板' : '新增同步模板'" width="820px" destroy-on-close>
    <el-form ref="templateFormRef" :model="templateForm" :rules="templateRules" label-width="105px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="模板编码" prop="templateCode"><el-input v-model="templateForm.templateCode" /></el-form-item></el-col><el-col :span="12"><el-form-item label="模板名称" prop="templateName"><el-input v-model="templateForm.templateName" /></el-form-item></el-col></el-row>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="数据源" prop="sourceId"><el-select v-model="templateForm.sourceId" filterable class="!w-100%" @change="sourceChanged"><el-option v-for="item in sources" :key="item.id" :label="item.sourceName" :value="item.id" /></el-select></el-form-item></el-col><el-col :span="12"><el-form-item label="目标映射" prop="mappingId"><el-select v-model="templateForm.mappingId" filterable class="!w-100%"><el-option v-for="item in availableMappings" :key="item.id" :label="item.mappingName" :value="item.id" /></el-select></el-form-item></el-col></el-row>
      <el-form-item label="只读 SQL" prop="sqlContent"><el-input v-model="templateForm.sqlContent" type="textarea" :rows="7" placeholder="仅允许 SELECT/WITH；增量条件使用 :watermark 参数" /></el-form-item>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="增量字段"><el-input v-model="templateForm.incrementalField" placeholder="例如 update_time" /></el-form-item></el-col><el-col :span="12"><el-form-item label="失败重试"><el-input-number v-model="templateForm.maxRetryCount" :min="0" :max="10" /></el-form-item></el-col></el-row>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="定时执行"><el-switch v-model="templateForm.scheduleEnabled" :active-value="1" :inactive-value="0" /></el-form-item></el-col><el-col :span="12"><el-form-item v-if="templateForm.scheduleEnabled === 1" label="Cron" prop="scheduleCron"><el-input v-model="templateForm.scheduleCron" placeholder="0 0/10 * * * ?" /></el-form-item></el-col></el-row>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="版本号"><el-input v-model="templateForm.versionNo" /></el-form-item></el-col><el-col :span="12"><el-form-item label="状态"><el-radio-group v-model="templateForm.status"><el-radio :value="1">启用</el-radio><el-radio :value="0">停用</el-radio></el-radio-group></el-form-item></el-col></el-row>
    </el-form>
    <template #footer><el-button @click="templateVisible=false">取消</el-button><el-button type="primary" :loading="templateSaving" @click="saveTemplate">保存</el-button></template>
  </el-dialog>

  <el-dialog v-model="executionVisible" title="同步执行历史" width="1100px">
    <el-table :data="executions" border>
      <el-table-column prop="status" label="状态" width="130"><template #default="{ row }"><el-tag :type="statusTag(row.status)">{{ row.status }}</el-tag></template></el-table-column>
      <el-table-column prop="triggerType" label="触发方式" width="100" />
      <el-table-column prop="readCount" label="读取" width="75" /><el-table-column prop="successCount" label="成功" width="75" /><el-table-column prop="failureCount" label="失败" width="75" />
      <el-table-column prop="retryCount" label="重试" width="70" />
      <el-table-column prop="startedTime" label="开始时间" min-width="165" :formatter="dateFormatter" /><el-table-column prop="finishedTime" label="结束时间" min-width="165" :formatter="dateFormatter" />
      <el-table-column prop="errorMessage" label="执行结果" min-width="220" show-overflow-tooltip />
      <el-table-column label="操作" width="150"><template #default="{ row }"><el-button v-if="row.status === 'FAILED' || row.status === 'PARTIAL_SUCCESS'" link type="primary" @click="retry(row)">重新执行</el-button><el-button v-if="row.importBatchId && row.failureCount" link @click="showExecutionIssues(row)">错误明细</el-button></template></el-table-column>
    </el-table>
  </el-dialog>

  <el-dialog v-model="issueVisible" title="质量问题明细" width="1100px">
    <template #header><div class="toolbar"><span>质量问题明细</span><el-button v-if="currentBatchId" @click="downloadCurrentIssues">下载 CSV</el-button></div></template>
    <el-table :data="issues" border><el-table-column prop="rowNo" label="行号" width="70" /><el-table-column prop="fieldName" label="字段" width="120" /><el-table-column prop="issueType" label="类型" width="130" /><el-table-column prop="issueMessage" label="说明" min-width="200" /><el-table-column prop="rawData" label="原始数据" min-width="220" show-overflow-tooltip /><el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="row.status === 'OPEN' ? 'danger' : 'success'">{{ row.status === 'OPEN' ? '待处理' : row.status === 'RESOLVED' ? '已解决' : '已忽略' }}</el-tag></template></el-table-column><el-table-column label="操作" width="130" fixed="right"><template #default="{ row }"><template v-if="row.status === 'OPEN'"><el-button link type="success" v-hasPermi="['decision:import:handle']" @click="resolveIssue(row)">解决</el-button><el-button link type="info" v-hasPermi="['decision:import:handle']" @click="ignoreIssue(row)">忽略</el-button></template></template></el-table-column></el-table>
  </el-dialog>

  <el-dialog v-model="importVisible" title="导入决策数据" width="720px" destroy-on-close>
    <el-alert title="支持财务报表和耗材统计 .xlsx 文件，预览通过后再确认导入。" type="info" :closable="false" class="mb-16px" />
    <el-upload :auto-upload="false" :limit="1" accept=".xlsx" :on-change="fileChanged"><el-button>选择 Excel 文件</el-button></el-upload>
    <el-descriptions v-if="preview" :column="2" border class="mt-16px"><el-descriptions-item label="文件">{{ preview.fileName }}</el-descriptions-item><el-descriptions-item label="类型">{{ preview.importType }}</el-descriptions-item><el-descriptions-item label="期间">{{ preview.periodMonth || '-' }}</el-descriptions-item><el-descriptions-item label="工作表">{{ preview.sheets }}</el-descriptions-item></el-descriptions>
    <template #footer><el-button @click="importVisible=false">取消</el-button><el-button :disabled="!selectedFile" :loading="previewing" @click="previewFile">预览检查</el-button><el-button type="primary" :disabled="!preview" :loading="importing" @click="confirmImport">确认导入</el-button></template>
  </el-dialog>
</template>

<script lang="ts" setup>
import ExcelMetricMapping from './ExcelMetricMapping.vue'
import { computed, reactive, ref } from 'vue'
import type { FormInstance, FormRules, UploadFile } from 'element-plus'
import { dateFormatter } from '@/utils/formatTime'
import download from '@/utils/download'
import { DecisionDataSourceApi, DecisionImportApi, DecisionMappingApi, DecisionSyncApi, type DecisionDataMapping, type DecisionDataQualityIssue, type DecisionDataSource, type DecisionExcelImportPreview, type DecisionImportBatch, type DecisionSqlTemplate, type DecisionSyncExecution } from '@/api/decision'

defineOptions({ name: 'DecisionImportGovernance' })
const message = useMessage()
const mappings=ref<DecisionDataMapping[]>([]), batches=ref<DecisionImportBatch[]>([]), sources=ref<DecisionDataSource[]>([]), templates=ref<DecisionSqlTemplate[]>([]), executions=ref<DecisionSyncExecution[]>([]), issues=ref<DecisionDataQualityIssue[]>([])
const mappingLoading=ref(false), batchLoading=ref(false), syncLoading=ref(false), saving=ref(false), templateSaving=ref(false), previewing=ref(false), importing=ref(false)
const mappingVisible=ref(false), templateVisible=ref(false), executionVisible=ref(false), issueVisible=ref(false), importVisible=ref(false)
const triggeringId=ref<number>(), currentBatchId=ref<number>(), selectedFile=ref<File>(), preview=ref<DecisionExcelImportPreview>()
const mappingFormRef=ref<FormInstance>(), templateFormRef=ref<FormInstance>()
const targetTables=['decision_fact','decision_finance_monthly','decision_consumable_monthly']
const emptyMapping=():DecisionDataMapping=>({mappingCode:'',mappingName:'',targetTable:'decision_finance_monthly',mappingJson:'{\n  "fields": {},\n  "keyFields": [],\n  "requiredFields": [],\n  "types": {}\n}',requiredColumns:'',status:1})
const mappingForm=reactive<DecisionDataMapping>(emptyMapping())
const emptyTemplate=():DecisionSqlTemplate=>({templateCode:'',templateName:'',sourceType:'MYSQL',sqlContent:'',mappingId:undefined,scheduleEnabled:0,scheduleCron:'0 0/10 * * * ?',maxRetryCount:3,incrementalField:'',status:1,versionNo:'1.0'})
const templateForm=reactive<DecisionSqlTemplate>(emptyTemplate())
const validateMappingJson=(_rule:unknown,value:string,callback:(error?:Error)=>void)=>{try{const config=JSON.parse(value);if(!config.fields||typeof config.fields!=='object')return callback(new Error('映射定义必须包含 fields'));if(!Array.isArray(config.keyFields)||config.keyFields.length===0)return callback(new Error('请至少配置一个业务主键 keyFields'));callback()}catch{return callback(new Error('映射定义不是有效的 JSON'))}}
const mappingRules:FormRules={mappingCode:[{required:true,message:'请输入映射编码'}],mappingName:[{required:true,message:'请输入映射名称'}],targetTable:[{required:true,message:'请选择目标表'}],mappingJson:[{required:true,message:'请输入映射定义'},{validator:validateMappingJson,trigger:'blur'}]}
const templateRules:FormRules={templateCode:[{required:true,message:'请输入模板编码'}],templateName:[{required:true,message:'请输入模板名称'}],sourceId:[{required:true,message:'请选择数据源'}],mappingId:[{required:true,message:'请选择目标映射'}],sqlContent:[{required:true,message:'请输入只读 SQL'}]}
const availableMappings=computed(()=>mappings.value.filter(x=>!x.sourceId||x.sourceId===templateForm.sourceId))
const mappingName=(id?:number)=>mappings.value.find(x=>x.id===id)?.mappingName||'-'
const loadMappings=async()=>{mappingLoading.value=true;try{mappings.value=await DecisionMappingApi.getList()}finally{mappingLoading.value=false}}
const loadBatches=async()=>{batchLoading.value=true;try{batches.value=await DecisionImportApi.getBatchList()}finally{batchLoading.value=false}}
const loadSync=async()=>{syncLoading.value=true;try{templates.value=await DecisionSyncApi.getTemplates()}finally{syncLoading.value=false}}
const loadSources=async()=>{sources.value=await DecisionDataSourceApi.getList()}
const openMapping=(row?:DecisionDataMapping)=>{Object.assign(mappingForm,emptyMapping(),row||{});mappingVisible.value=true}
const saveMapping=async()=>{if(!await mappingFormRef.value?.validate())return;saving.value=true;try{JSON.parse(mappingForm.mappingJson);mappingForm.id?await DecisionMappingApi.update(mappingForm):await DecisionMappingApi.create(mappingForm);message.success('保存成功');mappingVisible.value=false;await loadMappings()}finally{saving.value=false}}
const openTemplate=(row?:DecisionSqlTemplate)=>{Object.assign(templateForm,emptyTemplate(),row||{});templateVisible.value=true}
const sourceChanged=(id?:number)=>{const source=sources.value.find(x=>x.id===id);if(source)templateForm.sourceType=source.sourceType;if(!availableMappings.value.some(x=>x.id===templateForm.mappingId))templateForm.mappingId=undefined}
const saveTemplate=async()=>{if(!await templateFormRef.value?.validate())return;templateSaving.value=true;try{templateForm.id?await DecisionSyncApi.updateTemplate(templateForm):await DecisionSyncApi.createTemplate(templateForm);message.success('模板已保存');templateVisible.value=false;await loadSync()}finally{templateSaving.value=false}}
const trigger=async(row:DecisionSqlTemplate)=>{if(!row.id)return;triggeringId.value=row.id;try{await DecisionSyncApi.trigger(row.id);message.success('同步任务已创建');await showExecutions(row)}finally{triggeringId.value=undefined}}
const showExecutions=async(row:DecisionSqlTemplate)=>{if(!row.id)return;executions.value=await DecisionSyncApi.getExecutions(row.id);executionVisible.value=true}
const retry=async(row:DecisionSyncExecution)=>{await DecisionSyncApi.retry(row.id);message.success('已创建重试任务');executions.value=await DecisionSyncApi.getExecutions(row.templateId)}
const statusTag=(status:string)=>status==='FAILED'?'danger':status==='PENDING'||status==='RUNNING'?'warning':status==='PARTIAL_SUCCESS'?'warning':'success'
const showIssues=async(row:DecisionImportBatch)=>{if(!row.id)return;currentBatchId.value=row.id;issues.value=await DecisionImportApi.getIssues(row.id);issueVisible.value=true}
const showExecutionIssues=async(row:DecisionSyncExecution)=>{if(!row.importBatchId)return;currentBatchId.value=row.importBatchId;issues.value=await DecisionImportApi.getIssues(row.importBatchId);issueVisible.value=true}
const saveBlob=(data:Blob,name:string)=>download.excel(data,name)
const exportIssues=async(row:DecisionImportBatch)=>{if(row.id)saveBlob(await DecisionImportApi.exportIssues(row.id),`quality-issues-${row.id}.csv`)}
const downloadCurrentIssues=async()=>{if(currentBatchId.value)saveBlob(await DecisionImportApi.exportIssues(currentBatchId.value),`quality-issues-${currentBatchId.value}.csv`)}
const recalculate=async(row:DecisionImportBatch)=>{if(!row.id)return;await message.confirm('确认重新执行该批次关联指标计算？');await DecisionImportApi.recalculate(row.id);message.success('重新计算完成');await loadBatches()}
const resolveIssue=async(row:DecisionDataQualityIssue)=>{const batch=await message.prompt('可选填写修正后的导入批次 ID','解决质量问题',{inputPlaceholder:'不关联批次可留空',inputPattern:/^\d*$|^$/,inputErrorMessage:'请输入数字批次 ID'});const note=await message.prompt('请输入处理说明','解决质量问题',{inputPlaceholder:'说明修正方式或核验结果'});await DecisionImportApi.resolveIssue(row.id,batch.value?Number(batch.value):undefined,note.value);message.success('问题已标记为已解决');if(currentBatchId.value)issues.value=await DecisionImportApi.getIssues(currentBatchId.value)}
const ignoreIssue=async(row:DecisionDataQualityIssue)=>{const {value}=await message.prompt('请输入忽略原因','忽略质量问题',{inputPlaceholder:'请说明该问题无需处理的依据'});await DecisionImportApi.ignoreIssue(row.id,value);message.success('问题已忽略');if(currentBatchId.value)issues.value=await DecisionImportApi.getIssues(currentBatchId.value)}
const openImport=()=>{selectedFile.value=undefined;preview.value=undefined;importVisible.value=true}
const fileChanged=(file:UploadFile)=>{selectedFile.value=file.raw;preview.value=undefined}
const formData=()=>{const data=new FormData();data.append('file',selectedFile.value as Blob);return data}
const previewFile=async()=>{if(!selectedFile.value)return;previewing.value=true;try{preview.value=await DecisionImportApi.previewExcel(formData())}finally{previewing.value=false}}
const confirmImport=async()=>{if(!selectedFile.value)return;importing.value=true;try{await DecisionImportApi.confirmExcel(formData());message.success('导入完成');importVisible.value=false;await loadBatches()}finally{importing.value=false}}
Promise.all([loadMappings(),loadBatches(),loadSync(),loadSources()])
</script>

<style scoped lang="scss">
.toolbar { display:flex; align-items:center; justify-content:space-between; gap:12px; }
</style>
