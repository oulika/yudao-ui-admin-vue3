import dayjs from 'dayjs'
import type { DecisionIndicatorSnapshot } from '@/api/decision'

export const questions: Record<string,string> = {
  MZ_DAILY_REGISTRATION_COUNT:'核对门诊排班、节假日和号源开放量，挂号不等于实际就诊。',
  HIS_ZY_IN:'结合分科入院量和可用床位核对收治压力。',
  HIS_ZY_OUT:'对照入院量与实际在院人数，核查床位周转。',
  HIS_MYJ_WAIT:'按开单科室核查未执行项目，区分预约、取消和排队。',
  HIS_ZYJ_WAIT:'核对住院待执行项目与检查资源，排查跨日执行。'
}

export function weekly(rows: DecisionIndicatorSnapshot[], end:string) {
  const days=new Map(rows.map(r=>[r.periodEndDate,r]))
  const values:number[]=[]
  const versions=new Set<number | undefined>()
  for(let i=0;i<14;i++) {
    const date=dayjs(end).subtract(i,'day').format('YYYY-MM-DD')
    const row=days.get(date)
    if(!row || row.periodStartDate!==date || row.dataStatus!=='NORMAL' ||
       row.indicatorValue==null || !Number.isFinite(Number(row.indicatorValue)))
      return {issue:date+' 缺少有效日快照'}
    versions.add(row.metricVersionId)
    values.push(Number(row.indicatorValue))
  }
  if(versions.size!==1 || versions.has(undefined) || [...versions][0]==null) return {issue:'指标版本不一致或缺失'}
  const current=values.slice(0,7).reduce((a,b)=>a+b,0)
  const previous=values.slice(7).reduce((a,b)=>a+b,0)
  const delta=current-previous
  return {current,previous,delta,change:previous>0?(100*delta/previous).toFixed(1)+'%':'基期为零或负数'}
}
