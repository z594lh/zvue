<template>
  <el-dialog v-model="visible" title="下月仓储费预估" width="min(920px, 94vw)" append-to-body :close-on-click-modal="false">
    <div class="query"><el-input v-model="asin" placeholder="ASIN（留空查看店铺汇总）" clearable maxlength="10" @keyup.enter="load" /><el-button type="primary" :loading="loading" @click="load">查询预估</el-button></div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <template v-if="result">
      <section class="native-estimate">
        <div class="estimate-heading"><div><span class="source-label">数据来源：亚马逊官方库存健康报告</span><h3>亚马逊官方预估费用</h3></div><span class="scope">{{ result.asin || '当前店铺 · 报告覆盖范围' }}</span></div>
        <div class="estimate-notice" role="note"><el-icon><InfoFilled /></el-icon><div><strong>以下费用由亚马逊官方提供。</strong><p>基于报告时点向后约30天的滚动预估，包含月度仓储费、利用率附加费及预计超龄附加费。<b>不是下个自然月账单。</b></p></div></div>
        <div v-if="result.native.fees.length" class="native-totals"><div v-for="fee in result.native.fees" :key="`${fee.snapshot_date}-${fee.currency}`" class="total"><span>报告日期 {{ fee.snapshot_date }}{{ fee.stale ? ' · 已过期' : '' }}</span><strong>{{ amount(fee.amount) }} <small>{{ fee.currency }}</small></strong><span>{{ fee.row_count }} 条有效记录的小计</span></div></div>
        <el-empty v-else description="报告中暂无可用的原生估算" :image-size="65" />
        <div class="coverage">报告 {{ result.native.report_rows }} 条 · 有效估算 {{ result.native.provided_rows }} 条 · 缺失/异常 {{ result.native.unavailable_rows }} 条</div>
        <el-alert v-if="result.native.status === 'stale'" title="报告超过7天或日期异常，以上原值仅供参考，请同步库存健康报告。" type="warning" :closable="false" />
        <el-alert v-else-if="result.native.unavailable_rows || result.native.missing_skus.length" title="资料未完整覆盖，以上为已知部分，不能作为当前范围的完整预测。" type="warning" :closable="false" />
        <p class="scope-note">{{ result.native.scope_note }}</p>
        <details v-if="result.native.missing_skus.length" class="missing"><summary>最近月费有记录、当前健康报告未覆盖的SKU（{{ result.native.missing_skus.length }}）</summary><p>{{ result.native.missing_skus.join('、') }}</p></details>
        <details v-if="result.native.rows.length" class="native-details"><summary>查看商品预估明细（{{ result.native.rows.length }}条）</summary><el-table :data="result.native.rows" max-height="370" size="small"><el-table-column label="商品 / SKU" min-width="200"><template #default="{row}"><strong>{{ row.product_name || row.seller_sku }}</strong><div class="secondary">{{ row.seller_sku }} · {{ row.asin }}</div></template></el-table-column><el-table-column prop="snapshot_date" label="报告日期" width="110" /><el-table-column label="原生估算" width="130" align="right"><template #default="{row}">{{ amount(row.amount) }} {{ row.currency }}</template></el-table-column><el-table-column prop="reason" label="资料状态" min-width="180"><template #default="{row}">{{ row.reason || '已提供' }}</template></el-table-column></el-table></details>
        <a class="source-link" :href="result.native.source_url" target="_blank" rel="noopener noreferrer">查看亚马逊字段说明 ↗</a>
      </section>
    </template>
    <div class="chat-entry"><span>需要解释成本变化？输入ASIN后，让AI查询原生估算、历史月费和库龄分析。发送才会调用AI。</span><el-button :disabled="!validAsin || loading" @click="openChat">AI对话分析</el-button></div>
  </el-dialog>
  <AiConversationDialog ref="chat" />
</template>
<script setup>
import { computed, ref, onDeactivated, onBeforeUnmount } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import { readStorageFees } from '@/services/reports/storageFees'
import AiConversationDialog from '@/components/ai/conversation/AiConversationDialog.vue'
const visible = ref(false), shopId = ref(null), asin = ref(''), result = ref(null), error = ref(''), loading = ref(false), chat = ref(null)
const validAsin = computed(() => /^[A-Z0-9]{10}$/i.test(asin.value.trim()))
const amount = value => value == null ? '—' : Number(value).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})
let sequence = 0
async function load() {
  const ticket = ++sequence; loading.value = true; error.value = ''; result.value = null
  try { const response = await readStorageFees('forecast', { shop_id: shopId.value, asin: asin.value.trim().toUpperCase() }); if (ticket === sequence) result.value = response.data.data }
  catch (e) { if (ticket === sequence) error.value = e.response?.data?.message || '预估读取失败，请重试' }
  finally { if (ticket === sequence) loading.value = false }
}
function open(shop) { shopId.value = shop; asin.value = ''; visible.value = true; load() }
function openChat() { const now = new Date(); now.setMonth(now.getMonth() + 1, 1); const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`; chat.value.open({ shop_id: shopId.value, asin: asin.value.trim().toUpperCase(), entry: 'storage', month }) }
function close() { sequence++; visible.value = false; loading.value = false }
defineExpose({ open, close })
onDeactivated(close); onBeforeUnmount(close)
</script>
<style scoped>
.query{display:flex;gap:12px;margin-bottom:22px}.query .el-input{width:340px}.native-estimate{padding:24px;border:1px solid #dce6f7;background:#f7faff;border-radius:10px}.estimate-heading{display:flex;justify-content:space-between;gap:16px;align-items:center}.source-label{font-size:11px;color:#6f89b0}h3{margin:7px 0;font-size:20px;color:#304b75}.scope{font-size:12px;color:#7184a1}.estimate-note,.scope-note{font-size:12px;line-height:1.8;color:#7a8ca7}.native-totals{display:flex;gap:16px;flex-wrap:wrap;margin:22px 0}.total{display:flex;flex-direction:column;gap:10px;background:white;padding:18px 22px;border:1px solid #e4ebf6;border-radius:8px;min-width:190px}.total span{font-size:12px;color:#8796ac}.total strong{font-size:28px;color:#3b61b5;font-weight:600}.total small{font-size:13px}.coverage{font-size:12px;color:#62799b;margin:18px 0}.source-link{display:inline-block;margin-top:18px;font-size:12px;color:#5c80bd;text-decoration:none}details{margin-top:16px;font-size:12px;color:#71839e}summary{cursor:pointer;line-height:1.8}.native-details .el-table{margin-top:12px}.secondary{font-size:11px;color:#97a3b4;margin-top:4px}.chat-entry{border-top:1px solid #e9edf3;margin-top:24px;padding-top:18px;display:flex;gap:18px;align-items:center}.chat-entry span{font-size:12px;color:#909399;flex:1}@media(max-width:600px){.native-estimate{padding:16px}.estimate-heading{align-items:flex-start;flex-direction:column;gap:4px}.query .el-input{width:100%;min-width:0}.total{min-width:0;width:100%}.chat-entry{flex-direction:column;align-items:flex-start}}
</style>
<style scoped>
.estimate-notice{display:flex;align-items:flex-start;gap:11px;margin:16px 0 20px;padding:16px 18px;background:#fff8e8;border:1px solid #efd497;border-left:4px solid #d9a63d;border-radius:8px;color:#76551d}.estimate-notice>.el-icon{font-size:19px;color:#bd8a27;margin-top:1px;flex-shrink:0}.estimate-notice strong{font-size:14px;font-weight:600}.estimate-notice p{font-size:13px;line-height:1.9;margin:7px 0 0;color:#876b3c}.estimate-notice b{color:#785218;font-weight:600}
</style>
