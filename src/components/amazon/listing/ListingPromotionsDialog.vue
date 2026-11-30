<template>
  <el-dialog :model-value="true" width="min(1120px, 95vw)" append-to-body destroy-on-close
    :title="sku ? '商品促销 · ' + sku : '店铺促销'" @close="emit('close')">
    <section class="promotions">
      <div class="scope">
        <div>
          <strong>{{ data?.shop_name || shopName }}</strong>
          <span v-if="data?.marketplace_id" class="scope-market">{{ marketLabel(data.marketplace_id) }}</span>
          <p v-if="data?.product" class="scope-product">{{ data.product.item_name }} · {{ data.product.asin }}</p>
          <p class="meta">亚马逊活动快照 · 覆盖采集时进行中、即将开始的活动 · 时间为北京时间</p>
        </div>
        <el-button :icon="Refresh" :loading="loading" @click="load">刷新列表</el-button>
      </div>

      <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
      <el-alert v-else-if="data?.state === 'failed'" :title="failedMessage" type="warning" show-icon :closable="false" />
      <el-alert v-else-if="data?.state === 'stale'" title="同步资料已超过 4 小时，下方显示上次成功同步的记录。" type="warning" show-icon :closable="false" />
      <div v-if="data?.snapshot_at" class="meta snapshot-time">最近成功同步 {{ dateTime(data.snapshot_at) }}</div>

      <div v-if="data?.snapshot_at" class="filters">
        <el-input v-model="keyword" :prefix-icon="Search" placeholder="搜索活动名 / SKU / ASIN" clearable aria-label="搜索促销" />
        <el-select v-model="type" placeholder="全部类型" clearable aria-label="促销类型">
          <el-option v-for="(label, code) in types" :key="code" :value="code" :label="label" />
        </el-select>
        <el-select v-model="status" placeholder="全部状态" clearable aria-label="采集时状态">
          <el-option v-for="code in availableStatuses" :key="code" :value="code" :label="statuses[code] || code" />
        </el-select>
        <span class="meta result-count">{{ filtered.length }} 项活动</span>
      </div>

      <el-table v-if="data?.snapshot_at" v-loading="loading" :data="pageRows" :empty-text="emptyText"
        row-key="promotionId" max-height="53vh" class="promotions-table">
        <el-table-column type="expand" width="42">
          <template #default="{ row }">
            <div class="promotion-detail">
              <dl class="rules">
                <div><dt>适用人群</dt><dd>{{ audience(row) }}</dd></div>
                <div v-if="row.budget"><dt>活动预算</dt><dd>{{ budget(row.budget) }}</dd></div>
                <div v-if="row.benefit?.perCustomerUses != null"><dt>每位买家</dt><dd>最多 {{ row.benefit.perCustomerUses }} 次</dd></div>
                <div v-if="row.benefit?.stacking"><dt>优惠叠加</dt><dd>{{ stacking[row.benefit.stacking] || row.benefit.stacking }}</dd></div>
                <div v-if="condition(row.requirements.condition)"><dt>购买门槛</dt><dd>{{ condition(row.requirements.condition) }}</dd></div>
                <div v-if="row.benefit?.benefitQuantity != null"><dt>享优惠数量</dt><dd>{{ row.benefit.benefitQuantity }} 件</dd></div>
                <div v-if="row.requirements.has_claim_code"><dt>领取方式</dt><dd>需要促销码</dd></div>
              </dl>
              <ul v-if="row.benefit?.additionalTiers?.length" class="rule-list">
                <li v-for="(tier, index) in row.benefit.additionalTiers" :key="index">{{ condition(tier.purchaseCondition) }} · {{ benefit(tier) }}</li>
              </ul>
              <div v-for="group in selectionGroups(row)" :key="group.title" class="item-group">
                <strong>{{ group.title }} · {{ selectionLabel(group.selection) }}</strong>
                <ul v-if="group.items.length" class="item-list">
                  <li v-for="(item, index) in group.items" :key="index">
                    <span>{{ [item.sku, item.asin].filter(Boolean).join(' · ') }}</span>
                    <span v-if="item.benefit">{{ benefit(item.benefit) }}</span>
                    <span v-if="item.budget">预算 {{ budget(item.budget) }}</span>
                    <span v-if="item.benefit?.perCustomerUses != null">每人最多 {{ item.benefit.perCustomerUses }} 次</span>
                  </li>
                </ul>
              </div>
              <ul v-if="row.issues.length" class="rule-list issues">
                <li v-for="(issue, index) in row.issues" :key="index">{{ issue.message || issue.code }}</li>
              </ul>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="促销" min-width="205">
          <template #default="{ row }">
            <span class="promotion-title">{{ row.promotionTitle || '未命名活动' }}</span>
            <span class="meta secondary">{{ types[row.promotionType] || row.promotionType || '类型待确认' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="采集时状态" min-width="116">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'RUNNING' ? 'success' : 'info'">{{ statuses[row.status] || row.status || '待确认' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="优惠" min-width="132">
          <template #default="{ row }"><span class="benefit">{{ benefitSummary(row) }}</span></template>
        </el-table-column>
        <el-table-column label="活动排期" min-width="168">
          <template #default="{ row }">
            <span>{{ dateTime(row.schedule.startDate) }}</span>
            <span class="meta secondary">至 {{ dateTime(row.schedule.endDate) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="优惠商品 / 人群" min-width="195">
          <template #default="{ row }">
            <span>{{ selectionSummary(row.selection) }}</span>
            <span class="meta secondary">{{ audience(row) }}</span>
          </template>
        </el-table-column>
      </el-table>
      <div v-else-if="loading" class="empty"><el-skeleton :rows="3" animated /></div>
      <el-empty v-else-if="data && !error" :image-size="72"
        :description="data.state === 'failed' ? '尚无成功同步的促销资料' : '这家店铺尚未同步促销'" />
      <el-pagination v-if="filtered.length > pageSize" v-model:current-page="page" :page-size="pageSize"
        :total="filtered.length" layout="prev, pager, next" class="pages" />
      <p class="meta footer-note">创建、编辑或取消活动请在亚马逊卖家后台操作。刷新列表会重读 ERP 已同步资料。</p>
    </section>
  </el-dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Refresh, Search } from '@element-plus/icons-vue'
import { getListingPromotions, promotionTypeLabels as types } from '@/services/amazon/listingPromotions'

const props = defineProps({
  shopId: { type: [Number, String], required: true },
  shopName: { type: String, default: '' },
  sku: { type: String, default: '' }
})
const emit = defineEmits(['close'])
const statuses = { RUNNING: '进行中', UPCOMING: '即将开始', PROCESSING: '处理中', EXPIRED: '已结束', FAILED: '失败', CANCELLING: '取消中', CANCELLED: '已取消' }
const stacking = { ALLOWED: '允许', NOT_ALLOWED: '不允许' }
const segmentNames = { PRIME_EXCLUSIVE: 'Prime 会员', MOM: 'Amazon Mom', STUDENT: '学生会员' }
const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})

const data = ref(null)
const loading = ref(true)
const error = ref('')
const keyword = ref('')
const type = ref('')
const status = ref('')
const page = ref(1)
const pageSize = 10
let request

const rows = computed(() => data.value?.rows || [])
const availableStatuses = computed(() => [...new Set(rows.value.map(row => row.status).filter(Boolean))])
const filtered = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return rows.value.filter(row => {
    if ((type.value && row.promotionType !== type.value) || (status.value && row.status !== status.value)) return false
    if (!query) return true
    const items = selectionGroups(row).flatMap(group => group.items)
    return [row.promotionTitle, ...items.flatMap(item => [item.sku, item.asin])]
      .some(value => value?.toLowerCase().includes(query))
  })
})
const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const emptyText = computed(() => rows.value.length ? '没有匹配的促销' : '快照中没有适用的进行中或即将开始的活动')
const failedMessage = computed(() => {
  const prefix = `最近一次同步失败（${dateTime(data.value.last_attempt_at)}）`
  return prefix + (data.value.snapshot_at ? '，下方显示上次成功同步的记录。' : '，请在计划任务中查看执行结果。')
})
watch([keyword, type, status], () => { page.value = 1 })

function dateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date)
}

function marketLabel(code) {
  return code === 'ATVPDKIKX0DER' ? '美国站' : code
}

function amount(value, currency) {
  if (value == null) return '—'
  return currency ? `${value} ${currency}` : String(value)
}

function benefit(value) {
  if (value?.type === 'FIXED_PRICE' && value.price?.amount != null) {
    return `活动价 ${amount(value.price.amount, value.price.currencyCode)}`
  }
  const discount = value?.discount
  if (discount?.type === 'PERCENTAGE_OFF' && discount.percentOff != null) return `减 ${discount.percentOff}%`
  if (discount?.type === 'AMOUNT_OFF' && discount.amountOff != null) return `减 ${amount(discount.amountOff, discount.currencyCode)}`
  if (discount?.type === 'FREE_ITEM') return '赠送商品'
  return '—'
}

function benefitSummary(row) {
  const activity = benefit(row.benefit)
  if (activity !== '—') return activity
  const relevant = props.sku
    ? row.selection.items.filter(item => (!item.sku || item.sku === props.sku) && (!item.asin || item.asin === data.value.product?.asin))
    : row.selection.items
  const labels = [...new Set(relevant.map(item => benefit(item.benefit)))]
  return labels.length > 1 ? '按商品区分' : labels[0] || '—'
}

function audience(row) {
  if (!row.segments) return '适用人群未返回'
  return row.segments.length ? row.segments.map(segment => segmentNames[segment.segmentId] || segment.segmentId || segment.segmentType).join('、') : '所有买家'
}

function budget(value) {
  if (value.type === 'UNITS') return amount(value.value, '件')
  return amount(value.value, value.currencyCode)
}

function condition(value) {
  const quantity = value?.quantityThreshold
  const spend = value?.amountThreshold
  const labels = []
  if (quantity?.quantity != null) labels.push(`${quantity.type === 'FOR_EACH' ? '每购买' : '至少购买'} ${quantity.quantity} 件`)
  if (spend?.currency?.amount != null) labels.push(`消费满 ${amount(spend.currency.amount, spend.currency.currencyCode)}`)
  return labels.join('，')
}

function selectionLabel(selection) {
  if (selection.type === 'CATALOG') return '全目录'
  return selection.type === 'ITEMS' ? `${selection.items.length} 项指定商品` : '范围未返回'
}

function selectionSummary(selection) {
  if (selection.type === 'ITEMS' && selection.items.length === 1) {
    const item = selection.items[0]
    return [item.sku, item.asin].filter(Boolean).join(' / ') || selectionLabel(selection)
  }
  return selectionLabel(selection)
}

function selectionGroups(row) {
  const groups = []
  for (const [title, selection] of [['享优惠商品', row.selection], ['满足条件的商品', row.requirements.selection]]) {
    if (selection.type) groups.push({ title, selection, items: selection.items })
    if (selection.excluded_items.length) {
      groups.push({ title: `${title} · 排除项`, selection: { type: 'ITEMS', items: selection.excluded_items }, items: selection.excluded_items })
    }
  }
  return groups
}

async function load() {
  request?.abort()
  const current = new AbortController()
  request = current
  error.value = ''
  loading.value = true
  try {
    const response = await getListingPromotions(props.shopId, props.sku, current.signal)
    if (current.signal.aborted) return
    data.value = response.data.data
    page.value = 1
  } catch (err) {
    if (!current.signal.aborted) error.value = err.response?.data?.message || '暂时无法读取促销资料，请稍后重试。'
  } finally {
    if (!current.signal.aborted) loading.value = false
  }
}

onMounted(load)
onBeforeUnmount(() => request?.abort())
</script>

<style scoped>
.promotions { color: var(--el-text-color-primary); }
.scope { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; padding:14px 16px; background:var(--el-fill-color-light); border-radius:8px; margin-bottom:14px; }
.scope strong { font-size:16px; }
.scope p { margin:5px 0 0; }
.scope-market { margin-left:8px; color:var(--el-text-color-secondary); font-size:12px; }
.scope-product { overflow-wrap:anywhere; }
.meta { font-size:12px; color:var(--el-text-color-secondary); }
.snapshot-time { margin:12px 0; }
.filters { display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:12px; }
.filters .el-input { width:min(250px, 100%); }
.filters .el-select { width:150px; }
.result-count { margin-left:auto; }
.promotions-table { border:1px solid var(--el-border-color-lighter); border-radius:8px; }
.promotion-title { font-weight:600; overflow-wrap:anywhere; }
.secondary { display:block; margin-top:3px; }
.benefit { color:var(--el-color-success-dark-2); font-weight:600; }
.promotion-detail { padding:14px clamp(14px, 3vw, 32px); background:var(--el-fill-color-light); }
.rules { display:flex; gap:8px 28px; flex-wrap:wrap; margin:0 0 12px; }
.rules div { display:flex; align-items:baseline; gap:6px; }
.rules dt { color:var(--el-text-color-secondary); }
.rules dd { margin:0; }
.item-group { margin-top:10px; }
.item-list { margin:6px 0 0; padding:0; list-style:none; max-height:160px; overflow:auto; }
.item-list li { display:flex; flex-wrap:wrap; gap:4px 16px; padding:5px 0; border-bottom:1px solid var(--el-border-color-lighter); }
.rule-list { margin:8px 0; padding-left:18px; }
.issues { color:var(--el-color-warning-dark-2); }
.pages { justify-content:flex-end; padding-top:10px; }
.footer-note { margin:12px 0 0; }
.empty { padding:16px; }
</style>
