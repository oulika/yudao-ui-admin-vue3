<template>
  <ContentWrap>
    <template #header><div class="toolbar"><span>成本分摊规则</span><div><el-button v-hasPermi="['decision:cost:execute']" @click="openExecute">执行月度分摊</el-button><el-button v-hasPermi="['decision:cost:write']" type="primary" @click="openRule()">新增规则</el-button></div></div></template>
    <el-alert title="同一费用科目下，启用规则的分配比例合计必须为 100%。已生成的月份不可重复执行。" type="info" :closable="false" class="mb-16px" />
    <el-table v-loading="loading" :data="rules" border>
      <el-table-column prop="ruleCode" label="规则编码" width="130" /><el-table-column prop="ruleName" label="规则名称" min-width="150" /><el-table-column prop="subjectCode" label="费用科目" width="130" />
      <el-table-column label="目标科室" min-width="140"><template #default="{ row }">{{ deptName(row.targetDeptId) }}</template></el-table-column>
      <el-table-column label="分配比例" width="120"><template #default="{ row }">{{ percent(row.allocationRatio) }}</template></el-table-column>
      <el-table-column label="状态" width="90"><template #default="{ row }"><el-tag :type="row.status === 1 ? 'success' : 'info'">{{ row.status === 1 ? '启用' : '停用' }}</el-tag></template></el-table-column>
      <el-table-column prop="remark" label="备注" min-width="180" show-overflow-tooltip /><el-table-column label="操作" width="90" fixed="right"><template #default="{ row }"><el-button v-hasPermi="['decision:cost:write']" link type="primary" @click="openRule(row)">编辑</el-button></template></el-table-column>
    </el-table>
  </ContentWrap>
  <ContentWrap>
    <template #header><span>分摊批次</span></template>
    <el-table :data="batches" border>
      <el-table-column prop="periodMonth" label="月份" width="110" /><el-table-column prop="status" label="状态" width="100"><template #default="{ row }"><el-tag :type="row.status === 'SUCCESS' ? 'success' : 'danger'">{{ row.status }}</el-tag></template></el-table-column>
      <el-table-column label="来源支出（元）" width="160" align="right"><template #default="{ row }">{{ money(row.sourceAmount) }}</template></el-table-column>
      <el-table-column label="已分摊（元）" width="160" align="right"><template #default="{ row }">{{ money(row.allocatedAmount) }}</template></el-table-column>
      <el-table-column prop="createTime" label="执行时间" width="180" :formatter="dateFormatter" /><el-table-column label="操作" width="100"><template #default="{ row }"><el-button link type="primary" @click="viewDetails(row)">查看明细</el-button></template></el-table-column>
    </el-table>
  </ContentWrap>
  <el-dialog v-model="ruleVisible" :title="ruleForm.id ? '编辑分摊规则' : '新增分摊规则'" width="620px" destroy-on-close>
    <el-form ref="ruleRef" :model="ruleForm" :rules="ruleRules" label-width="95px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="规则编码" prop="ruleCode"><el-input v-model="ruleForm.ruleCode" /></el-form-item></el-col><el-col :span="12"><el-form-item label="规则名称" prop="ruleName"><el-input v-model="ruleForm.ruleName" /></el-form-item></el-col></el-row>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="费用科目" prop="subjectCode"><el-input v-model="ruleForm.subjectCode" /></el-form-item></el-col><el-col :span="12"><el-form-item label="目标科室" prop="targetDeptId"><el-select v-model="ruleForm.targetDeptId" filterable class="!w-100%"><el-option v-for="dept in departments" :key="dept.id" :label="dept.deptName" :value="dept.id" /></el-select></el-form-item></el-col></el-row>
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="分配比例" prop="allocationRatio"><el-input-number v-model="ruleForm.allocationRatio" :min="0.00000001" :max="1" :step="0.01" :precision="8" class="!w-100%" /></el-form-item></el-col><el-col :span="12"><el-form-item label="状态"><el-radio-group v-model="ruleForm.status"><el-radio :value="1">启用</el-radio><el-radio :value="0">停用</el-radio></el-radio-group></el-form-item></el-col></el-row>
      <el-form-item label="备注"><el-input v-model="ruleForm.remark" type="textarea" :rows="3" /></el-form-item>
    </el-form>
    <template #footer><el-button @click="ruleVisible=false">取消</el-button><el-button v-hasPermi="['decision:cost:write']" type="primary" :loading="saving" @click="saveRule">保存</el-button></template>
  </el-dialog>
  <el-dialog v-model="executeVisible" title="执行月度成本分摊" width="420px"><el-form label-width="80px"><el-form-item label="统计月份"><el-date-picker v-model="executeMonth" type="month" value-format="YYYY-MM" class="!w-100%" /></el-form-item></el-form><template #footer><el-button @click="executeVisible=false">取消</el-button><el-button v-hasPermi="['decision:cost:execute']" type="primary" :loading="saving" @click="execute">执行分摊</el-button></template></el-dialog>
  <el-dialog v-model="detailVisible" :title="detailTitle" width="760px"><el-table :data="details" border><el-table-column prop="subjectCode" label="费用科目" /><el-table-column label="目标科室"><template #default="{ row }">{{ deptName(row.targetDeptId) }}</template></el-table-column><el-table-column label="分配比例"><template #default="{ row }">{{ percent(row.allocationRatio) }}</template></el-table-column><el-table-column label="分摊金额（元）" align="right"><template #default="{ row }">{{ money(row.allocatedAmount) }}</template></el-table-column></el-table></el-dialog>
</template>
<script lang="ts" setup>
import { reactive, ref } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { dateFormatter } from '@/utils/formatTime'
import { DecisionCostApi, DecisionDimensionApi, type DecisionCostAllocationBatch, type DecisionCostAllocationDetail, type DecisionCostAllocationRule, type DecisionDept } from '@/api/decision'
defineOptions({ name: 'DecisionCostAllocation' })
const message=useMessage(), loading=ref(false), saving=ref(false), rules=ref<DecisionCostAllocationRule[]>([]), batches=ref<DecisionCostAllocationBatch[]>([]), details=ref<DecisionCostAllocationDetail[]>([]), departments=ref<DecisionDept[]>([])
const ruleVisible=ref(false), executeVisible=ref(false), detailVisible=ref(false), detailTitle=ref('分摊明细'), executeMonth=ref(''), ruleRef=ref<FormInstance>()
const emptyRule=():DecisionCostAllocationRule=>({ruleCode:'',ruleName:'',subjectCode:'',targetDeptId:undefined as unknown as number,allocationRatio:0,status:1,remark:''})
const ruleForm=reactive<DecisionCostAllocationRule>(emptyRule())
const ruleRules:FormRules={ruleCode:[{required:true,message:'请输入规则编码'}],ruleName:[{required:true,message:'请输入规则名称'}],subjectCode:[{required:true,message:'请输入费用科目'}],targetDeptId:[{required:true,message:'请选择目标科室'}],allocationRatio:[{required:true,message:'请输入分配比例'}]}
const deptName=(id:number)=>departments.value.find(item=>item.id===id)?.deptName||'-', percent=(value:number)=>`${(Number(value||0)*100).toFixed(2)}%`, money=(value:number)=>Number(value||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const load=async()=>{loading.value=true;try{[rules.value,batches.value]=await Promise.all([DecisionCostApi.getRules(),DecisionCostApi.getBatches()])}finally{loading.value=false}}
const openRule=(row?:DecisionCostAllocationRule)=>{Object.assign(ruleForm,emptyRule(),row||{});ruleVisible.value=true}
const saveRule=async()=>{if(!await ruleRef.value?.validate())return;saving.value=true;try{ruleForm.id?await DecisionCostApi.updateRule(ruleForm):await DecisionCostApi.createRule(ruleForm);message.success('保存成功');ruleVisible.value=false;await load()}finally{saving.value=false}}
const openExecute=()=>{executeMonth.value='';executeVisible.value=true}
const execute=async()=>{if(!executeMonth.value)return message.warning('请选择统计月份');saving.value=true;try{await DecisionCostApi.execute(executeMonth.value);message.success('分摊完成');executeVisible.value=false;await load()}finally{saving.value=false}}
const viewDetails=async(row:DecisionCostAllocationBatch)=>{details.value=await DecisionCostApi.getDetails(row.id);detailTitle.value=`${row.periodMonth} 分摊明细`;detailVisible.value=true}
const initialize=async()=>{departments.value=await DecisionDimensionApi.getDeptList();await load()};initialize()
</script>
<style scoped lang="scss">.toolbar{display:flex;align-items:center;justify-content:space-between}</style>
