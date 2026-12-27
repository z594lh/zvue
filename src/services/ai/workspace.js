/** 通用AI工作区接口；复用全站鉴权、错误与会话客户端。 */
import { api } from '@/services/api'
export const getAiProducts = params => api.get('/ai/products', {params,timeout:20000})
export const resolveAiProduct = params => api.get('/ai/products/resolve', {params,timeout:20000})
