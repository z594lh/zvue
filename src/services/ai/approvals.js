import {ref, onMounted, onUnmounted, watch} from 'vue'
import {api, getUserPermissions} from '@/services/api'

const base='/ai/approvals'
const unwrap=res=>res.data.data
export const listApprovals=params=>api.get(base,{params,timeout:20000}).then(unwrap)
export const approvalDetail=(id,source)=>api.get(base+'/'+id,{params:{source},timeout:20000}).then(unwrap)
export const approvalBatch=(body,preview)=>api.post(base+(preview?'/preview':'/batch'),body,{timeout:90000}).then(unwrap)
export const recheckPlan=(id,body)=>api.post(base+'/'+id+'/recheck',body,{timeout:30000}).then(unwrap)
export const notifyApproval=()=>window.dispatchEvent(new Event('ai-approval-change'))
export const token=()=>crypto.randomUUID().replaceAll('-','')
export const failure=e=>e.response?.data?.message || '暂时无法核对结果，请刷新后查看记录'
export const refusalReasons=['预算限制','库存或补货安排','已有其他运营计划','数据不足','建议与实际情况不符']

// 角标不读取对话正文。离开浏览器暂停，切换账号废弃旧请求。
export function useApprovalCount(groups){
  const count=ref(0)
  const hasApproval=group=>group.children.some(item=>item.path===base)
  let timer,version=0,active=false
  async function refresh(clear=false){
    clearTimeout(timer)
    const serial=++version
    if(clear)count.value=0
    if(!active || !groups.value.some(hasApproval) || !getUserPermissions().includes('ai_approvals:approve')){
      count.value=0
      return
    }
    if(document.hidden)return
    try{
      const data=await api.get(base+'/count',{timeout:10000}).then(unwrap)
      if(serial===version)count.value=data.pending
    }catch{if(serial===version)count.value=0}
    finally{if(active && version===serial)timer=setTimeout(refresh,20000)}
  }
  const reset=()=>refresh(true)
  const update=()=>refresh()
  watch(groups,reset)
  onMounted(()=>{
    active=true
    window.addEventListener('erp-auth-change',reset)
    window.addEventListener('ai-approval-change',update)
    document.addEventListener('visibilitychange',update)
    reset()
  })
  onUnmounted(()=>{
    active=false
    version++
    clearTimeout(timer)
    window.removeEventListener('erp-auth-change',reset)
    window.removeEventListener('ai-approval-change',update)
    document.removeEventListener('visibilitychange',update)
  })
  return {count,hasApproval}
}
