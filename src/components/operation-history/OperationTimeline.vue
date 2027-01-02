<template>
  <div ref="panel" class="timeline" v-loading="loading" aria-live="polite">
    <el-result v-if="error" icon="warning" :title="error">
      <template #extra><el-button @click="$emit('retry')">重新加载</el-button></template>
    </el-result>
    <el-empty v-else-if="!loading && !rows.length" description="所选范围内暂无运营记录" />
    <template v-for="(row,i) in rows" :key="(row.kind || 'ads') + row.id">
      <h4 v-if="!i || day(row) !== day(rows[i-1])">{{ day(row) }}</h4>
      <article :class="{listing:row.kind==='listing'}">
        <time :title="'北京时间 ' + historyTime(row.timestamp)">{{ historyTime(row.timestamp, zone).slice(-8) }}</time>
        <div class="event">
          <template v-if="row.kind==='listing'">
            <span class="badge">Listing</span><strong>{{ operationNames[row.operation_type] || row.operation_type }}</strong>
            <small>{{ row.change_summary }}</small>
            <div class="status">
              <span :title="writeTips[row.write_status]" :class="{pending:row.write_status!=='accepted'}">{{ writeNames[row.write_status] || '待核实' }}</span>
              <span v-if="row.write_status==='accepted'">{{ verificationNames[row.verification_status] || '尚未核对' }}</span>
              <el-button link type="primary" size="small" :aria-expanded="Boolean(opened[row.id])" @click="opened[row.id]=!opened[row.id]">
                {{ opened[row.id] ? '收起详情' : '查看改动' }}
              </el-button>
            </div>
          </template>
          <template v-else>
            <span v-if="sku" class="badge">广告</span><strong>{{ row.display.change }}</strong>
            <small v-if="row.campaign">{{ row.campaign }}</small>
            <small v-if="row.display.detail">{{ row.display.detail }}</small>
            <div v-if="row.changeType !== 'CREATED'" class="values">
              <span>{{ row.display.previousValue }}</span><b>→</b><span>{{ row.display.newValue }}</span>
            </div>
            <div v-if="row.evidence" class="status">
              <span v-if="row.shared" class="shared">共享广告</span>
              <span :class="{pending:row.evidence==='current'}">{{ evidence[row.evidence] }}</span>
            </div>
          </template>
        </div>
        <div class="actor">
          <span :class="row.origin">{{ origins[row.origin] }}</span>
          <small v-if="row.origin!=='platform'">{{ row.operator_name }}</small>
          <small v-if="row.source==='ERP' && row.write_status!=='accepted'" class="pending">回执待核实</small>
        </div>
        <div class="expanded" v-if="row.kind==='listing' && opened[row.id]">
          <ListingChangeDetail :id="row.id" :sku="sku" :shop-id="shopId" />
        </div>
      </article>
    </template>
  </div>
</template>
<script setup>
/* eslint-disable no-undef */
import { ref, watch, defineAsyncComponent } from 'vue'
import { historyTime } from '@/utils/cpcHistory'
import { operationNames, writeNames, writeTips, verificationNames, origins } from './operationText'
const ListingChangeDetail = defineAsyncComponent(() => import('./ListingChangeDetail.vue'))
const props = defineProps({
  rows: { type:Array, required:true }, loading:Boolean, error:String,
  zone:{ type:String, default:'Asia/Shanghai' }, sku:String, shopId:[String, Number]
})
defineEmits(['retry'])
const panel=ref(null), opened=ref({})
const day=row => row.day || historyTime(row.timestamp, props.zone).split(' ')[0]
const evidence={ direct:'该 SKU 的推广商品', report:'当日推广报告关联', current:'仅按当前投放关系关联，历史归属待核实' }
watch(() => props.rows, () => {
  opened.value={}
  if(panel.value) panel.value.scrollTop=0
})
</script>
<style scoped src="./timeline.css"></style>
<style scoped>
.timeline{overscroll-behavior:contain}
small{display:block;color:#697b96;font-size:12px;line-height:1.6;margin-top:3px}
.status,.values{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.status{color:#748299;font-size:12px;margin-top:6px}
.badge,.shared{border-radius:4px;background:#edf3ff;color:#3358bd;font-size:12px;padding:2px 6px;margin-right:8px}
.shared{margin:0;color:#59667d;background:#f1f3f8}
.listing .badge{color:#00796a;background:#e6f7f4}
.listing .event:before{background:#11937f;box-shadow:0 0 0 4px #e3f6f2}
.expanded{grid-column:1/-1;min-width:0}
@media(max-width:760px){article{grid-template-columns:60px minmax(0,1fr) 86px;padding:12px 4px}.event{padding-left:10px}}
</style>
