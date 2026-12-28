<template>
  <div class="calendar" v-if="error || rows.length">
    <span v-if="error">{{ error }}</span>
    <div v-for="s in rows" :key="s.shop_id" class="cutoff">
      <strong>{{ s.name }}</strong>
      <span v-if="s.unsupported">暂不支持该站点的经营核算</span>
      <template v-else>
        <span>美国西岸 {{ s.local }}</span>
        <span>已结束至 {{ s.closed }}</span>
        <span :class="{ lag:!s.latest || s.latest<s.closed }">日报截至 <b>{{ s.latest || '尚未生成' }}</b></span>
        <el-tooltip content="美国站当地零点对应北京时间夏季 15 点、冬季 16 点。当天结束后仍需等待订单、广告和日报任务，财务费用可能稍后补齐。">
          <span class="help">下一日结束于北京时间 {{ s.next_close }}</span>
        </el-tooltip>
        <span v-if="s.waiting" class="lag">{{ s.waiting }} 天待重算 · {{ s.failures }} 天重试中</span>
      </template>
    </div>
  </div>
</template>
<script setup>
import { ref, watch, onBeforeUnmount, onActivated, onDeactivated } from 'vue'
import { api } from '@/services/api'
const props = defineProps({ shopId:[Number,String], revision:Number })
const rows = ref([]), error = ref('')
let controller, timer, active=true
async function load () {
  if (!active) return
  clearTimeout(timer)
  controller?.abort()
  controller=new AbortController()
  const {signal}=controller
  try {
    const {data} = await api.get('/reports/business/calendar',{params:{shop_id:props.shopId},signal})
    if (!signal.aborted) { rows.value=data.data; error.value='' }
  } catch (e) {
    if (!signal.aborted) { rows.value=[]; error.value='暂时无法读取站点时间和日报进度' }
  } finally {
    if (!signal.aborted) timer=setTimeout(load,60000)
  }
}
function stop () { active=false; controller?.abort(); clearTimeout(timer) }
watch(()=>[props.shopId,props.revision],load,{immediate:true})
onActivated(()=>{ if (!active) { active=true; load() } })
onDeactivated(stop)
onBeforeUnmount(stop)
</script>
<style scoped>
.calendar{margin-bottom:16px;padding:8px 14px;background:#f3f7ff;border:1px solid #dde8fe;border-radius:9px;color:#425571;font-size:13px}
.cutoff{display:flex;gap:6px 22px;align-items:center;flex-wrap:wrap;line-height:26px}
.cutoff strong,.cutoff b{color:#244ca4}.cutoff .lag,.cutoff .lag b{color:#995505}
.help{cursor:help;border-bottom:1px dashed #9eacc5}
</style>
