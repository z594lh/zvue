<template>
  <ConversationPanel title="个人助手" audience="仅自己可见" :visible="panel.visible" :serial="panel.serial"
    v-model:mode="panel.mode" v-model:history-open="historyOpen" v-model:error="error" :loading="loading"
    @refresh="refresh" @minimize="minimize" @dragover.prevent @drop.prevent="drop" @paste="paste">
    <template #actions>
        <button type="button" class="new-chat" title="新对话" aria-label="新对话" :disabled="sending" @click="newChat()"><el-icon><Plus/></el-icon><span>新对话</span></button>
    </template>
    <template #history>
        <el-input v-model="query" :prefix-icon="Search" placeholder="搜索对话或 ASIN" clearable @input="search" @keyup.enter="search" />
        <div v-if="filterAsin" class="scope-tags"><el-tag closable @close="filterAsin='';search()">{{filterAsin}}</el-tag></div>
        <div v-for="[id,d] in otherDrafts" :key="id" class="session-item">
          <button class="pick" :disabled="sending" @click="select(null,id)">
            <strong>草稿 · {{ d.text || d.products[0]?.asin || '图片' }}</strong>
          </button>
          <button class="dots" v-if="!d.retry" aria-label="移除草稿" @click="drafts.delete(id)">×</button>
        </div>
        <div class="section-caption">我的对话</div>
        <div v-for="row in sessions" :key="row.id" class="session-item" :class="{selected:row.id===selectedId}">
          <button type="button" class="pick" :disabled="sending" @click="select(row)">
            <strong>{{row.pinned?'★ ':''}}{{row.title || '新对话'}}</strong>
            <small>{{row.state==='archived'?'已归档 · ':''}}{{time(row.updated_at).slice(5,16)}}
              <em v-if="['queued','running'].includes(row.status)">分析中</em>
              <em v-else-if="row.status==='failed' || row.status==='unknown'">异常</em>
              <em v-else-if="row.unread">未读</em>
            </small>
          </button>
          <el-dropdown trigger="click" @command="cmd=>manage(row,cmd)">
            <button class="dots" aria-label="管理会话">•••</button>
            <template #dropdown><el-dropdown-menu>
              <el-dropdown-item command="rename">重命名</el-dropdown-item>
              <el-dropdown-item command="pin">{{row.pinned?'取消置顶':'置顶'}}</el-dropdown-item>
              <el-dropdown-item command="archive">{{row.state==='active'?'归档':'取消归档'}}</el-dropdown-item>
              <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
            </el-dropdown-menu></template>
          </el-dropdown>
        </div>
        <p v-if="!sessions.length" class="section-caption">暂无对话</p>
        <el-button v-if="moreSessions" link @click="loadSessions(true)">加载更多</el-button>
    </template>
        <div class="chat-context" v-if="session"><strong>{{session.title}}</strong>
          <el-button link type="primary" @click="readMemory">会话记忆</el-button>
          <small v-if="session.state==='archived'">已归档</small>
        </div>
        <div ref="scroller" class="chat-scroll" @scroll.passive="onScroll" @wheel.passive="armed=true" @touchmove.passive="armed=true"
          @keydown.up="armed=true" @keydown.page-up="armed=true" @keydown.home="armed=true" tabindex="0" aria-label="对话消息，向上滚动查看更早消息">
          <div v-if="moreMessages" class="history-loader"><el-button round :loading="messagesLoading" :disabled="messagesLoading" @click="loadMessages(true)">{{ messagesLoading?'正在加载更早消息':'查看更早消息' }}</el-button><small>向上滚动可自动加载</small></div>
          <div v-if="!items.length && !messagesLoading && !sending && !pendingTasks.length" class="welcome">
            <h2>{{selectedProducts.length?'想了解这些商品的哪些情况？':'今天想分析什么？'}}</h2>
            <p>添加商品查阅经营数据，或粘贴截图一起分析。</p>
            <div><el-button round @click="add('products')" :disabled="!canEdit">＋ 添加 ASIN</el-button><el-button round @click="add('image')" :disabled="!canEdit || currentModel?.images===false"><el-icon><Picture/></el-icon> 上传图片</el-button></div>
          </div>
          <template v-for="(item,index) in timeline" :key="selectedId+'-'+item.id">
            <div v-if="!index || day(item.created_at)!==day(timeline[index-1].created_at)" class="chat-day">{{ day(item.created_at) }} · 北京时间</div>
            <ConversationMessage v-if="!item.processOnly || !pendingIds.has(item.task?.id)" :role="item.role" :auxiliary="item.auxiliary" :data-message-id="item.id"
              :title="item.title" :time="time(item.created_at)" :text="item.text">
                <template #meta><el-tag v-if="item.role==='user' && ['discussion','proposal'].includes(item.task?.chat_mode)" size="small" effect="plain">{{ item.task.chat_mode==='proposal'?'生成方案':'讨论' }}</el-tag><small v-if="item.actor && item.role==='erp'">授权/发起人：{{ item.actor }}</small></template>
                <template #before>
                  <el-tag size="small" v-if="item.shop">{{item.shop.name}} · 全店汇总</el-tag><div v-if="item.products?.length" class="scope-tags"><el-tag v-for="p in item.products" :key="p.id" size="small" @click="filterProduct(p)">{{p.product_name || p.sku}} · {{p.asin}}</el-tag></div>
                  <ChatImage v-for="id in item.images" :key="id" :id="id"/>
                  <p v-if="item.processOnly && !item.task?.stream_text" class="attachment-note">{{ item.processNote }}</p><div v-if="item.processOnly && item.task?.stream_text" class="message-body streaming">{{item.task.stream_text}}</div>
                </template>
                <template #actions>
                    <button v-if="canEdit && item.role==='assistant'" @click="quote(item)">引用</button>
                    <button v-if="canEdit && item.event_type==='user_message'" @click="reuse(item)">再次提问</button>
                    <small v-if="item.role==='assistant' && item.task?.usage?.total_tokens">{{item.task.usage.total_tokens.toLocaleString()}} tokens</small>
                </template>
                  <small v-if="item.questionPreview" class="attachment-note">以上为实际提问的自然语言摘要，完整提问与约束可在下方展开。</small>
                  <p v-if="item.error_note" class="reply-warning">{{ item.error_note }}</p>
                  <div v-if="item.task && !item.task.legacy && item.role==='user' && item.task.status!=='completed' && !pendingIds.has(item.task.id)" class="human-task-state"><el-tag size="small" :type="taskType(item.task.status)">{{ taskName(item.task) }}</el-tag><span>{{ item.task.message }}</span><el-button v-if="!terminal(item.task.status)" link type="warning" @click="cancelTask(item.task)">{{ item.task.status==='queued'?'取消排队':'停止后续分析' }}</el-button></div>
                  <details v-if="item.task?.status==='completed' && item.task.result?.type==='propose_plan' && item.task.result.response_message_id===item.id" class="plan-details"><summary>本次优化计划 · 查看 / 确认执行</summary><AiActionConfirmation :task="item.task" :viewer-id="viewerId" :current="session?.state==='active' && !!capabilities.confirm_execution" :enabled="true" :worker-online="!!worker.online" @updated="poll" /></details>
                  <AiToolRounds v-if="item.nativeTrace" :session-id="selectedId" :message-id="item.id" :version="`${item.records.at(-1)?.id}:${item.task?.status}`" @original="readOriginal"/>

                  <details v-if="!item.legacy && item.records.length" class="message-inspector">
                    <summary>上下文与原始 JSON<small>（{{ item.records.length }} 条原始记录）</small></summary>
                    <section v-for="record in item.records" :key="record.id" class="audit-record">
                      <header><strong>{{ record.title }}</strong><time>{{ time(record.created_at) }} 北京时间</time></header>
                      <details v-if="record.text" class="record-content"><summary>展开完整提问／记录正文</summary><div class="technical-content">{{ record.text }}</div><button type="button" class="collapse-inspector" @click="collapseDetails">收起记录正文 <span aria-hidden="true">⌃</span></button></details>
                      <p v-if="record.interaction" class="attachment-note">配置 {{ record.interaction.version_id?'#'+record.interaction.version_id:'系统初始版' }} · {{ record.delivery_note }}</p>
                      <small v-if="record.usage" class="message-usage">输入 {{ record.usage.prompt_tokens ?? '未知' }} / 输出 {{ record.usage.completion_tokens ?? '未知' }} token<template v-if="record.usage.prompt_cache_hit_tokens!=null"> · 缓存命中 {{ record.usage.prompt_cache_hit_tokens }}</template></small>
                      <button v-if="record.has_original!==false" class="message-file" @click="readOriginal(record)"><span>JSON</span><strong>{{ record.attachment_name }}</strong><small>查看完整请求、上下文与原始记录 ↗</small></button>
                    </section>
                    <button type="button" class="collapse-inspector" @click="collapseDetails">收起上下文与原始 JSON <span aria-hidden="true">⌃</span></button>
                  </details>
            </ConversationMessage>
          </template>
          <ConversationProgress v-if="sending && !pendingTasks.length"/>
          <template v-for="task in pendingTasks" :key="'pending-'+task.id">
            <div v-if="task.stream_text" class="message-body streaming">{{task.stream_text}}</div>
            <ConversationProgress :task="task" :writing="!!task.stream_text" :title="task.message">
              <el-button link size="small" @click="cancelTask(task)">{{task.status==='queued'?'取消排队':'停止后续步骤'}}</el-button>
            </ConversationProgress>
          </template>
        </div>
        <button v-if="newMessages || away" class="new-messages" @click="scrollBottom">{{newMessages?'有新消息 ↓':'回到底部 ↓'}}</button>
        <footer class="chat-composer">
          <small v-if="!worker.online" class="offline">AI 后台未在线，仍可查看历史和编辑草稿</small>
          <div class="scope-tags" v-if="selectedProducts.length">
            <el-tag v-for="p in selectedProducts" :key="p.id" :closable="canEdit" :title="p.shop_name+' · '+p.asin+' · '+p.sku" @close="setProducts(selectedProducts.filter(r=>r.id!==p.id))" @click="filterProduct(p)">
              {{p.product_name || p.asin}} · {{p.asin}}
            </el-tag>
          </div>
          <div v-if="attachments.length" class="image-strip">
            <div v-for="(file,i) in attachments" :key="file.key">
              <ChatImage v-if="file.id" :id="file.id" :local="file.local"/>
              <button v-else-if="file.error" type="button" :title="file.error" @click="upload(file)">重试上传</button>
              <small v-else>上传中…</small>
              <button v-if="canEdit" type="button" aria-label="移除图片" @click="removeImage(i)">×</button>
            </div>
          </div>
          <input type="file" hidden ref="files" multiple accept="image/jpeg,image/png,image/webp,image/gif" @change="onFiles"/>
          <el-input ref="promptInput" v-model="draft" type="textarea" :autosize="{minRows:2,maxRows:7}" :maxlength="4000" :disabled="!canEdit" :placeholder="session?.state==='archived'?'旧对话只读，请切换当前对话':chatMode==='proposal'?'说明优化目标，AI按需查数据并生成计划（允许不改动）':'输入问题，或粘贴图片'" @input="persistDraft" @keydown="onKeydown" />
          <div class="composer-actions">
            <div class="chat-mode">
            <el-dropdown trigger="click" :disabled="!canEdit" @command="add">
              <button type="button" class="add-btn" aria-label="添加商品或图片" :disabled="!canEdit">＋</button>
              <template #dropdown><el-dropdown-menu>
                <el-dropdown-item command="products"><el-icon><Goods/></el-icon>添加商品 ASIN</el-dropdown-item>
                <el-dropdown-item command="image" :disabled="currentModel?.images===false"><el-icon><Picture/></el-icon>上传图片</el-dropdown-item>
              </el-dropdown-menu></template>
            </el-dropdown>
            <FeatureGuide v-if="viewerId" :key="viewerId" :feature-key="`ai-chat-modes-v1:user:${viewerId}`" title="有两种聊天方式" :description="'讨论：像平常聊天一样，提问、分析和讨论。\n生成方案：AI 必须给出一份优化方案，经你批准后才允许执行。'" placement="top-start" :enabled="panel.visible && !loading && canCompose && !originalVisible && !memoryVisible"><el-radio-group v-model="chatMode" :disabled="!canCompose || sending || !!retryToken" size="small" @change="persistDraft"><el-radio-button value="discussion">讨论</el-radio-button><el-radio-button value="proposal" :title="selectedProducts.length!==1?'请先选择一个商品':'生成可确认执行的优化方案'" :disabled="selectedProducts.length!==1">生成方案</el-radio-button></el-radio-group></FeatureGuide><el-radio-group v-else v-model="chatMode" disabled size="small"><el-radio-button value="discussion">讨论</el-radio-button><el-radio-button value="proposal" :title="selectedProducts.length!==1?'请先选择一个商品':'生成可确认执行的优化方案'" :disabled="selectedProducts.length!==1">生成方案</el-radio-button></el-radio-group><el-tooltip content="两种模式都接续相同自然问答、自动摘要并按需查询ERP。讨论直接回答；生成方案还需提交通过校验的计划，允许零改动，确认后才执行。" placement="top"><span class="mode-help" tabindex="0">?</span></el-tooltip></div>
            <el-select v-if="models.length>1" class="model-select" aria-label="选择对话模型"
              :model-value="currentModel?.id" size="small" :disabled="modelLocked || !canEdit" @change="changeModel">
              <el-option v-for="model in models" :key="model.id" :value="model.id" :label="model.model"
                :disabled="attachments.length>0 && !model.images" />
            </el-select>
            <span class="model-name" v-else-if="currentModel">{{currentModel.model}}</span>
            <small v-if="currentModel?.images===false && attachments.length">该模型不支持图片，请移除图片或更换模型</small>
            <el-button class="send-arrow" type="primary" :loading="sending" :disabled="!canSend" :title="chatMode==='proposal'?'发送并生成方案':'发送'" :aria-label="chatMode==='proposal'?'发送并生成方案':'发送'" @click="send"><el-icon v-if="!sending"><Top/></el-icon></el-button></div>
          <small v-if="chatMode==='proposal'" class="offline">方案经你确认后才会执行</small>
          <el-button v-if="retryToken" link type="warning" :disabled="sending" @click="retrySend">上次发送结果未知 · 用原标识核对（不重复登记）</el-button>
        </footer>
    <template #dialogs>
    <ProductPicker ref="picker" @select="setProducts"/>
    <el-dialog v-model="originalVisible" :title="originalTitle" width="min(1050px, calc(100% - 24px))" top="5vh" append-to-body destroy-on-close :close-on-click-modal="false"><pre v-loading="originalLoading" class="original-content">{{ originalText }}</pre><template #footer><el-button :disabled="originalLoading || !originalText" @click="download">下载原文</el-button><el-button type="primary" @click="originalVisible=false">关闭</el-button></template></el-dialog>
    <el-dialog v-model="memoryVisible" title="会话记忆 · 仅问答与摘要" width="min(850px, calc(100% - 24px))" top="5vh" append-to-body destroy-on-close><div v-loading="memoryLoading"><p v-if="['queued','running'].includes(memoryInfo?.job_state)">正在后台整理会话记忆，可继续聊天。</p><p class="memory-note">{{ memoryInfo?.note }}</p><p v-if="memoryInfo">摘要 {{ memoryInfo.summary_id?'#'+memoryInfo.summary_id:'尚未生成' }} · 未压缩问答 {{ memoryInfo.recent_turns }} 组</p><pre class="original-content">{{ memoryInfo?.summary || '尚未达到压缩阈值；近期原问题和AI最终回答直接用于续聊。' }}</pre><details v-if="memoryInfo?.last_attempt"><summary>最近一次摘要调用与费用</summary><pre class="original-content">{{ JSON.stringify(memoryInfo.last_attempt,null,2) }}</pre></details><el-alert v-if="memoryError" :title="memoryError" type="error" :closable="false"/></div><template #footer><el-button v-if="memoryInfo?.last_attempt && ['failed','unknown'].includes(memoryInfo.last_attempt.status) && !['queued','running'].includes(memoryInfo.job_state)" :disabled="!canCompose || sending || !!retryToken || !worker.online" @click="retrySummary">重新生成摘要（可能计费）</el-button><el-button @click="readMemory">刷新</el-button><el-button type="primary" @click="memoryVisible=false">关闭</el-button></template></el-dialog>
    </template>
  </ConversationPanel>
</template>

<script setup>
import {computed, ref, nextTick, watch, onBeforeUnmount, onMounted} from 'vue'
import {Plus,Goods,Picture,Search,Top} from '@element-plus/icons-vue'
import ConversationPanel from './ConversationPanel.vue'
import ConversationMessage from './ConversationMessage.vue'
import ConversationProgress from './ConversationProgress.vue'
import {panel,minimize,reset} from './assistant'
import ProductPicker from './ProductPicker.vue'
import ChatImage from './ChatImage.vue'
import { conversationTime } from '@/utils/aiOperationConversation'
import AiActionConfirmation from '@/components/AiActionConfirmation.vue'
import AiToolRounds from '@/components/AiToolRounds.vue'
import FeatureGuide from '@/components/FeatureGuide.vue'
import {useChatDetails} from './useChatDetails'
import {useChatDirectory} from './useChatDirectory'
import {useChatDrafts} from './useChatDrafts'
import {useChatMessages} from './useChatMessages'
import {useChatSend} from './useChatSend'
import {useChatAttachments} from './useChatAttachments'

const loading=ref(false),error=ref(''),selectedId=ref(''),session=ref(null),sending=ref(false)
const worker=ref({online:false}),capabilities=ref({}),viewerId=ref('')
const historyOpen=ref(panel.mode!=='floating' && window.innerWidth>854)
let active=true
const time=conversationTime
/** 统一按北京时间分组，不用服务器日期或浏览器本地时区。 */
function day(value){return time(value).split(' ')[0]}
/** 提取业务错误文本，不在页面输出完整异常对象或凭证。 */
function failure(e){return e.response?.data?.message || '会话读取失败，请稍后刷新'}
const canCompose=computed(()=>!!viewerId.value && (!selectedId.value || session.value?.state==='active'))
const editor=useChatDrafts({viewerId,selectedId,capabilities,sending})
const {draft,drafts,selectedProducts,attachments,chatMode,otherDrafts,temporary,retryToken,
  persistDraft,storeLast,lastId,restoreDraft,recoverPendingDrafts,
  currentModel,models,modelLocked,changeModel}=editor
const canEdit=computed(()=>canCompose.value && !sending.value && !retryToken.value)
const {files,picker,add,setProducts,upload,removeImage,paste,drop,onFiles,quote,reuse}=
  useChatAttachments({canEdit,...editor})
const {originalVisible,originalTitle,originalLoading,originalText,readOriginal,download,
  memoryVisible,memoryLoading,memoryInfo,memoryError,readMemory,retrySummary,closeDetails}=
  useChatDetails({selectedId,canCompose,worker,sending,failure})

const directory=useChatDirectory({viewerId,selectedId,session,worker,capabilities,recoverPendingDrafts,
  error,historyOpen,failure,onDeleted:async id=>{
    if(selectedId.value===id)await select(null,'draft:'+crypto.randomUUID())
    drafts.delete(id)
  }})
const {sessions,query,filterAsin,moreSessions,loadSessions,search,manage,filterProduct}=directory
const messages=useChatMessages({viewerId,selectedId,session,loading,error,failure,directory,onRevoked:reset})
const {scroller,items,timeline,pendingTasks,moreMessages,messagesLoading,newMessages,armed,away,
  onScroll,scrollBottom,collapseDetails,clearMessages,loadMessages,cancelTask,taskName,taskType,
  terminal,follow,markRead,stopStream,poll,tick}=messages
// 首个模型请求可能晚于流式回执入列，进行中的消息直接使用任务快照。
const pendingIds=computed(()=>new Set(pendingTasks.value.map(task=>task.id)))
const {canSend,send,retrySend,onKeydown}=useChatSend({editor,canEdit,loading,worker,selectedId,
  session,sending,error,directory,messages,failure})

async function select(row,localId){
  if(sending.value)return
  if(session.value || selectedId.value || draft.value || attachments.value.length || selectedProducts.value.length || retryToken.value)persistDraft()
  if(row?.id!==selectedId.value)messages.remember()
  clearMessages()
  closeDetails()
  picker.value?.close()
  if(localId)temporary.value=localId
  session.value=row;selectedId.value=row?.id || ''
  error.value=''
  if(panel.mode==='floating' || window.innerWidth<=854)historyOpen.value=false
  storeLast(selectedId.value);restoreDraft(row)
  if(row && await loadMessages()){follow();markRead()}
}
const promptInput=ref(null)
function newChat(product){
  if(sending.value)return
  if(!selectedId.value && retryToken.value){error.value='请先核对上次发送结果';return}
  select(null,'draft:'+crypto.randomUUID())
  if(!retryToken.value){
    selectedProducts.value=product?[product]:[]
    if(product?.entry_question)draft.value=product.entry_question
    nextTick(()=>promptInput.value?.focus())
    persistDraft()
  }
}
async function refresh(){
  if(loading.value || sending.value)return
  loading.value=true
  const requested=panel.requestedSession
  try{
    if(requested){query.value='';filterAsin.value=''}
    await loadSessions()
    if(!active)return
    if(panel.entry){newChat(panel.entry);panel.entry=null;return}
    const wanted=requested || session.value?.id || lastId()
    if(wanted==='' && !session.value){await select(null);return}
    let row=sessions.value.find(r=>r.id===wanted)
    if(!row && wanted && !query.value && !filterAsin.value){
      while(!row && moreSessions.value && active){await loadSessions(true);row=sessions.value.find(r=>r.id===wanted)}
    }
    if(requested && requested!==panel.requestedSession)return
    if(requested && !row){error.value='该对话已不可用';return}
    await select(row || session.value || sessions.value.find(r=>r.state==='active') || null)
  }catch(e){error.value=failure(e)}
  finally{
    if(panel.requestedSession===requested)panel.requestedSession=null
    loading.value=false
  }
}
watch(()=>[panel.serial,loading.value,sending.value],()=>{
  if(panel.requestedSession && !loading.value && !sending.value && viewerId.value){refresh();return}
  if(panel.entry && !loading.value && !sending.value && viewerId.value){newChat(panel.entry);panel.entry=null}
})
watch(()=>panel.visible,open=>{
  if(open){follow();poll();markRead()}
  else{stopStream();picker.value?.close();closeDetails()}
})
onMounted(async()=>{await refresh();if(active)tick()})
onBeforeUnmount(()=>{active=false;drafts.clear()})
</script>

<style scoped>
.model-select{max-width:162px}
.model-name{font-size:12px;color:#536785;white-space:nowrap}
.composer-actions{flex-wrap:wrap;gap:8px}
.composer-actions small{flex:1;min-width:100px}

.collapse-inspector{display:flex;align-items:center;gap:8px;width:100%;margin-top:12px;padding:11px 12px;border:1px solid #e4ebf5;border-radius:7px;background:#f7f9fc;color:#4876ad;text-align:left;font-size:12px;cursor:pointer}
.collapse-inspector:hover{background:#edf4fd;border-color:#cbdcf3}
.collapse-inspector:focus-visible{outline:2px solid #8db8f0;outline-offset:2px}
.chat-top{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:0 0 18px;border-bottom:1px solid #e8edf4}
.chat-top strong{font-size:16px}
.chat-top small{display:block;font-size:11px;color:#8797ab;margin-top:8px}
.chat-top>div:last-child{display:flex;flex-shrink:0}
.message-file{display:flex;align-items:center;gap:10px;flex-wrap:wrap;text-align:left;background:#ffffffb0;border:1px solid #dfe7f2;border-radius:8px;padding:12px;margin-top:14px;cursor:pointer;max-width:100%;color:#527292}
.message-file>span{font-size:10px;background:#eaf1fd;padding:6px}
.message-file strong{font-size:12px}
.message-file small{font-size:10px;color:#91a3ba}
.message-usage{display:block;font-size:10px;color:#91a3ba;margin-top:6px}
.original-content{white-space:pre-wrap;overflow-wrap:anywhere;max-height:65vh;overflow:auto;font-size:12px;line-height:1.8;padding:12px;background:#f5f7fb}@media(max-width:700px){
.chat-top{flex-wrap:wrap;padding-bottom:10px}
.chat-top strong{font-size:13px}
.message-file{padding:8px}}
.mode-help{width:16px;height:16px;border:1px solid #9daec3;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:11px;color:#8095af;cursor:help}
.plan-details>summary{font-size:12px;color:#ad7a34;cursor:pointer;margin-top:12px}
.memory-note{font-size:12px;color:#8296ae;line-height:1.9}
.message-inspector{margin-top:12px}
.message-inspector>summary,.record-content>summary{font-size:11px;color:#7b92ae;cursor:pointer;line-height:1.9}
.message-inspector>summary small{font-size:10px;color:#9aa8b9}
.audit-record{margin-top:10px;padding:10px;background:#ffffffa8;border:1px solid #e1e9f3;border-radius:7px}
.audit-record>header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11px;color:#617c9c;margin-bottom:8px}
.audit-record time{font-size:10px;color:#91a0b5}
.technical-content{font-size:12px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:8px;max-height:320px;overflow:auto}
.document-source{margin-top:10px}
.document-source>small{font-size:10px;color:#8a9cb6}
.bound-documents{margin-top:12px}
.bound-documents summary{font-size:12px;cursor:pointer;color:#527eb4}
.bound-documents .message-file{width:100%;margin-top:6px;padding:8px 10px}
.attachment-note{font-size:10px;color:#8a9cb6;line-height:1.8}
.worker-status{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:10px;color:#c58651;margin-bottom:8px}
.worker-status .online{color:#459b75}
.worker-status small{font-size:10px}
.human-task-state{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px;font-size:11px;color:#8796ad}
.human-proposal{background:#fffaf1;border:1px solid #f1ddb9;border-radius:8px;padding:14px;margin-top:14px}
.human-proposal header{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.human-proposal>header>strong{font-size:13px;color:#916b36}
.human-proposal article{padding:12px 0;border-bottom:1px solid #eee3d3}
.human-proposal article strong{font-size:12px;color:#4a6588}
.human-proposal p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.8}
.human-proposal small{display:block;font-size:11px;line-height:1.8;color:#8c94a1}
.human-proposal>p{font-size:10px;color:#b38a56}@media(max-width:700px){
.worker-status{gap:3px;margin-bottom:5px}
.worker-status small{font-size:9px}
.human-proposal{padding:9px}}
.scope-tags,.image-strip,.image-strip>div{display:flex;align-items:center;gap:6px}
.image-strip button{border:none;background:none;color:#576889;cursor:pointer}



.scope-tags,.image-strip{flex-wrap:wrap;margin-bottom:8px;max-height:125px;overflow:auto}
.scope-tags :deep(.el-tag){max-width:100%;cursor:pointer}
.scope-tags :deep(.el-tag__content){overflow:hidden;text-overflow:ellipsis}

</style>
