<template>
  <ContentWrap>
    <template #header>质量事件管理</template>
    <div class="toolbar">
      <el-radio-group v-model="status" @change="load">
        <el-radio-button label="">全部</el-radio-button><el-radio-button label="OPEN">待处理</el-radio-button>
        <el-radio-button label="HANDLING">处理中</el-radio-button><el-radio-button label="REVIEWED">已复核</el-radio-button>
        <el-radio-button label="CLOSED">已关闭</el-radio-button>
      </el-radio-group>
      <div><el-button @click="load">刷新</el-button><el-button type="primary" v-hasPermi="['decision:quality:create']" @click="openCreate">登记事件</el-button></div>
    </div>
    <el-table v-loading="loading" :data="events" border>
      <el-table-column prop="eventNo" label="事件编号" min-width="130" /><el-table-column prop="eventType" label="事件类型" min-width="120" />
      <el-table-column prop="eventTitle" label="事件名称" min-width="180" show-overflow-tooltip />
      <el-table-column label="发生科室" min-width="120"><template #default="{ row }">{{ deptName(row.deptId) }}</template></el-table-column>
      <el-table-column prop="occurTime" label="发生时间" min-width="170" :formatter="dateFormatter" />
      <el-table-column label="等级" width="90"><template #default="{ row }"><el-tag :type="severityType(row.severity)">{{ row.severity }}</el-tag></template></el-table-column>
      <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="statusType(row.status)">{{ statusText(row.status) }}</el-tag></template></el-table-column>
      <el-table-column prop="handlingOpinion" label="处理意见" min-width="180" show-overflow-tooltip />
      <el-table-column prop="reviewedTime" label="复核时间" min-width="170" :formatter="dateFormatter" />
      <el-table-column label="操作" width="190" fixed="right"><template #default="{ row }">
        <el-button v-if="row.status === 'OPEN' || row.status === 'HANDLING'" link type="primary" v-hasPermi="['decision:quality:handle']" @click="openHandle(row)">处理</el-button>
        <el-button v-if="row.status === 'HANDLING'" link type="success" v-hasPermi="['decision:quality:review']" @click="review(row)">复核</el-button>
        <el-button v-if="row.status === 'REVIEWED'" link type="danger" v-hasPermi="['decision:quality:close']" @click="close(row)">关闭</el-button>
      </template></el-table-column>
    </el-table>
  </ContentWrap>
  <el-dialog v-model="dialogVisible" title="登记质量事件" width="600px" destroy-on-close>
    <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="事件编号" prop="eventNo"><el-input v-model="form.eventNo" /></el-form-item></el-col><el-col :span="12"><el-form-item label="事件类型" prop="eventType"><el-input v-model="form.eventType" /></el-form-item></el-col></el-row>
      <el-form-item label="事件名称" prop="eventTitle"><el-input v-model="form.eventTitle" /></el-form-item>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="发生科室"><el-select v-model="form.deptId" clearable class="!w-100%"><el-option v-for="dept in depts" :key="dept.id" :label="dept.deptName" :value="dept.id" /></el-select></el-form-item></el-col><el-col :span="12"><el-form-item label="事件等级" prop="severity"><el-select v-model="form.severity" class="!w-100%"><el-option v-for="level in severities" :key="level" :label="level" :value="level" /></el-select></el-form-item></el-col></el-row>
      <el-form-item label="发生时间" prop="occurTime"><el-date-picker v-model="form.occurTime" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" class="!w-100%" /></el-form-item>
      <el-form-item label="事件说明"><el-input v-model="form.remark" type="textarea" :rows="3" maxlength="1000" show-word-limit /></el-form-item>
    </el-form><template #footer><el-button @click="dialogVisible=false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存</el-button></template>
  </el-dialog>
  <el-dialog v-model="handleVisible" title="事件处理" width="560px">
    <el-form label-width="100px"><el-form-item label="处理意见" required><el-input v-model="handleForm.opinion" type="textarea" :rows="5" maxlength="2000" show-word-limit /></el-form-item><el-form-item label="整改附件"><el-input v-model="handleForm.rectificationFiles" type="textarea" :rows="2" placeholder="填写附件地址，多个地址用逗号分隔" /></el-form-item></el-form>
    <template #footer><el-button @click="handleVisible=false">取消</el-button><el-button type="primary" :disabled="!handleForm.opinion.trim()" @click="submitHandle">提交处理</el-button></template>
  </el-dialog>
</template>
<script setup lang="ts">
import { reactive, ref } from 'vue'
import { dateFormatter } from '@/utils/formatTime'
import type { FormInstance, FormRules } from 'element-plus'
import { DecisionDimensionApi, DecisionQualityEventApi, type DecisionDept, type DecisionQualityEvent } from '@/api/decision'
defineOptions({ name: 'DecisionQualityEvent' })
const message=useMessage(), loading=ref(false), saving=ref(false), dialogVisible=ref(false), handleVisible=ref(false), status=ref('')
const events=ref<DecisionQualityEvent[]>([]), depts=ref<DecisionDept[]>([]), formRef=ref<FormInstance>(), severities=['LOW','MEDIUM','HIGH','CRITICAL']
const emptyForm=():DecisionQualityEvent=>({eventNo:'',eventType:'',eventTitle:'',occurTime:'',severity:'MEDIUM',remark:''})
const form=reactive<DecisionQualityEvent>(emptyForm()), handleForm=reactive({id:0,opinion:'',rectificationFiles:''})
const rules:FormRules={eventNo:[{required:true,message:'请填写事件编号'}],eventType:[{required:true,message:'请填写事件类型'}],eventTitle:[{required:true,message:'请填写事件名称'}],occurTime:[{required:true,message:'请选择发生时间'}],severity:[{required:true,message:'请选择事件等级'}]}
const load=async()=>{loading.value=true;try{events.value=await DecisionQualityEventApi.getList(status.value||undefined)}finally{loading.value=false}}
const openCreate=()=>{Object.assign(form,emptyForm());dialogVisible.value=true}
const save=async()=>{if(!await formRef.value?.validate())return;saving.value=true;try{await DecisionQualityEventApi.create(form);message.success('质量事件已登记');dialogVisible.value=false;await load()}finally{saving.value=false}}
const openHandle=(row:DecisionQualityEvent)=>{Object.assign(handleForm,{id:row.id,opinion:row.handlingOpinion||'',rectificationFiles:row.rectificationFiles||''});handleVisible.value=true}
const submitHandle=async()=>{await DecisionQualityEventApi.handle(handleForm.id,handleForm.opinion,handleForm.rectificationFiles||undefined);message.success('处理记录已提交');handleVisible.value=false;await load()}
const review=async(row:DecisionQualityEvent)=>{const approved=await message.confirm('确认整改结果通过复核？取消后可选择退回处理。').then(()=>true).catch(()=>false);await DecisionQualityEventApi.review(row.id as number,approved?'APPROVED':'REJECTED');message.success(approved?'复核已通过':'已退回重新处理');await load()}
const close=async(row:DecisionQualityEvent)=>{await message.confirm('确认关闭该质量事件？');await DecisionQualityEventApi.close(row.id as number);message.success('事件已关闭');await load()}
const deptName=(id?:number)=>id?depts.value.find(x=>x.id===id)?.deptName||'-':'全院'
const severityType=(v:string)=>v==='CRITICAL'||v==='HIGH'?'danger':v==='MEDIUM'?'warning':'info'
const statusType=(v?:string)=>v==='OPEN'?'danger':v==='HANDLING'?'warning':v==='REVIEWED'?'success':'info'
const statusText=(v?:string)=>({OPEN:'待处理',HANDLING:'处理中',REVIEWED:'已复核',CLOSED:'已关闭'}[v||'']||'-')
Promise.all([load(),DecisionDimensionApi.getDeptList()]).then(([,items])=>{depts.value=items})
</script>
<style scoped lang="scss">.toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}</style>
