import { api } from '@/services/api'

const confirmationPath = (id,daily) => (daily?'/ai/daily-plans/':'/ai-chat/plans/')+id+'/confirmation'
export const getAiPlanConfirmation = (id,daily) => api.get(confirmationPath(id,daily), { timeout: 15000 });
export const decideAiPlanActions = (id,data,daily) => api.post(confirmationPath(id,daily), data, { timeout: 20000 });
export const getAiConfirmedExecutions = (id,daily) => api.get(confirmationPath(id,daily)+'/executions', { timeout: 15000 });
export async function getAiConversationMessages(id, params) {
  const response=await api.get(`/ai-chat/sessions/${encodeURIComponent(id)}/messages`, {
    params:{...params,compact:1},timeout:20000
  })
  const page=response.data.data
  if(page.tasks){
    for(const row of page.list)if(row.task_id && page.tasks[row.task_id])row.task=page.tasks[row.task_id]
  }
  return response
}
export const getAiConversationOriginal = (id, message) => api.get(`/ai-chat/sessions/${encodeURIComponent(id)}/messages/${encodeURIComponent(message)}`, { timeout: 20000 });
export const getAiToolRounds = (sessionId,messageId) => api.get(`/ai-chat/sessions/${sessionId}/messages/${messageId}/rounds`, {timeout:30000});
export const getAiConversationMemory = id => api.get(`/ai-chat/sessions/${encodeURIComponent(id)}/memory`, {timeout:20000});
export const getAiChatTask = (id) => api.get(`/ai-chat/tasks/${encodeURIComponent(id)}`, {timeout:20000});
export const cancelAiChatTask = (id) => api.post(`/ai-chat/tasks/${encodeURIComponent(id)}/cancel`, {}, {timeout:20000});

export const directory = params => api.get('/ai-chat/sessions', { params, timeout: 15000 })
export const updateSession = (id, change) => api.patch('/ai-chat/sessions/' + id, change, { timeout: 15000 })
export const retryMemory = (id, summaryId) => api.post('/ai-chat/sessions/' + id + '/summary-retry', {
  confirm_ai: true, summary_id: summaryId
}, { timeout: 15000 })
export const submit = body => api.post('/ai-chat/messages', body, { timeout: 20000 })
export const imageBlob = (id, preview) => api.get('/ai-chat/images/' + id, {
  params: {preview:preview?1:0}, responseType:'blob', timeout:20000
})

export async function uploadImage(file) {
  if (!file.type.startsWith('image/') || file.size > 8388608) throw Error('请选择 8 MB 以内的图片')
  const response=await api.post('/ai-chat/images/complete',await file.arrayBuffer(),{
    timeout:90000,headers:{'Content-Type':'application/octet-stream'}
  })
  return response.data.data.id
}

// 使用与普通请求相同的登录凭据。中断时由消息游标补齐，不会重新提交问题。
export async function receive(id, signal, onEvent, rev=-1) {
  while (!signal.aborted) {
    const response=await fetch('/api/ai-chat/tasks/'+id+'/events?rev='+rev,{
      headers:{Authorization:api.defaults.headers.common.Authorization},signal,cache:'no-store'
    })
    if (!response.ok || !response.body) throw Error('实时连接不可用')
    const reader=response.body.getReader(), decoder=new TextDecoder()
    let buffer='',received=false
    try {
      while (!signal.aborted) {
        const {done,value}=await reader.read()
        if (done) break
        buffer+=decoder.decode(value,{stream:true})
        const lines=buffer.split('\n')
        buffer=lines.pop()
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const event=JSON.parse(line.slice(6))
          received=true
          rev=event.stream_rev
          onEvent(event)
          if (!['running','queued'].includes(event.status)) return
        }
      }
    } finally { await reader.cancel().catch(()=>{}) }
    if(!received && !signal.aborted)throw Error('实时连接中断')
    await new Promise(resolve=>setTimeout(resolve,500))
  }
}
