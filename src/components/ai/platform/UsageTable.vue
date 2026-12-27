<template>
  <section class="records">
    <header><h3>费用明细</h3>
      <el-segmented v-model="tab" :options="tabs" @change="change(1)"/>
    </header>
    <el-table v-if="tab!=='requests'" :key="tab" :data="data.groups[tab]" max-height="490" stripe>
      <el-table-column :label="labels[tab]" min-width="162" fixed prop="name">
        <template #default="{row}"><strong>{{ label(row) }}</strong>
          <small v-if="tab==='model'">{{row.provider}}</small>
        </template>
      </el-table-column>
      <el-table-column v-for="(title,k) in cols" :key="k" :prop="k" align="right" :label="title" sortable min-width="110">
        <template #default="{row}">{{ format(row,k) }}</template>
      </el-table-column>
      <el-table-column label="预估费用" align="right" min-width="165"><template #default="{row}"><UsageAmounts :amounts="row.amounts" compact/></template></el-table-column>
      <el-table-column width="72" fixed="right"><template #default="{row}"><el-button link type="primary" @click="drill(row)">详情</el-button></template></el-table-column>
    </el-table>
    <template v-else>
      <el-table :data="rows" v-loading="loading" max-height="560" stripe>
        <el-table-column prop="at" label="北京时间" width="168" fixed/>
        <el-table-column label="发起人 / 场景" min-width="136"><template #default="{row}">{{row.actor}}<small>{{scenes[row.scene]||row.scene}} · 会话 {{row.session}}</small></template></el-table-column>
        <el-table-column label="模型" min-width="160"><template #default="{row}">{{row.model}}<small>{{row.provider}} · {{row.slot}}<template v-if="row.band"> · {{row.band}}</template></small></template></el-table-column>
        <el-table-column v-for="(title,k) in parts" :key="k" align="right" :label="title" min-width="98">
          <template #default="{row}">{{num(row[k])}}</template>
        </el-table-column>
        <el-table-column label="预估费用" align="right" min-width="154"><template #default="{row}">
          {{row.reason || money({[row.currency]:row.amount})}}<small v-if="row.estimated_version">历史补算 v{{row.estimated_version}}</small>
        </template></el-table-column>
        <el-table-column width="80" fixed="right"><template #default="{row}"><el-button type="primary" link @click="detail=row">详情</el-button></template></el-table-column>
      </el-table>
      <el-pagination v-if="data.total.calls>20" class="pager" small :total="data.total.calls" :current-page="page" :page-size="20"
        layout="total, prev, pager, next" @current-change="change"/>
    </template>
    <p>命中率按有完整拆分的输入 Token 加权计算。未计价请求不计入金额，实际费用以供应商账单为准。</p>
    <el-dialog :model-value="!!detail" title="请求详情" width="min(630px,92vw)" append-to-body @close="detail=null">
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="模型">{{detail.model}}</el-descriptions-item>
          <el-descriptions-item label="状态">{{states[detail.state]||detail.state}}</el-descriptions-item>
          <el-descriptions-item label="发起人">{{detail.actor}}</el-descriptions-item>
          <el-descriptions-item label="北京时间">{{detail.at}}</el-descriptions-item>
          <el-descriptions-item label="任务 / 轮次">{{detail.task||'—'}} / {{detail.round||'—'}}</el-descriptions-item>
          <el-descriptions-item label="耗时">{{detail.elapsed==null?'—':num(detail.elapsed)+' ms'}}</el-descriptions-item>
          <el-descriptions-item label="流水">{{detail.id}}</el-descriptions-item>
          <el-descriptions-item label="计费版本">{{detail.estimated_version?'历史补算 v'+detail.estimated_version:detail.version?'v'+detail.version:'未发布'}}</el-descriptions-item>
          <el-descriptions-item label="计费时段" :span="2">{{detail.band||'未计价'}}</el-descriptions-item>
          <el-descriptions-item label="供应商请求编号" :span="2">{{detail.request||'—'}}</el-descriptions-item>
        </el-descriptions>
        <el-table :data="breakdown" style="margin:18px 0">
          <el-table-column label="项目" prop="name"/>
          <el-table-column label="Token" prop="count" align="right"/>
          <el-table-column label="每百万单价" prop="price" align="right"/>
          <el-table-column label="预估金额" prop="fee" min-width="144" align="right"/>
        </el-table>
        <strong>{{ detail.reason||'预估合计 '+money({[detail.currency]:detail.amount}) }}</strong>
      </template>
    </el-dialog>
  </section>
</template>
<script setup>
import {ref,computed,watch} from 'vue'
import {ElMessage} from 'element-plus'
import {usageScenes as scenes} from './labels'
import {num,money,pct,priceLabels,states} from './usageFormat'
import {getRequests} from '@/services/ai/platform'
import UsageAmounts from './UsageAmounts.vue'
const props=defineProps({data:{type:Object,required:true},params:{type:Object,required:true}})
const emit=defineEmits(['filter'])
const labels={model:'模型',provider:'供应商',actor:'人员',scene:'业务场景',session:'会话',requests:'请求明细'}
const tabs=Object.entries(labels).map(([value,label])=>({value,label}))
const parts={cached:'缓存命中',ordinary:'普通输入',write:'缓存写入',output:'输出'}
const cols={calls:'调用次数',input:'总输入',...parts,hit_rate:'命中率',unpriced:'未计价'}
const tab=ref('model'),page=ref(1),rows=ref([]),loading=ref(false),detail=ref(null)
let revision=0
watch(()=>props.data,()=>{revision++;page.value=1;rows.value=props.data.rows;loading.value=false;detail.value=null},{immediate:true})
const label=r=>tab.value==='scene'?scenes[r.scene]||r.scene:tab.value==='session'?'会话 '+r.session:r[tab.value]
function format(r,k){
  if(k==='hit_rate')return pct(r.hit_rate)
  if(['cached','ordinary','write'].includes(k) && r.no_split===r.calls)return '—'
  return num(r[k])
}
function drill(r){
  const k=tab.value==='actor'?'actor_id':tab.value
  const next={[k]:r[k]}
  if(k==='model')next.provider=r.provider
  tab.value='requests'
  emit('filter',next)
}
async function change(n){
  const current=++revision
  loading.value=true
  try{
    const list=n===1?props.data.rows:(await getRequests({...props.params,page:n})).data.data
    if(current===revision){rows.value=list;page.value=n}
  }catch{if(current===revision)ElMessage.error('明细读取失败，请重试')}
  finally{if(current===revision)loading.value=false}
}
const breakdown=computed(()=>{
  const d=detail.value
  if(!d)return []
  const items={input:d.ordinary,cached:d.cached,...d.parts,output:d.output}
  if(d.write && !Object.keys(d.parts).length)items.write=d.write
  if(d.cached==null){delete items.input;delete items.cached;items.unsplit=d.input}
  return Object.entries(items).map(([k,v])=>({name:priceLabels[k]||({unsplit:'输入未拆分',write:'缓存写入'})[k],
    count:num(v),price:d.rates?.[k]||'—',fee:d.charges?money({[d.currency]:d.charges[k]}):'—'}))
})
</script>
<style scoped>
.records{margin-top:28px}header{display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
h3{margin:0;font-size:16px;color:#162236}small{display:block;color:#78869a}
.pager{justify-content:flex-end;margin-top:16px}
p{font-size:12px;color:#78869a;line-height:1.8}
.records :deep(.el-segmented){max-width:100%;overflow:auto}
</style>
