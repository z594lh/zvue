<template>
  <el-drawer v-model="open" :size="wide ? '100%' : 'min(92vw, 1020px)'" append-to-body destroy-on-close>
    <template #header>
      <div class="heading"><strong>订单详情</strong><span>{{ order?.amazon_order_id }}</span>
        <el-button link :icon="FullScreen" @click="wide = !wide">{{ wide ? '还原' : '最大化' }}</el-button>
      </div>
    </template>
    <div v-loading="loading" class="pane">
      <el-alert v-if="error" :closable="false" type="error" :title="error" />
      <template v-if="data">
        <div class="hero">
          <div><b>{{ data.shop_name }} · {{ marketLabel(data.marketplace_id) }}</b><small>下单 <OrderPurchaseTime :value="data.purchase_date" :zone="data.zone" /></small></div>
          <el-tag>{{ statuses[data.order_status] || data.order_status }}</el-tag>
          <strong>{{ amount(data.order_total_amount) }} {{ data.order_total_currency_code }}</strong>
          <el-button v-if="canSync" :icon="Refresh" :loading="busy" @click="$emit('refresh',data)">刷新订单</el-button>
        </div>
        <el-tabs v-model="tab">
          <el-tab-pane label="订单概览" name="basic">
            <el-descriptions border :column="2" label-width="120">
              <el-descriptions-item v-for="[key,val] in fields" :key="key" :label="key">{{ val || '—' }}</el-descriptions-item>
            </el-descriptions>
            <h3>订单商品 · 共 {{ data.quantity }} 件</h3>
            <OrderGoods :items="data.items" full />
          </el-tab-pane>
          <el-tab-pane label="商品明细" name="items">
            <p>金额为整行合计。商品优惠与运费优惠分列，未提供的金额显示为 —。</p>
            <div class="line" v-for="i in data.items" :key="i.order_item_id">
              <OrderGoods :items="[i]" full />
              <p>{{ i.title }}</p>
              <el-descriptions :column="3" border>
                <el-descriptions-item label="商品金额">{{ amount(i.item_price_amount) }} {{ i.item_price_currency_code }}</el-descriptions-item>
                <el-descriptions-item label="商品优惠">{{ amount(i.promotion_discount_amount) }}</el-descriptions-item>
                <el-descriptions-item label="商品税">{{ amount(i.item_tax_amount) }}</el-descriptions-item>
                <el-descriptions-item label="运费">{{ amount(i.shipping_price_amount) }}</el-descriptions-item>
                <el-descriptions-item label="运费优惠">{{ amount(i.shipping_discount_amount) }}</el-descriptions-item>
                <el-descriptions-item label="运费税">{{ amount(i.shipping_tax_amount) }}</el-descriptions-item>
                <el-descriptions-item label="已发货">{{ i.quantity_shipped }} 件</el-descriptions-item>
                <el-descriptions-item label="商品行号">{{ i.order_item_id }}</el-descriptions-item>
                <el-descriptions-item label="取消申请">{{ i.buyer_requested_cancel ? '买家申请取消' : '—' }}</el-descriptions-item>
              </el-descriptions>
            </div>
          </el-tab-pane>
          <el-tab-pane v-if="data.finance_lines" label="财务明细" name="finance">
            <el-alert v-if="data.finance_status === '发货待更新'" title="财务已有发货记录，订单状态尚未更新。可刷新订单核对。" type="info" :closable="false" />
            <el-alert v-if="data.finance_status === '零额补发'" title="本单关联原订单且发货流水为零额。请结合原订单核对。" type="info" :closable="false" />
            <p>按店铺财务「全部订单」口径，仅合计已同步并关联本单的流水，包含待放款。放款副本不重复计入，不含采购与头程。</p>
            <el-alert v-if="data.finance_status === '待核对'" title="存在未确认流水，以下金额未包含待核对部分。" type="warning" :closable="false" />
            <h3 v-for="(n,unit) in data.finance_totals" :key="unit">已记录净额 {{ amount(n) }} {{ unit }}</h3>
            <el-table :data="data.finance_lines" empty-text="尚未匹配到本单财务流水">
              <el-table-column label="交易时间 · 站点" min-width="170"><template #default="{row}">{{ stamp(row.posted_at) }}</template></el-table-column>
              <el-table-column prop="kind" label="交易类型" />
              <el-table-column prop="category" label="收支项目" />
              <el-table-column label="金额" align="right"><template #default="{row}"><span :class="{expense:Number(row.amount)<0}">{{ amount(row.amount) }} {{ row.currency }}</span></template></el-table-column>
            </el-table>
          </el-tab-pane>
          <el-tab-pane v-if="canSync" label="同步记录" name="runs">
            <p>订单写入 {{ data.sync_time || '—' }} 商品写入 {{ data.items_sync_time || '—' }}（服务器时间）</p>
            <p>这里只列出本单的手动刷新，批量任务请在订单列表查看。</p>
            <OrderRuns :rows="data.runs" single />
          </el-tab-pane>
        </el-tabs>
      </template>
    </div>
  </el-drawer>
</template>
<script setup>
import { ref, computed } from 'vue'
import { Refresh, FullScreen } from '@element-plus/icons-vue'
import { marketLabel } from '@/services/amazon/marketplaces'
import { detail, stamp, channel, amount, statuses } from './orders'
import OrderPurchaseTime from './OrderPurchaseTime.vue'
import OrderGoods from './OrderGoods.vue'
import OrderRuns from './OrderRuns.vue'
defineProps({ busy: Boolean, canSync: Boolean })
defineEmits(['refresh'])
const order = ref(null), data = ref(null), loading = ref(false), open = ref(false), wide = ref(false), error = ref(''), tab = ref('basic')
const fields = computed(() => {
  const r = data.value
  return [['订单号',r.amazon_order_id],['卖家订单号',r.seller_order_id],['履约方式',channel(r.fulfillment_channel)],['配送等级',r.shipment_service_level_category],['销售渠道',r.sales_channel],['订单类型',r.is_replacement_order && r.replaced_order_id ? '补发 · '+r.replaced_order_id : r.is_business_order ? '企业订单' : '普通订单'],['最早发货',stamp(r.earliest_ship_date)],['最晚发货',stamp(r.latest_ship_date)],['最晚送达',stamp(r.latest_delivery_date)],['平台更新',stamp(r.last_update_date)],['已发货',r.number_of_items_shipped+' 件'],['待发货',r.number_of_items_unshipped+' 件'],['收货地区',[r.shipping_country_code,r.shipping_state_or_region,r.shipping_city].filter(Boolean).join(' · ')],['支付方式',r.payment_method],['买家',r.buyer_name],['买家邮箱',r.buyer_email],['收件人',r.shipping_name],['地址',r.shipping_address_line1],['邮编',r.shipping_postal_code]]
})
let seq = 0
async function show(row, section = 'basic') {
  const current = ++seq
  tab.value = section
  order.value = row
  data.value = null
  error.value = ''
  open.value = true
  loading.value = true
  try {
    const res = await detail(row)
    if (current === seq) data.value = res.data.data
  } catch { if (current === seq) error.value = '读取失败，请检查订单归属或访问权限。' }
  finally { if (current === seq) loading.value = false }
}
function clear() {
  seq++
  open.value = loading.value = false
  order.value = data.value = null
  error.value = ''
}
defineExpose({ show, clear, reload(row) { if (open.value && row.shop_id === order.value.shop_id && row.amazon_order_id === order.value.amazon_order_id) return show(row,tab.value) } })
</script>
<style scoped>
.heading,.hero{display:flex;align-items:center;gap:14px;color:#213b60;flex-wrap:wrap}
.heading span{font-size:14px;color:#62748c}
.heading button,.hero strong{margin-left:auto}
.pane{min-height:250px;max-width:1680px;margin:auto}
.hero{background:#f4f7ff;border-radius:12px;padding:20px;margin-bottom:15px}
.hero strong{font-size:21px}
small,p{display:block;font-size:13px;color:#6c7e97;line-height:1.8;margin:7px 0}
h3{font-size:16px;color:#1e365a;margin:24px 0 14px}
.line{padding:16px 0;border-bottom:1px solid #e6ecf4}
.expense{color:#bd532c}
</style>
