<template>
  <ContentWrap>
    <template #header><div class="header"><span>科室运营分析</span><el-button v-hasPermi="['decision:department-analysis:config']" @click="openConfig">明细查询配置</el-button></div></template>
    <el-form :model="query" inline class="filter-form">
      <el-form-item label="指标领域"><el-select v-model="query.domain" clearable class="w-150px" @change="loadMetrics"><el-option v-for="item in domains" :key="item" :label="item" :value="item" /></el-select></el-form-item>
      <el-form-item label="指标"><el-select v-model="query.metricId" filterable class="w-240px"><el-option v-for="item in metrics" :key="item.id" :label="`${item.metricName}（${item.metricCode}）`" :value="item.id" /></el-select></el-form-item>
      <el-form-item label="科室"><el-select v-model="query.deptCode" filterable class="w-220px"><el-option v-for="item in departments" :key="item.sourceCode" :label="item.displayName" :value="item.sourceCode" /></el-select></el-form-item>
      <el-form-item label="时间区间"><el-date-picker v-model="query.range" type="daterange" value-format="YYYY-MM-DD" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期" :clearable="false" /></el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="loading" @click="search">查询分析</el-button>
        <el-button v-hasPermi="['decision:department-analysis:query']" :disabled="loading" @click="openProfile">科室画像</el-button>
      </el-form-item>
    </el-form>
  </ContentWrap>

  <el-row :gutter="16" class="mb-16">
    <el-col v-for="card in summaryCards" :key="card.label" :xs="12" :sm="8" :md="4"><el-card shadow="never" class="summary-card"><div class="label">{{card.label}}</div><div class="value">{{card.value}}</div></el-card></el-col>
  </el-row>
  <el-row :gutter="16" class="mb-16">
    <el-col :xs="24" :md="16"><el-card shadow="never"><template #header>科室指标趋势</template><Echart v-if="departmentTrend.length" :height="320" :options="trendOptions"/><el-empty v-else description="暂无趋势数据"/></el-card></el-col>
    <el-col :xs="24" :md="8"><el-card shadow="never"><template #header>全院科室对比</template><Echart v-if="ranking.length" :height="320" :options="rankingOptions"/><el-empty v-else description="暂无排名数据"/></el-card></el-col>
  </el-row>

  <ContentWrap>
    <el-tabs v-model="activeTab" @tab-change="handleTabChange">
      <el-tab-pane label="科室对比" name="compare">
        <div class="header mb-16">
          <span v-if="latestDept">{{ selectedMetricName }} · {{ latestDept.periodEndDate }} 对比 {{ previousPeriod(latestDept.periodEndDate) }}</span>
          <el-select v-model="compared" multiple clearable filterable collapse-tags collapse-tags-tooltip placeholder="全部科室" style="width: 280px">
            <el-option v-for="item in comparisons" :key="item.code" :label="item.name" :value="item.code" />
          </el-select>
        </div>
        <div v-if="ranking.length && !loading" class="mb-16">
          <el-alert v-if="impact.reason" :title="impact.reason" type="info" :closable="false" />
          <el-descriptions v-else border :column="1">
            <el-descriptions-item label="全院净变化">{{ signed(impact.net) }} {{ selectedMetric?.unit }}
              <span v-if="impact.net === 0">（增减相抵或持平，不计算贡献率）</span>
            </el-descriptions-item>
            <el-descriptions-item v-for="group in drivers" :key="group.label" :label="group.label">
              <span v-if="!group.items.length">无</span>
              <el-button v-for="item in group.items" :key="item.code" link type="primary" @click="selectDepartment(item.code)">
                {{ item.name }} {{ signed(item.delta) }}
              </el-button>
            </el-descriptions-item>
          </el-descriptions>
        </div>
        <el-table :data="visibleComparisons" border max-height="500" empty-text="当前统计期暂无科室数据">
          <el-table-column prop="rank" label="全院排名" sortable width="116" />
          <el-table-column label="科室" min-width="180">
            <template #default="{ row }">
              <el-button link type="primary" @click="selectDepartment(row.code)">{{ row.name }}</el-button>
            </template>
          </el-table-column>
          <el-table-column prop="value" label="本期" sortable min-width="115" />
          <el-table-column prop="previous" label="上期" sortable min-width="115">
            <template #default="{ row }">{{ row.previous ?? '无数据' }}</template>
          </el-table-column>
          <el-table-column prop="delta" label="变化额" sortable min-width="120">
            <template #default="{ row }">{{ row.delta ?? '无数据' }}</template>
          </el-table-column>
          <el-table-column v-if="impact.net" prop="share" label="净变化贡献率" sortable min-width="160">
            <template #header><el-tooltip content="科室变化额 ÷ 全院净变化额。负值表示抵消全院变化，单科室可超过100%。"><span>净变化贡献率</span></el-tooltip></template>
            <template #default="{ row }">{{ row.share?.toFixed(2) }}%</template>
          </el-table-column>
          <el-table-column prop="growth" label="环比" sortable min-width="115">
            <template #default="{ row }">{{ row.growth == null ? '-' : row.growth.toFixed(2) + '%' }}</template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
      <el-tab-pane label="指标快照" name="snapshot">
        <el-table :data="departmentTrend" border><el-table-column prop="periodStartDate" label="开始日期" width="120"/><el-table-column prop="periodEndDate" label="结束日期" width="120"/><el-table-column prop="dimensionCode" label="科室编码" min-width="120"/><el-table-column prop="indicatorValue" label="指标值" min-width="120"/><el-table-column prop="dataStatus" label="数据状态" width="100"/></el-table>
      </el-tab-pane>
      <el-tab-pane label="原始业务明细" name="detail">
        <div class="detail-actions"><el-button v-hasPermi="['decision:department-analysis:export']" :loading="exportLoading" @click="exportDetails">导出原始明细</el-button></div>
        <el-alert v-if="detailError" :title="detailError" type="warning" :closable="false" class="mb-16"/>
        <el-table v-loading="detailLoading" :data="detailPage.rows" border max-height="520" empty-text="请选择条件并查询原始明细">
          <el-table-column v-for="column in detailPage.columns" :key="column" :prop="column" :label="column" min-width="140" show-overflow-tooltip><template #default="{row}">{{formatCell(row[column],column)}}</template></el-table-column>
        </el-table>
        <div class="pager"><el-button :disabled="detailPage.pageNo<=1" @click="changePage(-1)">上一页</el-button><span>第 {{detailPage.pageNo}} 页，查询耗时 {{detailPage.elapsedMillis||0}} ms</span><el-button :disabled="!detailPage.hasNext" @click="changePage(1)">下一页</el-button></div>
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>

  <DepartmentProfile v-if="profileVisible" :dept-code="query.deptCode" :dept-name="deptName"
    :range="query.range" :metrics="metrics" @close="profileVisible=false" @select="analyzeMetric" />
  <el-dialog v-model="configVisible" title="指标原始明细查询配置" width="860px" destroy-on-close>
    <el-alert title="仅允许 SELECT/WITH 查询；必须使用 :startDate、:endDate、:deptCode 参数。" type="info" :closable="false" class="mb-16"/>
    <el-alert v-if="configTestResult" :title="configTestResult" type="success" :closable="false" class="mb-16"/>
    <el-form :model="configForm" label-width="110px">
      <el-row :gutter="16"><el-col :span="12"><el-form-item label="指标"><el-input :model-value="selectedMetricName" disabled/></el-form-item></el-col><el-col :span="12"><el-form-item label="数据源"><el-select v-model="configForm.sourceId" filterable class="!w-100%"><el-option v-for="item in sources" :key="item.id" :label="`${item.sourceName}（${item.sourceCode}）`" :value="item.id"/></el-select></el-form-item></el-col></el-row>
      <el-form-item label="配置名称"><el-input v-model="configForm.configName"/></el-form-item>
      <el-form-item label="只读 SQL"><el-input v-model="configForm.sqlContent" type="textarea" :rows="11"/></el-form-item>
      <el-row :gutter="16"><el-col :span="8"><el-form-item label="每页条数"><el-input-number v-model="configForm.defaultPageSize" :min="1" :max="200"/></el-form-item></el-col><el-col :span="8"><el-form-item label="最大天数"><el-input-number v-model="configForm.maxRangeDays" :min="1" :max="366"/></el-form-item></el-col><el-col :span="8"><el-form-item label="超时秒数"><el-input-number v-model="configForm.queryTimeoutSeconds" :min="1" :max="300"/></el-form-item></el-col></el-row>
      <el-form-item label="状态"><el-switch v-model="configForm.status" :active-value="1" :inactive-value="0"/></el-form-item>
    </el-form>
    <template #footer><el-button :loading="configTesting" @click="testConfig">测试 SQL</el-button><el-button @click="configVisible=false">取消</el-button><el-button type="primary" :loading="configSaving" @click="saveConfig">保存</el-button></template>
  </el-dialog>
</template>

<script lang="ts" setup>
import { computed, onMounted, onActivated, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import dayjs from 'dayjs'
import { contribution } from './contribution'
import DepartmentProfile from './DepartmentProfile.vue'
import download from '@/utils/download'
import type { EChartsOption } from 'echarts'
import { useMessage } from '@/hooks/web/useMessage'
import { DecisionDashboardApi, DecisionDashboardConfigApi, DecisionDataSourceApi, DecisionDepartmentAnalysisApi, DecisionMetricApi,
  type DecisionDataSource, type DecisionDepartmentDetailPage, type DecisionDimensionCodeMapping, type DecisionIndicatorSnapshot,
  type DecisionMetric, type DecisionMetricDetailQuery } from '@/api/decision'

defineOptions({name:'DecisionDepartmentAnalysis'})
const route=useRoute(), message=useMessage(), loading=ref(false), detailLoading=ref(false), exportLoading=ref(false), configSaving=ref(false), configTesting=ref(false), configVisible=ref(false), configTestResult=ref('')
const metrics=ref<DecisionMetric[]>([]), departments=ref<DecisionDimensionCodeMapping[]>([]), sources=ref<DecisionDataSource[]>([])
const departmentTrend=ref<DecisionIndicatorSnapshot[]>([]), comparisonTrend=ref<DecisionIndicatorSnapshot[]>([]), hospitalTrend=ref<DecisionIndicatorSnapshot[]>([]), ranking=ref<DecisionIndicatorSnapshot[]>([])
const activeTab=ref('snapshot'), detailError=ref(''), selectedRule=ref<any>(null)
const domains=['OUTPATIENT','INPATIENT','SURGERY','QUALITY','FINANCE','COST','HR','OTHER']
const query=reactive<{domain:string;metricId?:number;deptCode:string;range:[string,string]}>({domain:'',metricId:undefined,deptCode:'',range:[dayjs().subtract(29,'day').format('YYYY-MM-DD'),dayjs().format('YYYY-MM-DD')]})
const detailPage=reactive<DecisionDepartmentDetailPage>({columns:[],rows:[],pageNo:1,pageSize:20,hasNext:false,elapsedMillis:0})
const configForm=reactive<DecisionMetricDetailQuery>({metricId:0,sourceId:0,configName:'',sqlContent:'',defaultPageSize:20,maxRangeDays:31,exportRowLimit:10000,queryTimeoutSeconds:30,status:1})
const selectedMetric=computed(()=>metrics.value.find(item=>item.id===query.metricId)), selectedMetricName=computed(()=>selectedMetric.value?.metricName||'')
const deptName=computed(()=>departments.value.find(item=>item.sourceCode===query.deptCode)?.displayName||query.deptCode||'-')
const latestDept=computed(()=>departmentTrend.value[departmentTrend.value.length-1])
const rankIndex=computed(()=>ranking.value.findIndex(item=>item.dimensionCode===query.deptCode))
const hospitalValue=computed(()=>{
  if(!['SUM','COUNT'].includes(selectedRule.value?.type)) return
  const total=hospitalTrend.value.find(i=>i.periodEndDate===latestDept.value?.periodEndDate && i.periodStartDate===latestDept.value?.periodStartDate)
  return total ? Number(total.indicatorValue) : ranking.value.reduce((sum,item)=>sum+Number(item.indicatorValue),0)
})
const summaryCards=computed(()=>[
  {label:'科室',value:deptName.value},{label:'本期值',value:latestDept.value?.indicatorValue??'-'},
  {label:'全院占比',value:latestDept.value&&hospitalValue.value?`${(Number(latestDept.value.indicatorValue)/hospitalValue.value*100).toFixed(2)}%`:'-'},
  {label:'全院排名',value:rankIndex.value>=0?`${rankIndex.value+1}/${ranking.value.length}`:'-'},
  {label:'环比',value:periodChange()},{label:'同比',value:yearOnYear()}
])
const trendOptions=computed<EChartsOption>(()=>({grid:{left:25,right:20,top:20,bottom:30,containLabel:true},tooltip:{trigger:'axis'},xAxis:{type:'category',data:departmentTrend.value.map(i=>dateText(i.periodEndDate))},yAxis:{type:'value',name:selectedMetric.value?.unit},series:[{type:'line',smooth:true,data:departmentTrend.value.map(i=>i.indicatorValue)}]}))
const rankingOptions=computed<EChartsOption>(()=>({grid:{left:15,right:20,top:15,bottom:25,containLabel:true},tooltip:{trigger:'axis'},xAxis:{type:'value'},yAxis:{type:'category',data:ranking.value.map(i=>departments.value.find(d=>d.sourceCode===i.dimensionCode)?.displayName||i.dimensionCode).reverse()},series:[{type:'bar',data:ranking.value.map(i=>i.indicatorValue).reverse()}]}))
function dateText(v:any){return Array.isArray(v)?v.map((x:any,i:number)=>i?String(x).padStart(2,'0'):x).join('-'):String(v||'')}
function normalize(i:DecisionIndicatorSnapshot){return {...i,periodStartDate:dateText(i.periodStartDate),periodEndDate:dateText(i.periodEndDate)}}
function rate(current?:DecisionIndicatorSnapshot,previous?:DecisionIndicatorSnapshot){return current&&previous&&Number(previous.indicatorValue)!==0?`${((Number(current.indicatorValue)-Number(previous.indicatorValue))/Number(previous.indicatorValue)*100).toFixed(2)}%`:'-'}
function previousPeriod(date:string, yearly=false){
  const period=selectedMetric.value?.aggregationPeriod
  const current=dayjs(date)
  let prior=yearly||period==='YEAR'?current.subtract(1,'year'):period==='DAY'?current.subtract(1,'day'):period==='WEEK'?current.subtract(1,'week'):current.subtract(period==='QUARTER'?3:1,'month')
  if(['MONTH','QUARTER','YEAR'].includes(period||'') && current.date()===current.daysInMonth()) prior=prior.endOf('month')
  return prior.format('YYYY-MM-DD')
}
function periodChange(){if(!latestDept.value)return '-';return rate(latestDept.value,comparisonTrend.value.find(i=>i.periodEndDate===previousPeriod(latestDept.value!.periodEndDate)))}
function yearOnYear(){if(!latestDept.value)return '-';const target=previousPeriod(latestDept.value.periodEndDate,true);return rate(latestDept.value,comparisonTrend.value.find(i=>i.periodEndDate===target))}
const loadMetrics=async()=>{metrics.value=(await DecisionMetricApi.getList(query.domain||undefined)).filter(i=>i.status===1);if(!metrics.value.some(i=>i.id===query.metricId))query.metricId=undefined}
const priorRows = ref<DecisionIndicatorSnapshot[]>([])
const impact = computed(() => contribution(ranking.value, priorRows.value, hospitalTrend.value, selectedRule.value?.type))
const signed = (value?: number | null) => value == null ? '-' : (value > 0 ? '+' : '') + value
const compared = ref<string[]>([])
const profileVisible = ref(false)
function openProfile() {
  if (!query.deptCode) return message.warning('请先选择科室')
  if (dayjs(query.range[1]).diff(query.range[0], 'day') >= 366) return message.warning('画像统计区间最长为366天')
  profileVisible.value = true
}
function analyzeMetric(id: number) {
  profileVisible.value = false
  query.metricId = id
  activeTab.value = 'snapshot'
  search()
}
watch(() => [query.metricId, query.deptCode, ...query.range], () => {
  compared.value = []
  ranking.value = []
  priorRows.value = []
  comparisonTrend.value = []
  departmentTrend.value = []
  hospitalTrend.value = []
  detailPage.rows = []
  detailPage.columns = []
})
const comparisons = computed(() => {
  const prior = new Map(priorRows.value.map(item => [item.dimensionCode, item]))
  return ranking.value.map((item, index) => {
    const code = item.dimensionCode!
    const name = departments.value.find(d => d.sourceCode === code)?.displayName || code
    const old = prior.get(code)
    const value = Number(item.indicatorValue)
    const previous = old && old.metricVersionId === item.metricVersionId ? Number(old.indicatorValue) : null
    const delta = previous == null ? null : Number((value - previous).toFixed(6))
    return { code, name, rank: index + 1, value, previous, delta,
      share: impact.value.net && delta != null ? delta / impact.value.net * 100 : undefined,
      growth: previous && delta != null ? delta / previous * 100 : null }
  })
})
const drivers = computed(() => [1, -1].map(direction => ({
  label: direction === 1 ? '全院增量前三' : '全院减量前三',
  items: comparisons.value.filter(row => direction * Number(row.delta) > 0)
    .sort((a, b) => direction * (Number(b.delta) - Number(a.delta))).slice(0, 3)
})))
const visibleComparisons = computed(() => comparisons.value.filter(item =>
  !compared.value.length || compared.value.includes(item.code)))
function selectDepartment(code: string) {
  query.deptCode = code
  activeTab.value = 'snapshot'
  search()
}
const search=async()=>{if(!query.metricId||!query.deptCode)return message.warning('请选择指标和科室');selectedRule.value=null;loading.value=true;try{const [startDate,endDate]=query.range;const historyStart=dayjs(startDate).subtract(1,'year').format('YYYY-MM-DD');const [dept,hospital]=await Promise.all([DecisionDashboardApi.getTrend(query.metricId,{dimensionType:'DEPT',dimensionCode:query.deptCode,startDate:historyStart,endDate}),DecisionDashboardApi.getTrend(query.metricId,{startDate:previousPeriod(startDate),endDate})]);comparisonTrend.value=dept.map(normalize).sort((a,b)=>a.periodEndDate.localeCompare(b.periodEndDate));departmentTrend.value=comparisonTrend.value.filter(i=>i.periodEndDate>=startDate&&i.periodEndDate<=endDate);hospitalTrend.value=hospital.map(normalize).filter(i=>!i.dimensionType&&!i.dimensionCode&&i.periodEndDate<=endDate).sort((a,b)=>a.periodEndDate.localeCompare(b.periodEndDate));const period=departmentTrend.value.at(-1)?.periodEndDate;ranking.value=hospital.map(normalize).filter(i=>i.dimensionType==='DEPT'&&i.dimensionCode&&i.periodEndDate===period&&i.periodStartDate===latestDept.value?.periodStartDate).sort((a,b)=>Number(b.indicatorValue)-Number(a.indicatorValue));priorRows.value=period?hospital.map(normalize).filter(i=>i.dimensionType==='DEPT'&&i.periodEndDate===previousPeriod(period)):[];
const versions=await DecisionMetricApi.getVersions(query.metricId)
const version=versions.find(v=>v.id===latestDept.value?.metricVersionId)
try { selectedRule.value=version?JSON.parse(version.calculationRule):null } catch { selectedRule.value=null }
detailPage.pageNo=1
detailPage.rows=[]
detailPage.columns=[]
if(activeTab.value==='detail') await loadDetails()
} finally {loading.value=false}}
const loadDetails=async()=>{if(!query.metricId||!query.deptCode)return;detailLoading.value=true;detailError.value='';try{const [startDate,endDate]=query.range;const data=await DecisionDepartmentAnalysisApi.getDetailPage({metricId:query.metricId,deptCode:query.deptCode,startDate,endDate,pageNo:detailPage.pageNo,pageSize:detailPage.pageSize});Object.assign(detailPage,data)}catch(e:any){detailPage.columns=[];detailPage.rows=[];detailPage.hasNext=false;detailError.value=e?.msg||e?.message||'原始明细查询失败'}finally{detailLoading.value=false}}
const exportDetails=async()=>{if(!query.metricId||!query.deptCode)return message.warning('请选择指标和科室');exportLoading.value=true;try{const [startDate,endDate]=query.range;const data=await DecisionDepartmentAnalysisApi.exportDetails({metricId:query.metricId,deptCode:query.deptCode,startDate,endDate});download.excel(data,`${selectedMetricName.value}-${deptName.value}-原始明细.xlsx`)}finally{exportLoading.value=false}}
const handleTabChange=()=>{if(activeTab.value==='detail')loadDetails()};const changePage=(step:number)=>{detailPage.pageNo+=step;loadDetails()}
const formatCell=(value:any,column='')=>{if(value==null)return '';if(Array.isArray(value)){if(value.length>=6)return dayjs(new Date(value[0],value[1]-1,value[2],value[3],value[4],value[5])).format('YYYY-MM-DD HH:mm:ss');return dateText(value)}if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}[T ]/.test(value))return dayjs(value).format('YYYY-MM-DD HH:mm:ss');if(typeof value==='number'&&value>100000000000&&/(date|time|日期|时间|rq|sj)$/i.test(column))return dayjs(value).format('YYYY-MM-DD HH:mm:ss');return String(value)}
const openConfig=async()=>{if(!query.metricId)return message.warning('请先选择指标');configTestResult.value='';sources.value=await DecisionDataSourceApi.getList();const old=await DecisionDepartmentAnalysisApi.getDetailConfig(query.metricId);Object.assign(configForm,{id:undefined,metricId:query.metricId,sourceId:sources.value[0]?.id||0,configName:`${selectedMetricName.value}原始明细`,sqlContent:'',defaultPageSize:20,maxRangeDays:31,exportRowLimit:10000,queryTimeoutSeconds:30,status:1},old||{});configVisible.value=true}
const testConfig=async()=>{if(!query.metricId||!query.deptCode||!configForm.sourceId||!configForm.sqlContent.trim())return message.warning('请先选择指标、科室并完整填写配置');configTesting.value=true;configTestResult.value='';try{const [startDate,endDate]=query.range;const data=await DecisionDepartmentAnalysisApi.testDetailConfig(configForm,{metricId:query.metricId,deptCode:query.deptCode,startDate,endDate});configTestResult.value=`测试成功：返回 ${data.rows.length} 行、${data.columns.length} 个字段，耗时 ${data.elapsedMillis} ms`}finally{configTesting.value=false}}
const saveConfig=async()=>{if(!configForm.sourceId||!configForm.sqlContent.trim())return message.warning('请完整填写数据源和只读 SQL');configSaving.value=true;try{await DecisionDepartmentAnalysisApi.saveDetailConfig(configForm);message.success('明细查询配置已保存');configVisible.value=false}finally{configSaving.value=false}}
let initialized = false
let lastRoute = ''
async function applyRoute() {
  if (!initialized || lastRoute === route.fullPath) return
  lastRoute = route.fullPath
  if (!route.query.metricId || !route.query.deptCode) return
  query.domain = ''
  query.metricId = Number(route.query.metricId)
  if (!selectedMetric.value) await loadMetrics()
  if (!selectedMetric.value) return
  query.deptCode = String(route.query.deptCode)
  if (route.query.startDate && route.query.endDate) query.range = [String(route.query.startDate), String(route.query.endDate)]
  compared.value = []
  activeTab.value = 'compare'
  await search()
}
onMounted(async () => {
  await Promise.all([loadMetrics(), DecisionDashboardConfigApi.getMappings('DEPT',1).then(v => departments.value=v)])
  initialized = true
  await applyRoute()
})
onActivated(applyRoute)
</script>
<style scoped lang="scss">.header{display:flex;align-items:center;justify-content:space-between}.filter-form{margin-bottom:-18px}.summary-card{min-height:104px}.summary-card .label{color:var(--el-text-color-secondary);font-size:13px}.summary-card .value{margin-top:12px;font-size:24px;font-weight:600}.detail-actions{display:flex;justify-content:flex-end;margin-bottom:12px}.pager{display:flex;align-items:center;justify-content:flex-end;gap:14px;margin-top:16px}@media(max-width:768px){.filter-form :deep(.el-form-item),.filter-form :deep(.el-select),.filter-form :deep(.el-date-editor){width:100%!important}.summary-card{margin-bottom:12px}}</style>
