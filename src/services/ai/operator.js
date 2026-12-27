import { api } from '@/services/api'

const operatorPath=id=>'/ai-operations/managed/'+encodeURIComponent(id)+'/operator-chat'
export const getOperatorChat=(id,before)=>api.get(operatorPath(id),{params:{before_id:before},timeout:20000})
export const sendOperatorMessage=(id,body)=>api.post(operatorPath(id),body,{timeout:20000})

