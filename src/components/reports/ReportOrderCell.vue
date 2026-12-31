<template>
  <el-popover trigger="hover" placement="top" :width="330" :show-after="180" :hide-after="220"
    :disabled="!!row.shop_id" :persistent="false" @before-enter="preview">
    <template #reference>
      <span class="metric" @click.stop>
        <router-link v-if="canOpen(row)" v-bind="linkProps(row)">
          {{ value(row) }}
        </router-link>
        <span v-else :class="{preview:!row.shop_id}">{{ value(row) }}</span>
      </span>
    </template>
    <section class="breakdown" @click.stop>
      <header><strong>{{ metric==='order_count'?'订单明细':'退款明细' }}</strong><span>{{ periodLabel(row) }}</span></header>
      <div v-if="!branch || branch.busy" class="notice">正在加载店铺…</div>
      <div v-else-if="branch.error" class="notice">
        {{ branch.error }} <el-button link type="primary" @click="emit('load',branch.page)">重试</el-button>
      </div>
      <div v-else-if="!branch.items.length" class="notice">暂无店铺明细</div>
      <template v-else>
        <div class="line headings"><span>店铺 / 站点</span><span>{{ metric==='order_count'?'订单数':'退款金额 · '+currency }}</span></div>
        <div class="stores">
          <div v-for="shop in branch.items" :key="shop.shop_id" class="line">
            <ShopLabel :row="shop"/>
            <router-link v-if="canOpen(shop)" v-bind="linkProps(shop)">
              {{ value(shop) }}
            </router-link>
            <span v-else>{{ value(shop) }}</span>
          </div>
        </div>
        <el-pagination v-if="branch.total>pageSize" small :current-page="branch.page" :page-size="pageSize"
          :total="branch.total" layout="total, prev, pager, next" @current-change="emit('load',$event)" />
      </template>
    </section>
  </el-popover>
</template>

<script setup>
import { useVisitMarks } from '@/composables/workspace/useVisitMarks'
import { hasPermission } from '@/composables/usePermission'
import { display, periodLabel } from './metrics'
import ShopLabel from './ShopLabel.vue'

const props=defineProps({row:Object,metric:String,currency:String,branch:Object,pageSize:Number})
const emit=defineEmits(['load'])
const { visit } = useVisitMarks()
function preview(){
  if(!props.row.shop_id && !props.branch)emit('load',1)
}
function canOpen(row){
  return !!Number(row[props.metric]) && hasPermission('amazon_orders:page')
}
function value(row){
  if(props.metric==='order_count')return display(row.order_count,'count')
  if(row.refund_amount==null)return '—'
  return (props.currency==='USD'?'$':props.currency+' ')+display(row.refund_amount)
}
function linkProps(row){
  const {start,end}=props.row
  const {currency,metric}=props
  const refund=metric==='refund_amount'
  const query={
    business_report:'1',has_refund:refund?'1':undefined,currency,
    shop_id:row.shop_id ?? 'all',markets:row.marketplace_id,start_date:start,end_date:end
  }
  // 访问某店也点亮外层对应指标，其他店铺仍保持各自的查看状态。
  const group=['report',start,end,currency,metric]
  const id=row.shop_id ? [...group,row.shop_id,row.marketplace_id] : group
  const label=(row.shop_name || '全部授权店铺')+' · '+(refund?'查看退款订单':'查看订单')+' '+value(row)
  return {
    to:{name:'AmazonOrders',query},'aria-label':label,
    ...visit(id,{group:row.shop_id ? group : undefined,row:start})
  }
}
</script>

<style scoped>
.metric{display:inline-block;min-width:36px;padding:6px 0;margin:-6px 0}
.preview{cursor:help;border-bottom:1px dotted #acb9cc}
a{color:#315bc8;text-decoration:underline dotted;text-underline-offset:4px}
a:hover,a:focus-visible{color:#173b9a;text-decoration-style:solid}
.breakdown{font-size:13px;font-variant-numeric:tabular-nums;color:#243859}
header{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
header span,.notice,.headings{font-size:12px;color:#6b7d99}
.line{display:grid;grid-template-columns:minmax(0,1fr) minmax(92px,auto);align-items:center;padding:8px 4px;text-align:right;border-bottom:1px solid #edf1f8}
.line>:first-child{text-align:left;min-width:0}
.line :deep(.shop-label span:last-child){flex-shrink:0}
.headings{background:#f5f8fc;border-radius:5px}
.stores{max-height:48vh;overflow:auto;scrollbar-width:thin}
.line a{display:inline-block;justify-self:end;min-width:32px;padding:5px 0;margin:-5px 0;font-weight:600}
.el-pagination{margin-top:8px;justify-content:flex-end}
</style>
