<template>
    <el-drawer v-model="visible" title="亚马逊交易详情" size="min(720px,95vw)" append-to-body destroy-on-close>
      <template v-if="raw">
        <h3>{{ raw.description }} · {{ money(raw.totalAmount.currencyAmount) }} {{ params.currency }}</h3>
        <p>{{ raw.transactionId }}</p>
        <p>{{ raw.transactionStatus }} · {{ raw.postedDate }}</p>
        <details open><summary>金额拆分</summary><pre>{{ JSON.stringify(raw.breakdowns,null,2) }}</pre></details>
        <details><summary>原始交易字段</summary><pre>{{ JSON.stringify(raw,null,2) }}</pre></details>
      </template>
    </el-drawer>
</template>
<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { finance, money } from '@/services/finance/shopFinance'

const props = defineProps({ params: Object })
const raw = ref(), visible = ref(false)
let info
async function open (id) {
  info?.abort()
  const current = info = new AbortController()
  try {
    const result = await finance('detail', { ...props.params, transaction_id: id }, current.signal)
    if (!current.signal.aborted) { raw.value = result; visible.value = true }
  } catch { if (!current.signal.aborted) ElMessage.error('读取交易详情失败') }
}
function close () {
  info?.abort()
  visible.value = false
  raw.value = null
}
defineExpose({ open, close })
onBeforeUnmount(close)
</script>
<style scoped>
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f6f8fd;padding:14px;line-height:1.6}
summary{cursor:pointer;margin-top:20px;font-weight:600}
</style>
