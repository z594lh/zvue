import { computed, ref, shallowReactive } from 'vue'

export function useChatDrafts({ viewerId, selectedId, capabilities, sending }) {
  const chatMode=ref('discussion'),draft=ref(''),retryToken=ref(null)
  const selectedProducts=ref([]),attachments=ref([])
  const selectedModel=ref('')
  const models=computed(()=>capabilities.value.models || [])
  const currentModel=computed(()=>models.value.find(row=>row.id===selectedModel.value) ||
    models.value.find(row=>chatMode.value==='proposal' ? row.proposal_default : row.default) || models.value.find(row=>row.default) || models.value[0])
  const modelLocked=computed(()=>sending.value || !!retryToken.value)
  // 未提交的会话只在当前用户的窗口内保留，独立于已保存的服务端编号。
  const drafts=shallowReactive(new Map())
  const temporary=ref('draft:'+crypto.randomUUID())
  const draftKey=()=>selectedId.value || temporary.value
  const otherDrafts=computed(()=>Array.from(drafts.entries()).filter(([id,d])=>
    id.startsWith('draft:') && id!==draftKey() && (d.text || d.products.length || d.images.length || d.retry)))
  const key=()=> 'assistant:'+viewerId.value+':active'
  function storeLast(id){try{sessionStorage.setItem(key(),id)}catch{/* 隐私模式 */}}
  function lastId(){try{return sessionStorage.getItem(key())}catch{return ''}}
  function persistDraft(){
    if(!viewerId.value)return
    const id=draftKey()
    drafts.set(id,{model:selectedModel.value,mode:chatMode.value,text:draft.value,images:attachments.value,products:selectedProducts.value,retry:retryToken.value})
    try{
      const pending=key()+':pending:'+id
      if(retryToken.value)sessionStorage.setItem(pending,JSON.stringify(retryToken.value))
      else sessionStorage.removeItem(pending)
    }catch{/* 禁用本地存储时只保留内存草稿 */}
  }
  // 新会话尚无服务端编号，待核对请求必须绑定原草稿，不能被下一份空草稿认领。
  function recoverPendingDrafts(){
    const prefix=key()+':pending:'
    try{
      for(const item of Object.keys(sessionStorage)){
        if(item!==prefix && !item.startsWith(prefix+'draft:'))continue
        const request=JSON.parse(sessionStorage.getItem(item))
        if(!request?.token || request.sessionId)continue
        const id=item.slice(prefix.length) || 'draft:'+request.token
        if(!drafts.has(id))drafts.set(id,{retry:request,text:request.text || '',products:[],
          images:(request.images || []).map(id=>({key:id,id})),mode:request.mode})
        if(item===prefix){
          sessionStorage.setItem(prefix+id,JSON.stringify(request))
          sessionStorage.removeItem(item)
        }
      }
    }catch{/* 浏览器存储不可用时保留内存中的待核对请求 */}
  }
  function restoreDraft(row){
    const saved=drafts.get(draftKey())
    let retry=saved?.retry
    try{retry=retry || JSON.parse(sessionStorage.getItem(key()+':pending:'+draftKey()) || 'null')}catch{/* 保留内存草稿 */}
    selectedModel.value=retry?.model_id || saved?.model || ''
    retryToken.value=retry
    draft.value=saved?.text || retry?.text || ''
    selectedProducts.value=saved?.products || row?.products || []
    attachments.value=saved?.images || (retry?.images || []).map(id=>({key:id,id}))
    chatMode.value=retry?.mode || saved?.mode || 'discussion'
  }
  function finishDraft(){
    retryToken.value=null
    draft.value=''
    attachments.value=[]
    persistDraft()
    drafts.delete(draftKey())
  }
  function changeModel(id){
    if(modelLocked.value || !models.value.some(m=>m.id===id))return
    selectedModel.value=id
    persistDraft()
  }
  return { chatMode, draft, retryToken, selectedProducts, attachments, models, currentModel, modelLocked, changeModel, temporary, drafts, otherDrafts, storeLast, lastId, persistDraft, recoverPendingDrafts, restoreDraft, finishDraft, draftKey }
}
