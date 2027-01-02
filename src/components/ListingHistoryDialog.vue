<template>
  <el-dialog :model-value="true" :title="`修改记录 · ${sku}`" width="min(1180px, 96vw)" append-to-body destroy-on-close @close="emit('close')">
    <section class="listing-history">
      <div class="history-notice"><el-icon><InfoFilled /></el-icon><span>仅记录功能上线后从ERP提交的操作，不包含亚马逊后台修改。已接受提交 ≠ 已生效；时间按北京时间显示。</span></div>
      <div class="history-filters">
        <el-date-picker v-model="dates" type="daterange" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" style="max-width:290px" @change="search" />
        <el-select v-model="filters.operation_type" placeholder="全部操作类型" clearable aria-label="历史操作类型" @change="search"><el-option v-for="(label, value) in operationNames" :key="value" :label="label" :value="value" /></el-select>
        <el-select v-model="filters.write_status" placeholder="全部提交结果" clearable aria-label="历史提交结果" @change="search"><el-option v-for="(label, value) in writeNames" :key="value" :label="label" :value="value" /></el-select>
        <el-button :icon="Refresh" :loading="loading" @click="load">刷新记录</el-button><span class="history-total">共 {{ total }} 次操作</span>
      </div>
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
      <el-table v-loading="loading" :data="rows" row-key="id" stripe>
        <el-table-column type="expand" width="42">
          <template #default="{ row }">
            <ListingChangeDetail :key="row.id" :shop-id="shopId" :sku="sku" :id="row.id" />
          </template>
        </el-table-column>
        <el-table-column label="操作时间（北京时间）" width="172"><template #default="{ row }">{{ displayTime(row.requested_at) }}</template></el-table-column>
        <el-table-column label="操作人 / 来源" min-width="160"><template #default="{row}">{{ row.actor_name }} <el-tag v-if="row.audit_context?.source==='AI'" size="small">AI托管</el-tag><small v-if="row.audit_context" style="display:block;color:#8a99ac">{{ row.audit_context.confirmation_id?'确认':'发起' }}：{{ row.audit_context.initiated_by.name }} · {{ row.audit_context.confirmation_id?'确认批次':'每日优化' }} #{{ row.audit_context.confirmation_id || row.audit_context.run_id }}</small><small v-if="row.audit_context?.proposed_by" style="display:block;color:#8a99ac">提问：{{ row.audit_context.proposed_by.name }} · 会话 #{{ row.audit_context.conversation_id }}</small></template></el-table-column>
        <el-table-column label="操作类型" width="110"><template #default="{ row }">{{ operationNames[row.operation_type] || row.operation_type }}</template></el-table-column>
        <el-table-column label="修改内容（展开查看）" prop="change_summary" min-width="190" show-overflow-tooltip />
        <el-table-column label="提交结果" width="125"><template #default="{ row }"><el-tooltip :content="writeTips[row.write_status] || '请人工核对'" placement="top"><el-tag :type="row.write_status === 'rejected' ? 'danger' : row.write_status === 'accepted' ? 'info' : 'warning'" size="small">{{ writeNames[row.write_status] || '待核实' }}</el-tag></el-tooltip></template></el-table-column>
        <el-table-column label="最近核对" width="150"><template #default="{ row }"><el-tooltip :content="`核对时间：${displayTime(row.verified_at)}；查看本页不会调用Amazon或触发核对。`" placement="top"><span :class="{ 'history-error': ['issues', 'conflict'].includes(row.verification_status) }">{{ verificationNames[row.verification_status] || '尚未核对' }}</span></el-tooltip></template></el-table-column>
        <template #empty><span>{{ error ? '历史读取未完成，请重试' : '暂无ERP修改记录，上线前的操作无法追溯' }}</span></template>
      </el-table>
      <div class="history-pagination"><el-pagination v-model:current-page="page" v-model:page-size="pageSize" :page-sizes="[20, 50]" :total="total" layout="total, sizes, prev, pager, next" @current-change="load" @size-change="search" /></div>
    </section>
  </el-dialog>
</template>

<script setup>
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { InfoFilled, Refresh } from '@element-plus/icons-vue'
import { getAmazonListingChangeHistory } from '@/services/api'
import ListingChangeDetail from './operation-history/ListingChangeDetail.vue'
import { displayTime, operationNames, writeNames, writeTips, verificationNames } from './operation-history/operationText'

const props = defineProps({ shopId: { type: [Number, String], required: true }, sku: { type: String, required: true } })
const emit = defineEmits(['close'])
const rows = ref([]), total = ref(0), page = ref(1), pageSize = ref(20), loading = ref(false), error = ref('')
const filters = reactive({ operation_type: '', write_status: '' })
const dates = ref(null)
let disposed = false, revision = 0
async function load() {
  const current = ++revision
  loading.value = true; error.value = ''
  try {
    const response = await getAmazonListingChangeHistory(props.sku, { shop_id: props.shopId, page: page.value, page_size: pageSize.value, ...filters, start_date:dates.value?.[0], end_date:dates.value?.[1] })
    if (!disposed && revision === current) { rows.value = response.data.data.list; total.value = response.data.data.total }
  } catch (err) { if (!disposed && revision === current) { rows.value = []; error.value = err.response?.data?.message || '修改历史读取失败，请重试' } }
  finally { if (!disposed && revision === current) loading.value = false }
}
function search() { page.value = 1; load() }
onMounted(load)
onBeforeUnmount(() => { disposed = true; revision++ })
</script>

<style scoped>

.history-notice{display:flex;align-items:flex-start;gap:8px;background:#f3f7fd;border-radius:7px;padding:12px 14px;color:#72849c;font-size:12px;line-height:1.7}
.history-notice .el-icon{margin-top:3px;flex-shrink:0}
.history-filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:16px 0}
.history-filters .el-select{width:165px}
.history-total{margin-left:auto;font-size:12px;color:#94a0b0}
.history-pagination{display:flex;justify-content:flex-end;margin-top:18px;overflow-x:auto}
.listing-history>.el-alert{margin:12px 0}
@media(max-width:650px){.history-filters .el-select{width:145px}
.history-total{margin-left:0}}
.history-error{color:#c45656}
</style>
