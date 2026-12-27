import { onBeforeUnmount } from 'vue'
import { receive } from '@/services/ai/assistant'
import { panel } from './assistant'

export function useChatStream({ items, pendingTasks, terminal, poll, away, scrollBottom }) {
  let stream=null,streamId='',lastEvent=0,retryAt=0,failures=0
  function streamHealthy(){return !!stream && Date.now()-lastEvent<14000}
  function stopStream(){stream?.abort();stream=null;streamId='';lastEvent=0;retryAt=0;failures=0}
  function follow(){
    const task=pendingTasks.value.find(t=>t.task_type==='chat' && t.status==='running')
    if(!task || !panel.visible){stopStream();return}
    if(streamId!==task.id)stopStream()
    if(Date.now()<retryAt || (stream && streamHealthy()))return
    stream?.abort()
    lastEvent=Date.now()
    stream=new AbortController();streamId=task.id
    const {signal}=stream
    receive(task.id,signal,event=>{
      if(signal.aborted)return
      lastEvent=Date.now()
      failures=0
      if(terminal(event.status)){poll();return}
      const scroll=!away.value
      for(const item of [...items.value.map(m=>m.task),...pendingTasks.value]){
        if(item?.id!==task.id)continue
        if(event.stream_rev >= (item.stream_rev || 0) && event.stream_text!=null){
          item.stream_text=event.stream_text;item.stream_rev=event.stream_rev
        }
        item.phase=event.phase
      }
      if(scroll)scrollBottom()
    },task.stream_rev ?? -1).catch(()=>{
      if(signal.aborted)return
      stream=null
      retryAt=Date.now()+Math.min(30000,1500*2**Math.min(failures++,5))
      poll()
    })
  }
  onBeforeUnmount(stopStream)
  return { stopStream, follow, streamHealthy }
}
