<template>
  <div class="history-detail" v-loading="loading">
    <el-alert v-if="error" :title="error" type="error" :closable="false"><template #default><el-button text @click="load">重试读取</el-button></template></el-alert>
    <template v-if="row">
      <div class="history-evidence"><span>记录 #{{ row.id }} · 来源：ERP</span><span>前值依据：{{ beforeSources[row.before_source] || '无法核实' }}</span><span v-if="row.source_sku">来源SKU：{{ row.source_sku }}</span><span v-if="row.submission_id">Amazon提交ID：{{ row.submission_id }}</span></div>
      <div v-if="row.error_message" class="history-error">{{ row.error_message }}</div>
      <ul v-if="row.issues.length" class="history-error"><li v-for="(issue, i) in row.issues" :key="i">{{ issue.code }} · {{ issue.message }}</li></ul>
      <ul v-if="row.verification?.issues?.length" class="history-error"><li v-for="(issue, i) in row.verification.issues" :key="i">核对问题：{{ issue.code }} · {{ issue.message }}</li></ul>
      <div class="change-table"><div class="change-head"><span>修改字段</span><span>修改前</span><span>本次提交内容（不等于已生效）</span></div>
        <div v-for="(change, i) in row.changes" :key="i" class="change-row">
          <div class="change-label">{{ change.label }}<small v-if="change.action === 'omitted'">整份更新未提供此字段</small></div>
          <div v-if="textDiffEntries([change]).length" class="change-text-diff"><TextChangeDiff :changes="[change]" /><details v-if="change.submitted_operations?.length > 1"><summary>查看本次提交明细</summary><pre>{{ JSON.stringify(change.submitted_operations, null, 2) }}</pre></details></div>
          <template v-else><div class="change-value"><pre>{{ valueText(change, 'before') }}</pre><a v-for="link in imageLinks(change, 'before')" :key="link" :href="link" target="_blank" rel="noopener noreferrer">按需打开原图片</a></div>
          <div class="change-value submitted"><pre>{{ valueText(change, 'after') }}</pre><a v-for="link in imageLinks(change, 'after')" :key="link" :href="link" target="_blank" rel="noopener noreferrer">按需打开提交图片</a><details v-if="change.submitted_operations && (change.action === 'delete' || change.submitted_operations.length > 1)"><summary>查看本次提交明细</summary><pre>{{ JSON.stringify(change.submitted_operations, null, 2) }}</pre></details></div></template>
        </div>
      </div>
      <p class="history-detail-note">图片只显示链接，不自动下载OSS原图。历史仅供查看，不会恢复旧内容或重新提交。</p>
    </template>
  </div>
</template>
<script setup>
/* eslint-disable no-undef */
import { onMounted, ref } from 'vue'
import { getAmazonListingChangeHistoryDetail } from '@/services/api'
import { displayTime } from './operationText'
import TextChangeDiff from '@/components/TextChangeDiff.vue'
import { textDiffEntries } from '@/utils/listingTextDiff'
const props = defineProps({ shopId: [Number, String], sku: String, id: [Number, String] })
const row = ref(null), error = ref(''), loading = ref(false)
async function load() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await getAmazonListingChangeHistoryDetail(props.sku, props.id, props.shopId)
    const item = data.data
    if (!item || String(item.id) !== String(props.id) || String(item.shop_id) !== String(props.shopId) || item.sku !== props.sku) throw new Error()
    row.value = item
  } catch { error.value = '字段明细读取失败，请重新加载' }
  finally { loading.value = false }
}
const beforeSources = { platform_read: '提交前实时读取', local_cache: '提交前本地缓存（可能滞后）', unavailable: '无法核实，未猜测前值' }
function valueText(change, side) {
  if (side === 'before' && !change.before_known) return '无可核实的前值'
  if (side === 'after' && change.action === 'omitted') return '本次整份提交未提供；平台最终如何处理尚未确认'
  const value = change[side]
  if (value == null || Array.isArray(value) && !value.length) return side === 'before' ? '未设置' : '请求清除'
  if (change.kind === 'text' && Array.isArray(value) && value.every(row => typeof row.value === 'string')) return value.map((row, i) => `${value.length > 1 ? `${i + 1}. ` : ''}${row.value}`).join('\n\n')
  if (change.kind === 'image' && Array.isArray(value)) return value.map(row => row.media_location || JSON.stringify(row)).join('\n')
  if (change.kind === 'price' && Array.isArray(value)) return value.flatMap(row => (row.schedule || []).map(item => `${item.value_with_tax} ${change.currency || ''}${item.start_at ? `\n开始（北京时间）：${displayTime(item.start_at)}` : ''}${item.end_at ? `\n结束（北京时间）：${displayTime(item.end_at)}` : ''}`)).join('\n') || JSON.stringify(value, null, 2)
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2)
}
function imageLinks(change, side) {
  if (change.kind !== 'image' || !Array.isArray(change[side])) return []
  return change[side].map(row => row.media_location).filter(value => typeof value === 'string' && value.startsWith('https://'))
}
onMounted(load)
</script>
<style scoped>
.change-text-diff{grid-column:span 2;min-width:0}
.change-text-diff pre{white-space:pre-wrap;overflow-wrap:anywhere}
.change-text-diff details{font-size:12px;color:#7b8ba1}
.history-detail{padding:14px 22px;background:#fafbfd}
.history-evidence{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:#8b98aa;overflow-wrap:anywhere;margin-bottom:12px}
.change-table{border:1px solid #e5eaf1;border-radius:6px;overflow:hidden}
.change-head,.change-row{display:grid;grid-template-columns:125px minmax(0,1fr) minmax(0,1fr)}
.change-head{background:#eff4fa;color:#748398;font-size:12px}
.change-head>span,.change-row>div{padding:10px 12px}
.change-row{border-top:1px solid #e5eaf1;background:#fff}
.change-row>div+div{border-left:1px solid #e5eaf1}
.change-label{font-size:13px;color:#51627a}
.change-label small{display:block;color:#9c8d6c;font-size:11px;margin-top:6px}
.change-value{min-width:0}
.change-value pre{font-family:inherit;font-size:12px;line-height:1.65;margin:0;white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow-y:auto;color:#6b7789}
.change-value.submitted{background:#f6faff}
.change-value a{display:inline-block;font-size:12px;color:#409eff;margin-top:6px}
.history-error{color:#c45656;font-size:12px;overflow-wrap:anywhere}
.history-detail-note{font-size:11px;color:#9ba7b8;margin-bottom:0}
@media(max-width:650px){.history-detail{padding:10px}
.change-head,.change-row{grid-template-columns:80px minmax(0,1fr) minmax(0,1fr)}
.change-head>span,.change-row>div{padding:8px}}
.history-detail { max-width:100%; min-width:0; text-align:left; white-space:normal; margin-top:8px }
</style>
