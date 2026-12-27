import {nextTick, onBeforeUnmount, ref, computed} from 'vue'
import {ElMessageBox} from 'element-plus'
import {getAiConversationMessages, getAiChatTask, cancelAiChatTask, updateSession} from '@/services/ai/assistant'
import {buildChatTimeline} from '@/utils/aiChatPresentation'
import {panel} from './assistant'
import {useChatScroll} from './useChatScroll'
import {useConversationCache} from './useConversationCache'
import {useChatStream} from './useChatStream'

export function useChatMessages({ viewerId, selectedId, session, loading, error, failure, directory, onRevoked }) {
  const items=ref([]), pendingTasks=ref([]), moreMessages=ref(false), messagesLoading=ref(false)
  const scroller=ref(null), newMessages=ref(false)
  const {unfiltered,loadSessions}=directory
  let active=true, messageRevision=0, timer, polling=false, lastCheck=0
  const timeline=computed(()=>buildChatTimeline(items.value))
  const {armed,away,onScroll,bottom,resetScroll,collapseDetails}=useChatScroll(scroller,()=>panel.visible,
    ()=>moreMessages.value && !messagesLoading.value && !loading.value,()=>loadMessages(true),()=>panel.mode)
  const cache=useConversationCache(viewerId)
  const {stopStream,follow,streamHealthy}=useChatStream({items,pendingTasks,terminal,poll,away,scrollBottom})
  function remember(){
    if(!messagesLoading.value && !error.value)cache.save(selectedId.value,items.value,moreMessages.value,away.value?scroller.value?.scrollTop:null)
  }
  function clearMessages(){
    messageRevision++
    stopStream()
    resetScroll()
    items.value=[]
    pendingTasks.value=[]
    moreMessages.value=false
    messagesLoading.value=false
    newMessages.value=false
  }
  async function scrollBottom(){
    const revision=messageRevision
    await nextTick()
    if(revision!==messageRevision)return
    newMessages.value=false
    bottom()
  }
  function markRead(){
    const last=items.value.at(-1)
    if(!last || !selectedId.value || !panel.visible || away.value)return
    if(session.value?.unread){session.value.unread=false;panel.unread=Math.max(0,panel.unread-1)}
    updateSession(selectedId.value,{read:last.id}).catch(()=>{})
  }
  /** 分页读取消息，并在向上加载时保留用户原来的阅读位置。 */
  async function loadMessages(older=false){
    if(!selectedId.value || (older && (messagesLoading.value || !moreMessages.value)))return
    armed.value=false
    const revision=++messageRevision;messagesLoading.value=true;error.value=''
    const saved=!older && !items.value.length && cache.take(selectedId.value)
    if(saved){
      items.value=saved.rows
      moreMessages.value=saved.more
      nextTick(()=>{
        if(revision!==messageRevision || !scroller.value)return
        if(saved.position!=null){scroller.value.scrollTop=saved.position;away.value=true}
        else bottom()
      })
    }
    const previous=scroller.value?.scrollHeight || 0,scrollTop=scroller.value?.scrollTop || 0
    try{
      const {data}=await getAiConversationMessages(selectedId.value,older?{before_id:items.value[0]?.id}:saved?{after_id:saved.rows.at(-1).id}:{})
      if(!active || revision!==messageRevision)return
      if(saved){
        items.value.push(...data.data.list)
        if(data.data.has_more)refreshRequested=true
        if(data.data.list.length && saved.position!=null)newMessages.value=true
      }else{
        items.value=older?[...data.data.list,...items.value]:data.data.list;moreMessages.value=data.data.has_more
      }
      pendingTasks.value=data.data.pending_tasks || []
      if(saved && items.value.some(r=>r.task && !terminal(r.task.status)))refreshRequested=true
      await nextTick()
      if(revision!==messageRevision || !active)return
      if(older && scroller.value)scroller.value.scrollTop=scrollTop+scroller.value.scrollHeight-previous
      else if(saved?.position==null)bottom()
      return true
    }catch(e){
      if(active && revision===messageRevision){
        if([401,403,404].includes(e.response?.status)){cache.clear();clearMessages();onRevoked()}
        error.value=failure(e)
      }
      return false
    }finally{
      if(active && revision===messageRevision){
        messagesLoading.value=false
        if(refreshRequested){refreshRequested=false;queueMicrotask(poll)}
      }
    }
  }
  async function poll(){
    if(polling){refreshRequested=true;return}
    if( loading.value || messagesLoading.value || !active)return
    polling=true
    const id=selectedId.value,revision=messageRevision
    const valid=()=>active && id===selectedId.value && revision===messageRevision
    try{
      if(id){
        const near=!away.value
        const {data:{data}}=await getAiConversationMessages(id,items.value.length?{after_id:items.value.at(-1).id}:{})
        if(!valid())return
        const existing=new Set(items.value.map(r=>r.id)),extra=data.list.filter(r=>!existing.has(r.id))
        if(!items.value.length)moreMessages.value=data.has_more
        if(items.value.length && data.has_more && extra.length)refreshRequested=true
        items.value.push(...extra)
        const pending=new Map(data.pending_tasks.map(t=>[t.id,t]))
        const tracked=new Set([...pendingTasks.value,...items.value.map(r=>r.task)].filter(t=>t && !terminal(t.status)).map(t=>t.id))
        let finished=false
        for(const tid of tracked){
          let task=pending.get(tid)
          if(!task){task=(await getAiChatTask(tid)).data.data;finished=true}
          if(!valid())return
          // 轮询开始后可能已收到更新的流式文字，旧快照不能覆盖它。
          const current=pendingTasks.value.find(t=>t.id===tid)
          if(current && !terminal(task.status) && current.stream_rev>task.stream_rev){
            task.stream_rev=current.stream_rev
            task.stream_text=current.stream_text
            task.phase=current.phase
          }
          for(const item of items.value)if(item.task_id===tid && (item.task?.stream_rev<=task.stream_rev || terminal(task.status)))item.task=task
        }
        pendingTasks.value=data.pending_tasks
        follow()
        if(extra.length || finished){
          if(near && !away.value && panel.visible){await scrollBottom();if(valid())markRead()}else newMessages.value=true
          lastCheck=0
        }
      }
      if(Date.now()-lastCheck>12000 && unfiltered()){
        lastCheck=Date.now();await loadSessions()
      }
    }catch(e){
      if(valid()){
        if([401,403,404].includes(e.response?.status)){cache.clear();clearMessages();onRevoked()}
        error.value=failure(e)
      }
    }finally{
      polling=false
      if(refreshRequested && active){refreshRequested=false;queueMicrotask(poll)}
    }
  }
  let refreshRequested=false
  /** 取消尚未开始的问题，或明确请求停止后续轮次；已发请求可能仍计费。 */
  async function cancelTask(task){try{await ElMessageBox.confirm(task.status==='queued'?'取消尚未开始的作业？已确认行动取消后也不会自动重发。':'只能停止后续步骤；正在进行的AI请求可能已计费，Amazon已提交修改不会撤回，是否继续？','停止AI作业',{confirmButtonText:'确认停止',cancelButtonText:'返回',type:'warning'})}catch{return}try{await cancelAiChatTask(task.id);await poll()}catch(e){error.value=failure(e)}}
  /** 用真实状态显示任务结果，不把AI建议标成已执行。 */
  function terminal(status){return ['completed','failed','unknown','cancelled'].includes(status)}
  /** 将技术阶段转成可阅读进度。 */
  function taskName(task){return {queued:'排队中',preparing:'准备资料',analyzing:'AI分析中',executing:'执行及回读中',supplementing:'补资料中',processing_reply:'校验回答',correcting:'纠错中',completed:'已完成',failed:'失败',unknown:'结果待核实',cancelled:'已停止'}[task.phase] || task.status}
  /** 错误和未知保持醒目，不用绿色掩盖不确定调用。 */
  function taskType(status){return status==='completed'?'success':['failed','unknown'].includes(status)?'danger':'info'}
  async function tick(){
    if(!active)return
    if(pendingTasks.value.length || panel.busy || (panel.visible && Date.now()-lastCheck>15000))await poll()
    if(active)timer=setTimeout(tick,pendingTasks.value.length?(streamHealthy()?6500:1800):4500)
  }
  onBeforeUnmount(()=>{active=false;messageRevision++;clearTimeout(timer)})
  return { remember, scroller, items, timeline, pendingTasks, moreMessages, messagesLoading, newMessages, armed, away, onScroll, scrollBottom, collapseDetails, clearMessages, loadMessages, cancelTask, taskName, taskType, terminal, follow, markRead, stopStream, poll, tick }
}
