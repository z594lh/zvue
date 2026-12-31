<template>
  <span v-if="!info">待核对</span>
  <div v-else class="check">
    <el-tooltip :content="description" placement="top">
      <button v-if="canOpen" @click.stop="open" class="inspect" v-bind="indicator(pendingGroup)">{{ label }} · {{ info.pending_orders }} 单 ›</button>
      <span v-else :class="{ muted:!info.pending_qty }">{{ label }}<template v-if="!shopId && info.pending_orders"> · {{ info.pending_orders }} 单</template></span>
    </el-tooltip>
    <small v-if="info.pending_qty">已核实 {{ info.verified_qty }} 件 · 暂估 {{ info.pending_qty }} 件</small>
    <small v-if="info.attempts!=null">{{ info.attempts ? '重试中' : '待重算' }}</small>
    <small v-if="!info.ads_ready">广告报告待齐</small>
    <small v-if="info.missing_prices">{{ info.missing_prices }} 件缺价</small>
    <small v-if="Number(info.unassigned_refund)">部分退款未分到 SKU</small>
    <el-dialog v-model="visible" append-to-body destroy-on-close width="min(950px,94vw)" :title="day+' · 待核实订单'">
      <p>{{ description }} 订单状态为当前值，金额为本次核算时的暂估销售额。</p>
      <el-alert v-if="error" type="error" :title="error" :closable="false"/>
      <el-table v-else v-loading="busy" :data="rows" max-height="460">
        <el-table-column label="订单号" width="202">
          <template #default="{row:item}">
            <router-link v-bind="visit([...pendingGroup,item.order_id],{group:pendingGroup,row:day})" :to="{name:'AmazonOrders',query:{shop_id:shopId,amazon_order_id:item.order_id}}" @click="visible=false">{{ item.order_id }}</router-link>
          </template>
        </el-table-column>
        <el-table-column prop="sku" label="SKU" min-width="130"/>
        <el-table-column label="当前状态" width="122"><template #default="{row:item}">{{ statuses[item.current_status] || item.current_status || '待核对' }}</template></el-table-column>
        <el-table-column prop="qty" label="件数" width="66"/>
        <el-table-column label="销售额 USD" align="right" width="120"><template #default="{row:item}">{{ item.sales==null?'—':Number(item.sales).toFixed(2) }}</template></el-table-column>
        <el-table-column label="暂估依据" min-width="142"><template #default="{row:item}">{{ reasons[item.reason] || '报价快照' }}</template></el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>
<script setup>
import { useVisitMarks } from '@/composables/workspace/useVisitMarks'
import { computed,ref,onDeactivated } from 'vue'
import { hasPermission } from '@/composables/usePermission'
import { api } from '@/services/api'
const props=defineProps({ row:{type:Object,required:true} })
const { visit, indicator } = useVisitMarks()
const info=computed(()=>props.row.check_info)
const day=computed(()=>(props.row.report_date || props.row.start).slice(0,10))
const shopId=computed(()=>props.row.shop_id ?? info.value?.shop_id)
const pendingGroup=computed(()=>['pending',shopId.value,day.value])
const canOpen=computed(()=>shopId.value && info.value.pending_orders>0 && hasPermission('amazon_orders:page'))
const label=computed(()=>info.value.pending_qty ? (info.value.verified_qty?'部分暂估':'全部暂估') : info.value.verified_qty?'发货费用已核实':'无发货商品')
const description='按购买日归属。未匹配发货流水的商品暂估费用，缺价件不计销售额。已核实表示已匹配发货流水，配送费按基础费计算。优惠返还见经营对账，后续退款仍会回算。'
const reasons={order_item:'订单商品金额',listing:'Listing 报价',promotion:'促销报价快照',fba_replacement_order:'免费补发',missing_price:'缺价，未计销售额'}
const statuses={Pending:'待确认',Shipped:'已发货',Unshipped:'未发货',PartiallyShipped:'部分发货',Canceled:'已取消'}
const visible=ref(false),rows=ref([]),busy=ref(false),error=ref('')
onDeactivated(()=>{visible.value=false})
async function open () {
  visible.value=true
  busy.value=true
  error.value=''
  rows.value=[]
  try {
    const {data}=await api.get('/reports/business/pending',{params:{shop_id:shopId.value,date:day.value}})
    rows.value=data.data
  } catch (e) { error.value=e.response?.data?.message || '订单明细加载失败' }
  finally { busy.value=false }
}
</script>
<style scoped>
.check{color:#a45c09;line-height:20px}.muted{color:#34655a}
.check small{display:block;font-size:12px}.inspect{font:inherit;color:#2955c7;cursor:pointer;background:none;border:0;padding:0}
.inspect:hover{text-decoration:underline}a{color:#3156c7}p{margin:0 0 16px;color:#596984}
</style>
