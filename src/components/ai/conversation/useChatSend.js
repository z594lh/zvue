import { computed, onBeforeUnmount } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { submit } from '@/services/ai/assistant'
import { panel } from './assistant'

export function useChatSend({ editor, canEdit, loading, worker, selectedId, session, sending, error, directory, messages, failure }) {
  const {draft,attachments,chatMode,selectedProducts,retryToken,currentModel,persistDraft,
    storeLast,temporary,finishDraft,draftKey}=editor
  const {query,filterAsin,loadSessions}=directory
  const {poll,scrollBottom}=messages
  let active=true
  onBeforeUnmount(()=>{active=false})
  const canSend=computed(()=>canEdit.value && !loading.value && worker.value.online && (draft.value.trim() || attachments.value.length) &&
    (!attachments.value.length || currentModel.value?.images!==false) && attachments.value.every(f=>f.id) && (chatMode.value==='discussion' || selectedProducts.value.length===1))
  /** 区分中文输入法确认与真正Enter，Shift+Enter保持换行。 */
  function onKeydown(event){if(event.key==='Enter' && !event.shiftKey && !event.isComposing && event.keyCode!==229){event.preventDefault();send()}}
  /** 新问题先由用户确认可能计费，不接受聊天文字代替平台修改授权。 */
  async function send(){
    if(!canSend.value)return
    const source=draftKey()
    const selection={model_id:currentModel.value?.id,mode:chatMode.value,text:draft.value,sessionId:selectedId.value,product_ids:selectedProducts.value.map(p=>p.id),images:attachments.value.map(f=>f.id)}
    if(new Set(selection.images).size!==selection.images.length){ElMessage.warning('请移除重复图片');return}
    try{await ElMessageBox.confirm('AI将接续自然问答历史，按需查询ERP，可能多轮计费；历史超限会额外请求生成摘要。'+(selection.mode==='proposal'?'最终生成结构化计划，允许零改动；人工方案须再次明确确认才执行。':'本次只讨论，不要求提交方案，不修改Amazon。'),selection.mode==='proposal'?'发送并生成方案':'发送讨论问题',{confirmButtonText:'确认发送（可能计费）',cancelButtonText:'取消',type:'info',closeOnClickModal:false})}catch{return}
    if(!active || !panel.visible || source!==draftKey() || selection.model_id!==currentModel.value?.id || !canSend.value || selection.sessionId!==selectedId.value || selection.text!==draft.value || selection.mode!==chatMode.value ||
      selection.product_ids.join()!==selectedProducts.value.map(p=>p.id).join() ||
      selection.images.join()!==attachments.value.map(f=>f.id).join())return
    const token=crypto.randomUUID().replaceAll('-','');retryToken.value={token,...selection};persistDraft();await submitPending()
  }
  /** 使用原token核对超时发送，服务端同一原话只登记一次；不会自动重发收费任务。 */
  async function retrySend(){if(retryToken.value)await submitPending()}
  /** 登记任务后清草稿；HTTP超时保留原标识与原话，切会话的迟到响应不污染当前输入。 */
  async function submitPending(){
    const request=retryToken.value
    if(!request || sending.value)return
    sending.value=true;error.value=''
    const old=selectedId.value
    try{
      const {data:{data}}=await submit({model_id:request.model_id,session_id:request.sessionId || null,text:request.text,request_token:request.token,confirm_ai:true,mode:request.mode,
        product_ids:request.product_ids || [],images:request.images || []})
      if(!active || old!==selectedId.value)return
      finishDraft()
      query.value='';filterAsin.value='';panel.busy=true
      const created={id:data.conversation_id,title:request.text.slice(0,40) || '图片分析',state:'active',products:selectedProducts.value}
      if(!old){
        selectedId.value=data.conversation_id;session.value=created;storeLast(selectedId.value)
        temporary.value='draft:'+crypto.randomUUID();persistDraft()
      }
      await loadSessions()
      await poll()
      await scrollBottom()
    }catch(e){
      if(active && selectedId.value===old){
        error.value=failure(e)
        if([400,401,403,404,409,422].includes(e.response?.status) || e.response?.data?.message?.includes('后台未在线')){
          retryToken.value=null;persistDraft()
        }
      }else if(active)error.value='已登记，刷新可查看处理进度'
    }finally{sending.value=false}
  }
  return { send, retrySend, onKeydown, canSend }
}
