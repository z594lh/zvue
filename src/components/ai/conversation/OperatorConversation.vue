<template>
  <Teleport to="body">
    <button v-if="minimized && !panel.visible" class="operator-resume" @click="restore" :title="product.asin">
      <el-icon><ChatDotRound/></el-icon>恢复托管对话
    </button>
    <ConversationPanel v-if="product" class="operator-chat" title="托管对话" audience="托管人员共同可见"
      :visible="visible" v-model:mode="mode" v-model:history-open="historyOpen" v-model:error="error"
      @minimize="hide" @refresh="refresh">
      <template #history>
        <el-input v-model="query" :prefix-icon="Search" clearable placeholder="搜索商品、SKU 或 ASIN" @input="search" @keyup.enter="listProducts()"/>
        <div class="section-caption">托管商品</div>
        <div v-for="row in catalog" :key="row.id" class="session-item" :class="{selected:row.id===product.id}">
          <button class="pick" :disabled="sending" :title="name(row)" @click="select(row)">
            <img v-if="row.main_image_url" :src="row.main_image_url" loading="lazy" alt="">
            <span><strong>{{ name(row) }}</strong><small>{{ row.shop_name }} · {{ row.asin }}</small></span>
          </button>
        </div>
        <el-button v-if="listError" link type="warning" @click="listProducts()">商品列表读取失败，重试</el-button>
        <p v-else-if="!catalog.length" class="section-caption">{{ listing?'正在加载…':'没有匹配的托管商品' }}</p>
        <el-button v-if="hasMore && !listError" link :loading="listing" @click="listProducts(true)">加载更多</el-button>
      </template>

      <div class="chat-context">
        <strong :title="name(product)">{{ name(product) }}</strong>
        <span>{{ product.shop_name }} · {{ product.asin }}</span>
      </div>
      <div ref="viewport" class="chat-scroll" tabindex="0" aria-label="AI 运营对话历史"
        @scroll.passive="onScroll" @wheel.passive="armed=true" @touchmove.passive="armed=true"
        @keydown.up="armed=true" @keydown.page-up="armed=true" @keydown.home="armed=true">
        <div v-if="before" class="history-loader">
          <el-button round :loading="loading" @click="load(true)">查看更早消息</el-button>
          <small>向上滚动可自动加载</small>
        </div>
        <div v-if="!entries.length && !error && !before" class="welcome">
          
          <h2>{{ loading?'正在读取托管对话…':'想给 AI 运营什么指导？' }}</h2>
          <p v-if="!loading">{{ state.enabled?'可以询问近期表现，或说明这个商品的优化目标。':'当前商品暂无托管记录' }}</p>
        </div>
        <template v-for="(item,index) in entries" :key="product.id+'-'+item.id">
          <div v-if="!index || day(item)!==day(entries[index-1])" class="chat-day">{{ day(item) }} · 北京时间</div>
          <ConversationMessage v-if="item.daily && item.question" role="erp" title="ERP"
            :time="conversationTime(item.question_time || item.time)" :text="item.question">
            <template #meta>
              <el-tag size="small" effect="plain">{{ item.trigger_source==='manual'?'手动触发':item.trigger_source==='scheduled'?'定时任务':'每日托管' }}</el-tag>
            </template>
          </ConversationMessage>
          <ConversationMessage v-else-if="!item.daily" role="user" :title="item.actor || '托管人员'" :time="conversationTime(item.time)" :text="item.question">
            <template #meta><el-tag size="small" effect="plain">人工指导</el-tag></template>
            <template #actions><button v-if="editable" @click="reuse(item.question)">再次提问</button></template>
          </ConversationMessage>
          <ConversationProgress v-if="pending(item) && !item.answer && !item.daily" :task="item" :title="item.note"/>
          <ConversationMessage v-else role="assistant" :title="state.operator?.name || 'AI 运营'" :time="conversationTime(item.result_time || item.time)"
            :text="item.answer" :streaming="item.status==='running'">
            <template #meta>
              <el-tag v-if="item.daily" size="small" effect="plain" :title="item.date">每日托管</el-tag>
              <el-button v-if="item.daily && item.run_id" link type="primary" size="small" @click="detail(item)">优化详情 ↗</el-button>
            </template>
            <template #actions><button v-if="editable" @click="reuse(item.answer,true)">引用</button></template>
            <ConversationProgress v-if="pending(item)" :task="item" :writing="!!item.answer" :title="item.note"/>
            <div v-else-if="item.status!=='completed' || !item.answer" class="reply-warning">
              {{ item.note || '暂无公开回复，请查看任务详情。' }}
            </div>
          </ConversationMessage>
        </template>
        <ConversationProgress v-if="sending && !entries.some(pending)"/>
      </div>
      <button v-if="away" class="new-messages" @click="bottom">回到底部 ↓</button>
      <footer class="chat-composer">
        <div class="chat-mode">
          <el-tag size="small" effect="plain">托管指导</el-tag>
          <small>成功的问答会进入该商品的托管记忆，供每日优化参考。</small>
        </div>
        <el-input ref="editor" v-model="draft" type="textarea" :autosize="{minRows:2,maxRows:7}" :maxlength="4000" :disabled="!editable"
          placeholder="向 AI 运营提问或发送指导，Shift + Enter 换行" @keydown="keydown"/>
        <div class="composer-actions">
          <small>{{ hint }}</small>
          <el-button v-if="retry" :loading="sending" @click="submit">核对原发送</el-button>
          <el-button v-else type="primary" :disabled="!ready" :loading="sending" @click="send">发送指导 <el-icon><Top/></el-icon></el-button>
        </div>
      </footer>
    </ConversationPanel>
  </Teleport>
</template>

<script setup>
import {computed,nextTick,onBeforeUnmount,onDeactivated,ref,watch} from 'vue'
import {ElMessageBox} from 'element-plus'
import {ChatDotRound,Search,Top} from '@element-plus/icons-vue'
import {getAiManagedAsins} from '@/services/api'
import {getOperatorChat,sendOperatorMessage} from '@/services/ai/operator'
import {useChatScroll} from './useChatScroll'
import {conversationTime} from '@/utils/aiOperationConversation'
import {panel} from './assistant'
import ConversationPanel from './ConversationPanel.vue'
import ConversationMessage from './ConversationMessage.vue'
import ConversationProgress from './ConversationProgress.vue'

const emit=defineEmits(['detail'])
const visible=ref(false),minimized=ref(false),mode=ref('center'),historyOpen=ref(true)
const product=ref(null),state=ref({}),entries=ref([]),viewport=ref(),before=ref(null)
const error=ref(''),draft=ref(''),inFlight=ref(new Set()),loading=ref(false),retry=ref(null)
const editor=ref()
const {away,armed,onScroll,resetScroll,bottom}=useChatScroll(viewport,()=>visible.value,
  ()=>before.value && !loading.value,()=>load(true),mode)
const query=ref(''),rows=ref([]),listing=ref(false),listError=ref(false),hasMore=ref(false)
const name=row=>row.product_name || row.products?.[0]?.item_name || row.asin
const day=item=>conversationTime(item.time).split(' ')[0] || item.date
const sending=computed(()=>inFlight.value.has(product.value?.id))
const editable=computed(()=>!!state.value.enabled && !sending.value && !retry.value)
const ready=computed(()=>visible.value && editable.value && state.value.worker?.online && draft.value.trim())
const hint=computed(()=>{
  if(!state.value.worker)return '托管人员共同可见'
  if(!state.value.enabled)return '托管未开启，仅可查看'
  return state.value.worker.online?'托管人员共同可见 · 可能计费 · 不直接修改平台':'AI 后台未在线，可查看历史'
})
const pending=row=>['queued','running'].includes(row.status)
const attempts=new Map(),drafts=new Map()
let generation=0,timer,version=0,page=0,listVersion=0,searchTimer
// 从列表后面的页打开时，保证当前商品始终可见。
const catalog=computed(()=>query.value.trim() || rows.value.some(r=>r.id===product.value.id)
  ? rows.value : [product.value,...rows.value])

function search(){
  listVersion++
  clearTimeout(searchTimer)
  rows.value=[];hasMore.value=false;listing.value=true;listError.value=false
  searchTimer=setTimeout(()=>listProducts(),280)
}
async function listProducts(more=false){
  clearTimeout(searchTimer)
  const request=++listVersion,number=more?page+1:1
  listing.value=true;listError.value=false
  try{
    const {data:{data}}=await getAiManagedAsins({page:number,keyword:query.value.trim()})
    if(request!==listVersion)return
    page=number
    rows.value=more?[...rows.value,...data.list]:data.list
    hasMore.value=rows.value.length<data.total && data.list.length>0
  }catch{
    if(request===listVersion)listError.value=true
  }finally{if(request===listVersion)listing.value=false}
}
function hide(){
  generation++
  visible.value=false;minimized.value=true;mode.value='center'
  version++;listVersion++
  clearTimeout(timer);clearTimeout(searchTimer)
  loading.value=false;listing.value=false
}
function restore(){
  minimized.value=false;visible.value=true
  nextTick(refresh)
}
function refresh(){
  if(!visible.value)return
  listProducts()
  load()
}
function select(row){
  if(mode.value==='floating' || window.innerWidth<=854)historyOpen.value=false
  if(product.value?.id===row.id)return
  if(product.value)drafts.set(product.value.id,draft.value)
  generation++;version++;clearTimeout(timer)
  product.value=row
  state.value={};entries.value=[];before.value=null;error.value=''
  resetScroll()
  retry.value=attempts.get(row.id) || null
  draft.value=retry.value?.text || drafts.get(row.id) || ''
  load()
}
function open(row){
  mode.value='center';historyOpen.value=window.innerWidth>854
  minimized.value=false;visible.value=true
  query.value='';rows.value=[];hasMore.value=false
  listProducts()
  if(product.value?.id===row.id){product.value=row;load()}
  else select(row)
}
function detail(item){
  emit('detail',{id:item.run_id,source:'daily'})
}
function reuse(text,quote=false){
  draft.value=(draft.value+(draft.value?'\n':'')+(quote?'> '+text.slice(0,1500)+'\n':text)).slice(0,4000)
  editor.value?.focus()
}
async function load(earlier=false){
  if(!visible.value)return
  const request=++version
  clearTimeout(timer)
  const el=viewport.value,oldHeight=el?.scrollHeight || 0
  const initial=!entries.value.length
  loading.value=true
  try{
    const {data:{data}}=await getOperatorChat(product.value.id,earlier?before.value:null)
    if(request!==version)return
    if(!retry.value)error.value=''
    const follow=initial || !el || el.scrollHeight-el.scrollTop-el.clientHeight<80
    const old=entries.value
    const byId=new Map([...old,...data.items].map(row=>[row.id,row]))
    entries.value=Array.from(byId.values()).sort((a,b)=>Number(a.id)-Number(b.id))
    if(earlier || !old.length)before.value=data.before_id
    state.value=data
    await nextTick()
    const box=viewport.value
    if(request!==version || !box)return
    if(earlier)box.scrollTop+=box.scrollHeight-oldHeight
    else if(follow)bottom()
  }catch(e){
    if(request!==version)return
    error.value=e.response?.data?.message || '暂时无法读取托管记录'
    if([401,403,404,409].includes(e.response?.status)){state.value={};entries.value=[];before.value=null}
  }finally{
    if(request===version && visible.value){
      loading.value=false
      timer=setTimeout(()=>load(),entries.value.some(pending)?2200:18000)
    }
  }
}
function keydown(e){
  if(e.key==='Enter' && !e.shiftKey && !e.isComposing && e.keyCode!==229){e.preventDefault();send()}
}
async function send(){
  if(!ready.value)return
  const current=generation,text=draft.value
  try{await ElMessageBox.confirm('这条消息和回复将对托管人员可见，并供此商品后续优化参考。调用 AI 可能计费。','发送给 AI 运营',{confirmButtonText:'确认发送',cancelButtonText:'取消'})}catch{return}
  if(current!==generation || !ready.value || text!==draft.value)return
  retry.value={text,confirm_ai:true,request_token:crypto.randomUUID().replaceAll('-','')}
  attempts.set(product.value.id,retry.value)
  await submit()
}
async function submit(){
  if(!retry.value || sending.value || !visible.value)return
  const id=product.value.id
  inFlight.value.add(id)
  try{
    await sendOperatorMessage(id,retry.value)
    attempts.delete(id);drafts.delete(id)
    if(product.value?.id!==id)return
    retry.value=null;draft.value='';error.value=''
    bottom()
    await load()
  }catch(e){
    const rejected=[400,401,403,404,409,413,422].includes(e.response?.status) || e.response?.data?.message?.includes('不在线')
    if(rejected)attempts.delete(id)
    if(product.value?.id!==id)return
    error.value=e.response?.data?.message || '未收到发送回执，请核对原发送，避免重复计费。'
    if(rejected)retry.value=null
  }finally{inFlight.value.delete(id)}
}
function stop(){
  hide()
  minimized.value=false
  if(product.value)drafts.set(product.value.id,draft.value)
  product.value=null;entries.value=[];state.value={};rows.value=[]
}
watch(()=>panel.visible,opened=>{if(opened && visible.value)hide()})
onDeactivated(stop)
onBeforeUnmount(stop)
defineExpose({open})
</script>

<style scoped>
.operator-resume{position:fixed;z-index:1949;bottom:37px;right:94px;display:flex;align-items:center;gap:6px;background:#fff;color:#3855b6;border:1px solid #d6dff6;box-shadow:0 4px 18px #22396619;border-radius:20px;padding:10px 15px;cursor:pointer}
.operator-chat .pick{display:flex;gap:9px;align-items:center;padding:0 4px}
.pick img{width:36px;height:36px;object-fit:contain;background:white;border-radius:8px}
.pick span{min-width:0}
.pick small,.chat-context span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.chat-context span{flex-shrink:0;max-width:55%}
</style>
