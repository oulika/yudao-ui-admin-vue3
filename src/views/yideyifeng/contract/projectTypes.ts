import { getIntDictOptions } from '@/utils/dict'
import { useDictStoreWithOut } from '@/store/modules/dict'

const defaults = ['建设', '服务', '其他'].map((label, index) => ({ label, value: index + 1 }))

function configuredTypes() {
  return getIntDictOptions('yideyifeng_contract_project_type')
    .filter(item => Number.isInteger(item.value) && item.value > 0)
}

export async function ensureProjectTypes() {
  if (configuredTypes().length) return
  try {
    await useDictStoreWithOut().resetDict()
  } catch (error) {
    console.warn('项目类型字典刷新失败', error)
  }
}

export function projectTypes() {
  const options = configuredTypes()
  return options.length ? options : defaults
}

export function projectTypeName(value?: number) {
  return projectTypes().find(item => item.value === Number(value))?.label ||
    defaults.find(item => item.value === Number(value))?.label || (value ? '类型 ' + value : '-')
}
