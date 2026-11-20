/** 月份、SKU、仓库及预测共用的仓储费查询入口。 */
import { api } from '@/services/api'
export const readStorageFees = (view, params) => api.get(`/reports/fba-storage-fees/workspace/${view}`, { params, timeout: 30000 })
