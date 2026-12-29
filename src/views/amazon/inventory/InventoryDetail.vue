<template>
  <el-drawer :model-value="true" append-to-body size="min(920px, 90vw)" @close="emit('close')">
    <template #header>
      <div class="identity">
        <img v-if="row.image" :src="listingPreviewUrl(row.image)" alt=""/>
        <div><strong>{{ row.product_name }}</strong> <ShopSiteTags v-if="row.shop_name && row.marketplace_id" :row="row"/><small>{{ row.sku }} · {{ row.asin }} · FNSKU {{ row.fn_sku }}</small></div>
      </div>
    </template>
    <section class="inventory-detail">
      <el-alert v-if="row.listing_issue" :type="row.catalog_state==='exception'?'warning':'info'" :title="classification(row)" :closable="false"/>
      <el-alert v-if="row.missing_since" title="本次全量未返回此商品，以下为上次观测" type="warning" :closable="false"/>
      <div class="numbers"><div v-for="key in ['current_stock','inbound_qty','reserved_total','unfulfillable_total']" :key="key">{{labels[key]}}<strong>{{fmt(row[key])}}</strong></div></div>
      <el-tabs v-model="part">
        <el-tab-pane v-for="(name,key) in allowed" :key="key" :name="key" :label="name"/>
      </el-tabs>
      <InventoryHistory v-if="part==='history'" :shop="shop" :sku="row.sku" :zone="zone"/>
      <div v-else v-loading="loading" style="min-height:180px">
        <el-alert v-if="error" :title="error" type="error" :closable="false"/>
        <template v-if="data && part==='stock'">
          <h4>Amazon FBA 库存汇总 · {{row.marketplace_id}}</h4>
          <p>平台总量 {{fmt(data.total_quantity)}} 件，以亚马逊返回值为准。预留、不可售和入库中的明细已计入各自小计。</p>
          <div class="bar"><i v-for="(color,k) in bars" :key="k" :style="{background:color,flexGrow:data[k]||0}"/></div>
          <div class="legend"><span v-for="(color,k) in bars" :key="k"><i :style="{background:color}"/>{{ k==='fulfillable_quantity'?'可售':labels[k] }} {{ fmt(data[k]) }}</span></div>
          <div v-for="g in groups" :key="g.title" class="group">
            <h4>{{ g.title }}</h4>
            <div class="facts"><div v-for="(label,k) in g.items" :key="k">{{label}}<b>{{fmt(data[k])}}</b></div></div>
          </div>
          <div v-if="research.length" class="facts"><div v-for="v in research" :key="v.name">{{ researchLabels[v.name] || v.name }}<b>{{v.quantity}}</b></div></div>
          <p>亚马逊库存变动时间 {{ data.last_updated_time?.replace('T',' ') || '—' }} UTC · ERP 同步 {{ data.sync_time?.replace('T',' ') }}</p>
        </template>
        <template v-else-if="data && part==='shipments'">
          <p>按 SKU 关联货件。分配量含已接收部分，不再加到库存中。预约结束日仅供参考。</p>
          <el-table :data="data" stripe empty-text="没有找到匹配的货件">
            <el-table-column prop="shipment" label="货件编号" min-width="150"/>
            <el-table-column prop="name" label="名称" min-width="140" show-overflow-tooltip/>
            <el-table-column prop="warehouse" label="目的仓" width="90"/>
            <el-table-column prop="quantity" label="分配量" sortable align="right" width="98"/>
            <el-table-column prop="status" label="状态" min-width="123">
              <template #default="{row:s}">{{ states[s.status] || s.status }}{{ s.valid?'':' · 待核对' }}</template>
            </el-table-column>
            <el-table-column prop="window_end" label="预约结束" width="130" sortable/>
          </el-table>
        </template>
        <template v-else-if="data && part==='age'">
          <el-empty v-if="!data.health_date" description="没有匹配此 SKU 和 FNSKU 的库存健康报告"/>
          <template v-else>
            <p>健康报告 {{data.health_date}} · 库龄快照 {{data.age_date || '日期未知'}}</p>
            <div class="facts"><div v-for="k in bands" :key="k">{{labels[k]}}<b>{{fmt(data[k])}}</b></div></div>
            <h4>亚马逊预估</h4>
            <div class="facts"><div>冗余数量<b>{{fmt(data.excess)}}</b></div><div v-if="financial">超龄附加费<b>{{display(data,'aged_fee')}}</b></div></div>
            <p>亚马逊建议 · {{data.recommended || '—'}}</p>
          </template>
          <template v-if="data.inventory_decision"><h4>现货回收分析 · {{data.inventory_decision.date_to || '暂无日报'}}</h4><p>{{data.inventory_decision.summary}}</p></template>
        </template>
      </div>
    </section>
  </el-drawer>
</template>
<script setup>
import ShopSiteTags from '@/components/amazon/ShopSiteTags.vue'
import { ref, watch, computed, onBeforeUnmount } from 'vue'
import { listingPreviewUrl } from '@/utils/amazon/listingImages'
import { classification, parts, labels, read, display, fmt, message, bands } from './workspace'
import InventoryHistory from './InventoryHistory.vue'
const props=defineProps({row:Object,shop:Number,zone:String,initial:String,inbound:Boolean,financial:Boolean})
const emit=defineEmits(['close'])
const part=ref(props.initial),data=ref(),loading=ref(false),error=ref('')
const allowed=computed(()=>Object.fromEntries(Object.entries(parts).filter(([k])=>(props.inbound || k!=='shipments') && (props.financial || k!=='age'))))
const states={CLOSED:'已关闭',CANCELLED:'已取消',SHIPPED:'已发货',IN_TRANSIT:'运输中',RECEIVING:'接收中',DELIVERED:'已送达',WORKING:'计划中'}
const bars={fulfillable_quantity:'#365fd6',inbound_working_quantity:'#93adef',inbound_shipped_quantity:'#0fa990',inbound_receiving_quantity:'#77d6c8',reserved_total:'#f4ad54',unfulfillable_total:'#df6a61'}
const groups=[
  {title:'入库中明细',items:{inbound_working_quantity:'计划中',inbound_shipped_quantity:'已发货',inbound_receiving_quantity:'接收中'}},
  {title:'预留明细',items:{reserved_pending_customer_order:'订单预留',reserved_pending_transshipment:'调仓预留',reserved_fc_processing:'仓内处理'}},
  {title:'不可售明细',items:{unfulfillable_customer_damaged:'客户损坏',unfulfillable_warehouse_damaged:'仓库损坏',unfulfillable_distributor_damaged:'分销损坏',unfulfillable_carrier_damaged:'承运商损坏',unfulfillable_defective:'缺陷品',unfulfillable_expired:'过期品'}},
  {title:'其他数量（单独核对，不累加）',items:{researching_total:'调查中',future_supply_reserved:'未来供应预留',future_supply_buyable:'未来可售'}}
]
const researchLabels={researchingQuantityInShortTerm:'短期调查',researchingQuantityInMidTerm:'中期调查',researchingQuantityInLongTerm:'长期调查'}
const research=computed(()=>{try{return JSON.parse(data.value?.researching_breakdown || '[]') || []}catch{return []}})
let seq=0
watch(part,async k=>{
  const id=++seq
  data.value=null;error.value=''
  if(k==='history')return
  loading.value=true
  try{
    const response=await read({shop_id:props.shop,sku:props.row.sku,part:k})
    if(seq===id)data.value=response
  }catch(e){if(id===seq)error.value=message(e)}finally{if(id===seq)loading.value=false}
},{immediate:true})
onBeforeUnmount(()=>seq++)
</script>
<style scoped>
.inventory-detail,.identity{font-size:14px;color:#20324f;text-align:left;font-variant-numeric:tabular-nums}
.identity,.legend,.bar{display:flex;gap:14px;align-items:center}
.identity img{width:54px;height:54px;object-fit:contain}
.identity strong{font-size:17px}
.identity small{display:block;margin-top:6px;color:#687c99;font-size:13px}
.numbers,.facts{display:grid;gap:12px;grid-template-columns:repeat(4,1fr)}
.numbers{padding:18px 24px;background:#f4f7fc;border-radius:12px;margin-bottom:14px;color:#546985}
.numbers strong{display:block;color:#182f52;font-size:24px;margin-top:6px}
.facts{grid-template-columns:repeat(3,1fr);margin:12px 0}
.facts div{border:1px solid #e5ebf4;border-radius:8px;padding:12px;color:#526580}
.facts b{float:right;color:#193257}
h4{margin:24px 0 10px}
p,.legend{line-height:1.7;font-size:13px;color:#677b98}
.bar{border-radius:5px;overflow:hidden;gap:0;background:#f1f4fa}
.bar i{height:12px}
.legend{flex-wrap:wrap;margin-top:12px}
.legend i{display:inline-block;width:8px;height:8px;border-radius:3px;margin-right:5px}
</style>
