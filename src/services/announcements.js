import { api } from '@/services/api'

const base = '/announcements'
const get = (path, params) => api.get(base + path, { params, timeout: 8000 }).then(unwrap)
const unwrap = res => res.data.data
const send = (method, path, data) => api({ method, url: base + path, data, timeout: 12000 }).then(unwrap)
export const latest = () => get('/latest')
export const historyPage = page => get('', { page })
export const detail = id => get('/' + id)
export const receipt = (item, action) => send('post', '/' + item.id + '/receipt', { revision: item.revision, action })
export const adminPage = page => get('/admin', { page })
export const adminDetail = id => get('/admin/' + id)
export const readers = (id, page, mode) => get('/admin/' + id + '/readers', { page, mode })
export const save = row => send(row.id ? 'put' : 'post', row.id ? '/admin/' + row.id : '/admin', row)
export const transition = (row, action) => send('post', '/admin/' + row.id + '/' + action, { revision: row.revision })
export const failure = e => e.response?.data?.message || '公告服务暂不可用，请稍后重试'
const beijing = new Intl.DateTimeFormat('sv-SE', { timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' })
export const stamp = date => date ? beijing.format(new Date(date)) : '—'
