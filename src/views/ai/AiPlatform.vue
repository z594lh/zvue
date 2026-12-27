<template>
  <main class="platform">
    <header><div><small>AI · PLATFORM</small><h1>模型与监控</h1></div>
      <el-button v-if="tools" @click="$router.push('/ai/tools')">工具中心</el-button>
    </header>
    <el-tabs v-if="available.length" v-model="tab">
      <el-tab-pane v-if="settings" label="模型配置" name="settings" lazy><ModelSettings :key="modelKey"/></el-tab-pane>
      <el-tab-pane v-if="usage" label="用量与费用" name="usage"><UsageReport v-if="tab==='usage'" :key="usageKey"/></el-tab-pane>
      <el-tab-pane v-if="tasks" label="任务监控" name="tasks"><TaskMonitor v-if="tab==='tasks'"/></el-tab-pane>
    </el-tabs>
    <el-empty v-else description="暂无可查看的内容，请联系管理员分配相应的查看权限。" />
  </main>
</template>
<script>export default {name:'AiPlatform'}</script>
<script setup>
import { computed, ref, watch } from 'vue'
import { usePlatformAccess } from '@/services/ai/usePlatformAccess'
import ModelSettings from '@/components/ai/platform/ModelSettings.vue'
import UsageReport from '@/components/ai/platform/UsageReport.vue'
import TaskMonitor from '@/components/ai/platform/TaskMonitor.vue'
const { tools, settings, usage, tasks, modelKey, usageKey } = usePlatformAccess()
const available = computed(() => [
  settings.value && 'settings', usage.value && 'usage', tasks.value && 'tasks'
].filter(Boolean))
const tab = ref('')
watch(available, list => {
  if (!list.includes(tab.value)) tab.value = list[0] || ''
}, { immediate: true })
</script>
<style scoped>
.platform{max-width:1400px;margin:auto;padding:30px 24px;color:#24354b;font-size:14px}
header,.platform :deep(.strip){display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header small{color:#6381ae;letter-spacing:.16em}
h1{font-size:26px;margin:8px 0 18px}
.platform :deep(.box){padding:22px;background:white;border:1px solid #e1e6ee;border-radius:14px;margin-bottom:16px}
.platform :deep(.strip){margin-bottom:18px}
.platform :deep(.strip h3){font-size:16px;margin:0}
.platform :deep(.hint){color:#617084;font-size:13px;line-height:1.7}
.platform :deep(.metric-row){display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:18px}
.platform :deep(.metric-row > div){background:#f5f7fa;border-radius:10px;padding:16px;color:#56667a}
.platform :deep(.metric-row b){display:block;color:#1e2a39;margin-top:8px;font-size:21px;overflow-wrap:anywhere}
</style>
