<template>
  <ContentWrap>
    <div class="dashboard-header">
      <div>
        <h2>医院运营辅助决策系统</h2>
        <p>驾驶舱数据接入与指标计算正在初始化。</p>
      </div>
      <el-tag :type="healthStatus === 'UP' ? 'success' : 'info'">
        平台状态：{{ healthStatus }}
      </el-tag>
    </div>
  </ContentWrap>
</template>

<script lang="ts" setup>
import { onMounted, ref } from 'vue'
import { DecisionApi } from '@/api/decision'

const healthStatus = ref('CHECKING')

const loadHealth = async () => {
  try {
    healthStatus.value = (await DecisionApi.getHealth()).status
  } catch {
    healthStatus.value = 'UNAVAILABLE'
  }
}

onMounted(loadHealth)
</script>

<style scoped lang="scss">
.dashboard-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

h2,
p {
  margin: 0;
}

p {
  margin-top: 8px;
  color: var(--el-text-color-secondary);
}
</style>
