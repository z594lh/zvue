<template>
  <section v-loading="loading" class="operation-detail">
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-empty v-if="detail?.legacy" description="旧数据，无法查看；请使用当前版本重新分析" />
    <template v-if="detail && !detail.legacy">
      <header class="detail-summary"><div><strong>{{ detail.managed.asin }} · {{ detail.run.run_date }}</strong><p>{{ source==='human'?'人工生成方案 · 确认后执行':'每日自动优化执行' }} · 北京时间任务日 · 报告截至 {{ detail.run.report_date }} · 记录 #{{ detail.run.id }}</p></div><el-button :loading="loading" @click="loadDetail">刷新详情</el-button></header>
      <el-alert v-if="detail.run.audit_context" :title="`执行人：${detail.run.audit_context.executor.name}（AI运营） · ${detail.run.trigger_source==='scheduled'?'授权启用人':'人工发起人'}：${detail.run.audit_context.initiated_by.name}`" type="info" :closable="false" style="margin-bottom:16px" />
      <AiActionConfirmation v-if="source==='daily' && detail.plan?.result?.actions?.some(a=>a.approval==='confirm')"
        :key="detail.plan.id" daily current enabled :task="{plan_id:detail.plan.id,result:{plan:detail.plan.result}}" @updated="loadDetail();emit('reviewed')"/>
      <el-alert v-if="detail.plan?.status!=='ready'" :title="detail.run.message" type="warning" :closable="false" />
      <el-alert v-if="detail.plan?.usage?.memory?.limited"
        :title="`本次使用有限的会话记忆，有 ${detail.plan.usage.memory.omitted_turns} 组未压缩问答未纳入分析${detail.plan.usage.memory.summary_omitted ? '，上次摘要也超出预算' : ''}。`"
        type="warning" :closable="false" style="margin-top:8px" />
      <AiOperationExecutions v-if="source==='human' && detail.plan" :plan="detail.plan" :initial-records="detail.executions"/>
      <el-tabs v-else v-model="tab" class="detail-tabs">
        <el-tab-pane :label="`本次改动（${detail.run.summary.change_count || 0}）`" name="changes" lazy><AiOperationChanges v-if="detail.plan" :plan="detail.plan" /></el-tab-pane>
        <el-tab-pane label="往期改动待观察" name="observations" lazy><AiOperationObservations :detail="detail" /></el-tab-pane>
        <el-tab-pane label="执行与回读" name="executions" lazy><AiOperationExecutions v-if="detail.plan" :plan="detail.plan" :run-id="source==='daily'?detail.run.id:null" :initial-records="detail.executions" @recovered="loadDetail" /></el-tab-pane>
        <el-tab-pane label="资料快照" name="facts" lazy><AiOperationFacts v-if="detail.plan" :result="detail.plan.facts" /></el-tab-pane>
        <el-tab-pane v-if="source==='daily' && detail.plan?.conversation_events?.length" label="托管分析记录" name="trace" lazy>
          <details v-for="event in detail.plan.conversation_events" :key="event.id" class="daily-event" @toggle="toggleEvent($event,event.id)">
            <summary>第 {{ event.round_no }} 轮 · {{ eventNames[event.event_type] || event.event_type }} · #{{event.id}}</summary>
            <pre v-if="opened[event.id]">{{ JSON.stringify(event.payload,null,2) }}</pre>
            <el-button text type="primary" @click="$event.currentTarget.closest('details').open=false">收起记录 ↑</el-button>
          </details>
        </el-tab-pane>
      </el-tabs>
      <el-button v-if="detail.plan?.ai_call?.prompt?.conversation" link type="primary" @click="openConversation">查看 AI 运营托管对话 ↗</el-button>
    </template>
  </section>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { getAiOptimizationDetail } from '@/services/api.js'
import AiActionConfirmation from '@/components/AiActionConfirmation.vue'
import AiOperationChanges from '@/components/AiOperationChanges.vue'
import AiOperationFacts from '@/components/AiOperationFacts.vue'
import AiOperationExecutions from '@/components/AiOperationExecutions.vue'
import AiOperationObservations from '@/components/AiOperationObservations.vue'
const opened=ref({})
const eventNames={model_request:'发给 AI 的请求',model_response:'AI 回复',data_response:'工具返回',execution_feedback:'执行结果',execution_recovery:'执行核对'}
function toggleEvent(event,id){opened.value[id]=event.target.open}
const props=defineProps({runId:{type:[String,Number],required:true},source:{type:String,default:'daily'}})
const emit=defineEmits(['open-chat','reviewed'])
const detail=ref(null),loading=ref(false),error=ref(''),tab=ref('changes')
let revision=0,active=true

/** 只读取选中优化记录，版本号阻止关闭或切记录后迟到响应覆盖弹框。 */
async function loadDetail(){
  const current=++revision;loading.value=true;error.value=''
  try{const {data}=await getAiOptimizationDetail(props.source,props.runId);if(active && current===revision)detail.value=data.data}
  catch(e){if(active && current===revision)error.value=e.response?.data?.message || '优化详情读取失败'}
  finally{if(current===revision)loading.value=false}
}

/** 更换记录时清空上一份内容并默认打开真实问答，不沿用旧记录标签。 */
function selectRecord(){detail.value=null;tab.value='changes';loadDetail()}

/** 把原会话/方案定位交给托管页，详情本身不嵌套另一套聊天。 */
function openConversation(){emit('open-chat',{asin:detail.value.managed.asin,managed_id:detail.value.managed.id,conversation_id:detail.value.plan.ai_call.prompt.conversation.id,plan_id:detail.value.plan.id})}

/** 组件销毁后丢弃未完成读取，避免嵌套弹框关闭后出现旧数据。 */
function stop(){active=false;revision++}
watch(()=>[props.source,props.runId],selectRecord,{immediate:true})
onBeforeUnmount(stop)
</script>

<style scoped>
.daily-event{margin:8px 0;border:1px solid #e2e9f5;border-radius:8px}
.daily-event summary{color:#44628e;cursor:pointer;padding:12px}
.daily-event pre{max-height:55vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;background:#f6f9fc;padding:12px;margin:0}
.operation-detail{min-height:180px;color:#344a64}.detail-summary{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:20px;flex-wrap:wrap}.detail-summary strong{font-size:16px;color:#304a6b}.detail-summary p{font-size:12px;color:#8d9aab}.detail-tabs :deep(.el-tabs__header){position:sticky;top:0;background:white;z-index:2;margin-bottom:22px}.operation-detail :deep(.ai-facts-panel){padding:0;background:white}.operation-detail :deep(.execution-panel){padding-top:0;border:0;margin-top:0}
</style>
