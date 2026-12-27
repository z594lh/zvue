import { ref, onBeforeUnmount } from 'vue'
import { ElMessageBox } from 'element-plus'
import { directory, updateSession } from '@/services/ai/assistant'
import { panel, reset } from './assistant'

export function useChatDirectory({ viewerId, selectedId, session, worker, capabilities, recoverPendingDrafts, error, historyOpen, onDeleted, failure }) {
  let active=true,page=1,searchTimer,directoryVersion=0
  const query=ref(''),filterAsin=ref(''),sessions=ref([]),moreSessions=ref(false)
  const unfiltered=()=>page===1 && !query.value && !filterAsin.value
  async function loadSessions(older=false){
    const version=++directoryVersion
    const next=older?page+1:1
    const {data:{data}}=await directory({q:query.value,asin:filterAsin.value,page:next})
    if(!active || version!==directoryVersion)return
    if(viewerId.value && viewerId.value!==data.viewer_id){reset();return}
    const firstLoad=!viewerId.value
    viewerId.value=data.viewer_id
    if(firstLoad)recoverPendingDrafts()
    worker.value=data.worker;capabilities.value=data.capabilities
    page=next;moreSessions.value=data.has_more
    sessions.value=older?[...sessions.value,...data.list]:data.list
    const current=sessions.value.find(r=>r.id===selectedId.value)
    if(current)session.value=current
    if(!query.value && !filterAsin.value){
      panel.unread=sessions.value.filter(r=>r.unread).length
      panel.busy=sessions.value.some(r=>['running','queued'].includes(r.status))
      panel.failed=sessions.value.some(r=>r.unread && ['unknown','failed'].includes(r.status))
    }
  }
  function search(){
    directoryVersion++
    clearTimeout(searchTimer)
    searchTimer=setTimeout(()=>loadSessions().catch(e=>{error.value=failure(e)}),260)
  }
  function filterProduct(p){filterAsin.value=p.asin;historyOpen.value=true;search()}
  async function manage(row,cmd){
    let change
    try{
      if(cmd==='rename'){
        const {value}=await ElMessageBox.prompt('输入新标题','重命名',{inputValue:row.title,inputValidator:s=>!!s?.trim() && s.length<=120 || '请输入 1 至 120 个字符'})
        change={title:value.trim()}
      }else if(cmd==='pin')change={pinned:!row.pinned}
      else if(cmd==='archive')change={state:row.state==='active'?'archived':'active'}
      else{
        await ElMessageBox.confirm('从个人历史中删除此会话？已执行的业务记录和必要审计仍会保留。','删除会话',{type:'warning'})
        change={state:'deleted'}
      }
      await updateSession(row.id,change)
      if(change.state==='deleted')await onDeleted(row.id)
      if(selectedId.value===row.id)Object.assign(session.value,change)
      await loadSessions()
    }catch(e){if(e?.response)error.value=failure(e)}
  }
  onBeforeUnmount(()=>{
    active=false
    directoryVersion++
    clearTimeout(searchTimer)
  })
  return { sessions, query, filterAsin, moreSessions, loadSessions, search, manage, filterProduct, unfiltered }
}
