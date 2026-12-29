<template>
  <el-drawer v-model="visible" size="min(1060px, 96vw)" append-to-body destroy-on-close>
    <template #header>
      <div class="plan-heading">
        <strong>{{ plan?.name || '入库计划' }}</strong>
        <ShopSiteTags v-if="plan" :row="plan"/>
        <span>{{ planId }}</span>
      </div>
    </template>
    <div v-loading="loading" class="plan-content">
      <template v-if="plan">
        <el-alert v-if="plan.sync_error || !plan.sync_time" type="warning" :closable="false"
          :title="plan.sync_error ? '同步未完成，保留上次明细 · ' + plan.sync_error : '尚未同步计划商品，已知箱内件数仅供核对。'" />
        <h3>商品核对 <small>{{ plan.skus.length }} 个 SKU</small></h3>
        <el-table :data="plan.skus" stripe max-height="360" empty-text="暂无商品明细">
          <el-table-column label="商品 / SKU" min-width="215">
            <template #default="{ row }">{{ row.name_cn || '—' }}<small>{{ row.sku }}</small></template>
          </el-table-column>
          <el-table-column prop="asin" label="ASIN" width="118" />
          <el-table-column v-for="col in quantities" :key="col.key" :label="col.title" :prop="col.key" align="right" sortable width="108">
            <template #default="{ row }">{{ row[col.key] ?? '—' }}</template>
          </el-table-column>
          <el-table-column v-if="plan.skus.some(i => i.pending_quantity != null)" label="待分配箱内件数" prop="pending_quantity" align="right" width="136">
            <template #default="{ row }">{{ row.pending_quantity ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="计划 − 分配" align="right" width="116">
            <template #default="{ row }">
              <span v-if="row.plan_quantity == null || row.allocated_quantity == null">—</span>
              <strong v-else :class="{ mismatch: row.plan_quantity !== row.allocated_quantity }">{{ row.plan_quantity - row.allocated_quantity }}</strong>
            </template>
          </el-table-column>
        </el-table>
        <p v-if="plan.status === 'VOIDED'">此计划已作废，历史货件仅供查阅，不参与头程计算。</p>
        <p v-else-if="plan.skus.some(i => i.pending_quantity != null)">待分配箱内件数来自计划装箱模板，尚未关联正式货件，不参与头程计算。</p>
        <p v-else>汇总排除已取消、已删除、已放弃和未确认的货件。缺少数据时显示 “—”。</p>
        <h3>货件去向 <small>{{ plan.shipments.length }} 个货件</small></h3>
        <el-table :data="plan.shipments" empty-text="暂无关联货件">
          <el-table-column label="货件编号 / 目标仓" min-width="168">
            <template #default="{ row }">
              <el-button link type="primary" @click="$emit('detail', row)">{{ row.shipment_confirmation_id || row.shipment_name || '货件详情' }}</el-button>
              <small>{{ row.destination_warehouse_id || '待分仓' }}</small>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="112">
            <template #default="{ row }">{{ statusText(row.shipment_status) }}</template>
          </el-table-column>
          <el-table-column label="SKU" min-width="190">
            <template #default="{ row }">
              <div v-for="item in row.skus" :key="item.sku">{{ item.sku }} × {{ item.quantity }}</div>
            </template>
          </el-table-column>
          <el-table-column label="分配件数" width="90" align="right">
            <template #default="{ row }">{{ row.allocated_quantity ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="装箱件数" width="90" align="right">
            <template #default="{ row }">{{ row.packed_quantity ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="箱明细" width="96" align="center">
            <template #default="{ row }"><el-button :disabled="!row.box_count" link type="primary" @click="$emit('boxes', row)">{{ row.box_count }} 箱 ›</el-button></template>
          </el-table-column>
        </el-table>
      </template>
    </div>
  </el-drawer>
</template>

<script setup>
import { ref } from 'vue'
import ShopSiteTags from '@/components/amazon/ShopSiteTags.vue'
import { ElMessage } from 'element-plus'
import { getInboundPlanDetail } from '@/services/api'

defineProps({ statusText: { type: Function, required: true } })
defineEmits(['detail', 'boxes'])
const visible = ref(false)
const loading = ref(false)
const planId = ref('')
const plan = ref(null)
const quantities = [
  { key: 'plan_quantity', title: '计划件数' },
  { key: 'allocated_quantity', title: '分配件数' },
  { key: 'packed_quantity', title: '装箱件数' }
]
let sequence = 0, currentShop
async function open(shop, id) {
  const request = ++sequence
  visible.value = true
  loading.value = true
  currentShop = shop
  planId.value = id
  plan.value = null
  try {
    const { data } = await getInboundPlanDetail(shop, id)
    if (request === sequence) plan.value = data.data
  } catch (error) {
    if (request === sequence) {
      visible.value = false
      ElMessage.error(error.response?.data?.message || '无法获取入库计划')
    }
  } finally {
    if (request === sequence) loading.value = false
  }
}
function refresh(shop) {
  if (visible.value && currentShop === shop) return open(shop, planId.value)
}
defineExpose({ open, refresh })
</script>

<style scoped>
.plan-heading strong { font-size: 18px; color: #1b3559; }
.plan-heading > span:not(.shop-site), small, p { color: #697f99; font-size: 13px; font-weight: normal; }
.plan-heading > span:not(.shop-site), td small { display: block; margin-top: 5px; }
.plan-content { min-height: 200px; }
h3 { margin: 22px 0 12px; color: #233f63; font-size: 16px; }
h3 small { margin-left: 10px; }
.mismatch { color: #b76407; }
</style>
