import { api } from '@/services/api'

export const getModels = () => api.get('/ai/models')
export const publishModels = data => api.put('/ai/models', data)
const usage='/ai/usage'
export const getUsage = params => api.get(usage+'/report', {params,timeout:30000})
export const getRequests = params => api.get(usage+'/requests',{params,timeout:30000})
export const estimateUsage = body => api.post(usage+'/estimates',body,{timeout:30000})
export const exportUsage = params => api.get(usage+'/export',{params,responseType:'blob',timeout:60000})
export const getTasks = (status,page) => api.get('/ai/tasks', { params:{status,page} })
