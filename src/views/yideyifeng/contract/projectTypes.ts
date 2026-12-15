import { shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import { getIntDictOptions } from '@/utils/dict'
import { getSimpleDictDataList, type DictDataVO } from '@/api/system/dict/dict.data'

const defaults = ['建设', '服务', '其他'].map((label, index) => ({ label, value: index + 1 }))

const dictType = 'yideyifeng_contract_project_type'
const options = shallowRef<typeof defaults>()

export async function ensureProjectTypes() {
  try {
    const rows: DictDataVO[] = await getSimpleDictDataList()
    options.value = rows
      .filter(row => row.dictType === dictType)
      .map(row => ({ label: row.label, value: Number(row.value) }))
      .filter(row => Number.isInteger(row.value) && row.value > 0)
    if (!options.value.length) ElMessage.warning('接口未返回可用的合同项目类型，请检查字典配置')
  } catch (error) {
    ElMessage.error('项目类型加载失败，请检查登录状态和后端连接')
    console.warn('项目类型字典刷新失败', error)
  }
}

export function projectTypes() {
  return options.value ?? getIntDictOptions(dictType)
}

export function projectTypeName(value?: number) {
  return projectTypes().find(item => item.value === Number(value))?.label ||
    defaults.find(item => item.value === Number(value))?.label || (value ? '类型 ' + value : '-')
}
