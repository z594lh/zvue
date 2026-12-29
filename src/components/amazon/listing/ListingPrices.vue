<template>
  <div v-if="row.kind!=='parent'" class="prices">
    <button class="normal" @click="emit('action','price')" title="查看报价与促销">
      <span>普通价</span><b>{{ row.our_price ?? '—' }}</b><small v-if="row.our_price!=null">{{ row.currency }}</small>
    </button>
    <button class="activity" :title="hint" @click="emit('action',row.promotion_summary?'promo':'price')">
      <span>活动价</span>
      <small v-if="row.activity_price!=null && historical" class="history">{{ failed ? '同步失败 · 上次' : '历史参考' }}</small>
      <template v-if="row.activity_state==='coupon'">
        <b>券后约 {{ row.activity_price }}</b><small>券前 {{ row.before_coupon }} ›</small>
      </template>
      <b v-else-if="row.activity_price!=null">约 {{ row.activity_price }}</b>
      <em v-else>{{ stateLabel }}</em>
      <small v-if="failed && row.activity_price==null && row.activity_state!=='failed'">同步失败</small>
      <small v-if="row.promotion_summary && row.activity_state!=='coupon' && !historical">{{ promoLabel }} ›</small>
      <small v-else-if="historical && row.promotion_summary && row.activity_state!=='coupon'">{{ row.activity_price==null ? '上次记录' : '' }} ›</small>
    </button>
    <el-popover v-if="showCost && row.cost_price" trigger="click" placement="right" :width="338">
      <template #reference>
        <button class="cost" title="按目标利润率查看售价，不含广告费和退款">
          <span>成本价</span><b>{{ targets[0]?.price ?? '暂缺' }}</b><small>利润率 ›</small>
        </button>
      </template>
      <div class="margin-panel">
        <strong>目标利润率与售价</strong>
        <p>{{ row.shop_name }} · {{ row.sku }}</p>
        <p v-if="row.cost_price.note">{{ row.cost_price.note }}</p>
        <template v-else>
          <div v-for="t in targets" :key="t.margin">
            <span>{{ t.margin ? t.margin+'%' : '0% · 保本' }}</span>
            <b>{{ t.price==null ? '无法达到' : t.price+' '+row.cost_price.currency }}</b>
          </div>
          <div><span>采购 / 件</span><b>{{ row.cost_price.purchase_cny }} CNY</b></div>
          <div><span>头程 / 件 · 最近运单</span><b>{{ row.cost_price.headway_cny }} CNY</b></div>
          <div><span>FBA 配送 · {{ row.cost_price.fba_from_order ? '近期发货记录' : '费用估算' }}</span><b>{{ row.cost_price.fba_fee }} {{ row.cost_price.currency }}</b></div>
          <div><span>佣金率</span><b>{{ Number(row.cost_price.commission_pct) }}%</b></div>
          <p>按 1 CNY ≈ {{ row.cost_price.exchange_rate }} USD 折算，单件固定成本 {{ row.cost_price.fixed }} USD。</p>
          <p>各档沿用同一配送费，实际费用可能随成交价变化。</p>
          <p>售价按单件成本除以（1 − 佣金率 − 目标利润率），向上取整到分。</p>
        </template>
        <strong>试算不含广告费和退款。</strong>
      </div>
    </el-popover>
  </div>
  <span v-else>—</span>
</template>
<script setup>
import { computed } from 'vue'
import { promotionTime, promotionTypeLabels } from '@/services/amazon/listingPromotions'

const props=defineProps({row:{type:Object,required:true},showCost:Boolean})
const emit=defineEmits(['action'])
const targets=computed(()=>props.row.cost_price?.targets || [])
const labels={none:'—',missing:'报价待核实',conditional:'需核实条件',failed:'同步失败',not_synced:'未同步'}
const stateLabel=computed(()=>labels[props.row.activity_state] || '—')
const promoLabel=computed(()=>{
  const p=props.row.promotion_summary
  if(!p) return ''
  if(p.upcoming_only) return '即将开始'
  return p.count>1 ? p.count+' 项优惠' : promotionTypeLabels[p.types[0]] || '查看优惠'
})
const failed=computed(()=>props.row.activity_sync_state==='failed')
const historical=computed(()=>failed.value || props.row.activity_sync_state==='stale')
const hint=computed(()=>{
  const r=props.row
  const lines=[]
  if(failed.value) lines.push('最近同步失败于 '+promotionTime(r.activity_attempt_at)+'（北京时间）')
  if(r.activity_snapshot_at) lines.push('上次成功同步 '+promotionTime(r.activity_snapshot_at)+'（北京时间）')
  if(r.activity_sync_state==='stale') lines.push('促销资料已超过 4 小时未更新。')
  if(historical.value && r.activity_snapshot_at) lines.push('仅供参考，按上次同步的报价和活动计算，实际优惠可能已变化。')
  if(r.activity_state==='not_synced') lines.push('尚未同步报价与促销。')
  if(r.activity_state==='none') lines.push('没有匹配当前时段的活动。')
  if(r.activity_state==='conditional') lines.push('活动时段、买家资格或叠加规则无法确认。')
  if(r.activity_state==='missing') lines.push('缺少匹配的报价，无法试算。')
  if(r.activity_price!=null) {
    lines.push(r.activity_state==='coupon' ? '按购买一件并成功使用一张普通券试算，未领券时参考券前价。' : '按普通买家购买一件试算。')
    lines.push('实际成交以订单为准。')
  }
  return lines.join('\n')
})
</script>
<style scoped>
.prices{font-size:12px;font-variant-numeric:tabular-nums}
.prices button{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;line-height:22px;background:none;border:0;padding:0;font:inherit;cursor:pointer;color:#1c304f;min-height:23px}
.prices span,.prices em{font-style:normal;color:#687992}
.prices b{font-size:14px;font-weight:600}
.prices .normal b{font-size:16px}
.prices small{font-size:12px;color:#667992}
.prices .activity b,.prices .activity small{color:#a95112}
.prices .activity .history{font-size:11px;color:#965411;background:#fff4df;border-radius:4px;padding:1px 4px}
.prices .cost small,.prices button:hover{color:#315ad4}
.prices button:hover b{text-decoration:underline}
.margin-panel{font-size:13px;color:#233653;font-variant-numeric:tabular-nums}
.margin-panel div{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #edf1f6}
.margin-panel p{margin:6px 0 10px;color:#687992;overflow-wrap:anywhere}
</style>
