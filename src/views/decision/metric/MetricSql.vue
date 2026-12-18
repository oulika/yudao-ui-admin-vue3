<template>
  <el-drawer :model-value="true" :title="metric.metricName + ' · 来源 SQL'" size="min(920px, 96%)"
    :close-on-click-modal="false" @closed="emit('close')">
    <div v-loading="busy">
      <el-alert v-if="error" type="error" :title="error" :closable="false" />
      <template v-else-if="!busy || saving">
        <details v-for="v in versions" :key="v.id" class="mb-12px">
          <summary>口径 {{ v.versionNo }} · {{ v.status===1?'已发布':'草稿' }}</summary>
          <p>{{ v.definition }}</p>
          <code>{{ v.calculationRule }}</code>
        </details>
        <el-select v-if="links.length" v-model="selected" class="w-full" :disabled="saving || dirty" @change="selectTemplate">
          <el-option v-for="item in links" :key="item.id" :label="item.templateName" :value="item.id" />
        </el-select>
        <el-alert v-else-if="!creating" title="未匹配到固定指标映射或内置共享 SQL。派生指标请查看口径与版本，Excel 指标请检查导入治理中的映射。" type="info" :closable="false" />
        <el-button v-if="!links.length && !creating && metric.sourceType==='SQLSERVER' && metric.aggregationPeriod==='DAY'" class="mt-12px" @click="newSql">新增按科室汇总的日指标 SQL</el-button>
        <template v-if="current || creating">
          <p v-if="current">{{ current.templateCode }} · {{ current.status!==1?'停用':current.scheduleEnabled===1?'定时 '+current.scheduleCron:'手动同步' }}</p>
          <el-alert v-if="shared.length" type="warning" :closable="false" :title="'共享 SQL，修改影响：'+shared.join('、')" />
          <el-select v-model="sourceId" class="mt-12px w-full" placeholder="选择数据源" :disabled="!!mapping?.sourceId || saving">
            <el-option v-for="s in sources.filter(s=>s.sourceType===(current?.sourceType || 'SQLSERVER'))" :key="s.id" :value="s.id" :label="s.sourceName" :disabled="s.status!==1" />
          </el-select>
          <p v-if="creating">SQL Server 示例：按挂号日、科室汇总昨日有效挂号。请替换业务逻辑并保留输出列名；已汇总人次在口径与版本中选 SUM，不选 COUNT。</p>
          <p>只读查询 · {{ mapping?.mappingName || '新建日指标映射' }} → decision_fact</p>
          <el-input v-model="sql" type="textarea" :rows="16" :disabled="saving" spellcheck="false" />
          <details><summary>字段映射 · 指标 ID {{ metric.id }}</summary><pre>{{ JSON.stringify(fields,null,2) }}</pre></details>
          <el-button type="primary" :loading="saving" :disabled="!sourceId || !sql.trim() || !dirty" @click="save">
            {{ creating ? '保存为手动同步模板' : '保存修改' }}
          </el-button>
          <el-button :disabled="saving" @click="selectTemplate">撤销编辑</el-button>
        </template>
      </template>
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { DecisionMetricApi, type DecisionMetricVersion, DecisionDataSourceApi, DecisionMappingApi, DecisionSyncApi,
  type DecisionDataMapping, type DecisionDataSource, type DecisionMetric, type DecisionSqlTemplate } from '@/api/decision'
const props = defineProps<{ metric: DecisionMetric; metrics: DecisionMetric[] }>()
const emit = defineEmits(['close'])
const message = useMessage()
const busy = ref(false), saving = ref(false), creating = ref(false), error = ref('')
const sources = ref<DecisionDataSource[]>([]), maps = ref<DecisionDataMapping[]>([]), templates = ref<DecisionSqlTemplate[]>([])
const versions=ref<DecisionMetricVersion[]>([])
const selected = ref<number>(), sourceId = ref<number>(), sql = ref('')
const draftFields = { metric_id:'$'+props.metric.id, occur_date:'occur_date', period_type:'$DAY',
  dimension_type:'$DEPT', dimension_code:'dimension_code', numeric_value:'numeric_value', source_record_key:'source_record_key' }
function binding(m?: DecisionDataMapping) {
  try { return JSON.parse(m?.mappingJson || '{}').fields || {} } catch { return {} }
}
function ids(t: DecisionSqlTemplate) {
  const m = maps.value.find(x=>x.id===t.mappingId)
  if (m?.targetTable!=='decision_fact') return []
  const field = binding(m).metric_id
  if (field==='metric_id') {
    // Built-in HIS queries project grouped measures via CROSS APPLY and actual executions via UNION ALL.
    const matches=t.sqlContent.matchAll(/(?:\(\s*(\d+)\s*,\s*s\.\w+\s*\)|UNION\s+ALL\s+SELECT\s+(\d+)\s*,\s*CAST\(h\.ZXRQ)/gi)
    return [...new Set(Array.from(matches,x=>Number(x[1] || x[2])))]
  }
  return /^\$\d+$/.test(field) ? [Number(field.slice(1))] : []
}
const links = computed(()=>templates.value.filter(t=>ids(t).includes(Number(props.metric.id))))
const current = computed(()=>links.value.find(t=>t.id===selected.value))
const mapping = computed(()=>maps.value.find(x=>x.id===current.value?.mappingId))
const fields = computed(()=>creating.value ? draftFields : binding(mapping.value))
const shared = computed(()=>{
  const keys = current.value ? ids(current.value) : []
  return keys.length>1 ? keys.map(id=>props.metrics.find(m=>m.id===id)?.metricName || '#'+id) : []
})
const dirty = computed(()=>creating.value || sql.value!==current.value?.sqlContent || sourceId.value!==current.value?.sourceId)
function selectTemplate() {
  creating.value=false
  sql.value=current.value?.sqlContent || ''
  sourceId.value=current.value?.sourceId || mapping.value?.sourceId
}
async function load() {
  busy.value=true
  try {
    const [a,b,c,rules]=await Promise.all([DecisionDataSourceApi.getList(),DecisionMappingApi.getList(),DecisionSyncApi.getTemplates(),DecisionMetricApi.getVersions(props.metric.id!)])
    versions.value=rules
    sources.value=a; maps.value=b; templates.value=c
    selected.value=links.value[0]?.id
    selectTemplate()
  } catch { error.value='来源读取失败，请核对数据源与导入治理权限' }
  finally { busy.value=false }
}
function newSql() {
  creating.value=true
  sql.value=`WITH visits AS (
  SELECT CAST(GHSJ AS date) AS occur_date,
    COALESCE(NULLIF(LTRIM(RTRIM(CONVERT(varchar(64),KSDM))),''),'UNKNOWN') AS dimension_code,
    THBZ
  FROM dbo.MS_GHMX
  WHERE GHSJ >= DATEADD(day,-1,CAST(GETDATE() AS date))
    AND GHSJ < CAST(GETDATE() AS date)
)
SELECT occur_date, dimension_code,
  SUM(CASE WHEN THBZ=0 THEN 1 ELSE 0 END) AS numeric_value,
  CONVERT(varchar(10),occur_date,23)+'|'+dimension_code AS source_record_key
FROM visits
GROUP BY occur_date, dimension_code`
}
async function save() {
  if (!sourceId.value || saving.value) return
  saving.value=true
  try {
    const t=current.value
    if (t) {
      await message.confirm('保存后下次执行使用新 SQL，历史数据不会自动重算。确认修改'+(shared.value.length?'共享':'')+'模板？')
      const latest=(await DecisionSyncApi.getTemplates()).find(x=>x.id===t.id)
      if (!latest || latest.sqlContent!==t.sqlContent || latest.mappingId!==t.mappingId || latest.sourceId!==t.sourceId)
        return message.error('模板已变化，请重新打开')
      await DecisionSyncApi.updateTemplate({...latest,sourceId:sourceId.value,sqlContent:sql.value})
    } else {
      const code='METRIC_DAY_'+props.metric.id
      const requiredFields=['metric_id','occur_date','dimension_code','numeric_value','source_record_key']
      const mappingJson=JSON.stringify({fields:draftFields,keyFields:['metric_id','source_record_key'],requiredFields,
        types:{metric_id:'LONG',occur_date:'DATE',numeric_value:'DECIMAL',source_record_key:'STRING'}})
      const existing=(await DecisionMappingApi.getList()).find(m=>m.mappingCode===code)
      if (existing && (existing.sourceId!==sourceId.value || existing.mappingJson!==mappingJson || existing.targetTable!=='decision_fact'))
        return message.error('已存在不同配置的映射，请在导入治理核对 '+code)
      const mappingId=existing?.id || await DecisionMappingApi.create({mappingCode:code,mappingName:props.metric.metricName,
        sourceId:sourceId.value,targetTable:'decision_fact',mappingJson,requiredColumns:requiredFields.join(','),status:1})
      await DecisionSyncApi.createTemplate({templateCode:code+'_SYNC',templateName:props.metric.metricName,
        sourceId:sourceId.value,sourceType:'SQLSERVER',mappingId,sqlContent:sql.value,scheduleEnabled:0,status:1,versionNo:'1.0'})
    }
    message.success('已保存，请在导入治理中核对执行结果')
    await load()
  } finally { saving.value=false }
}
load()
</script>
