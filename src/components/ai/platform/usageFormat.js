export const num=n=>n==null?'—':Number(n).toLocaleString('zh-CN')
export const pct=n=>n==null?'—':Number(n).toFixed(2)+'%'
export const money=obj=>Object.entries(obj||{}).map(([c,v])=>Number(v).toLocaleString('zh-CN',{
  minimumFractionDigits:2,maximumFractionDigits:12
})+' '+c).join(' / ')||'—'
export const priceLabels={cached:'缓存命中',input:'普通输入',output:'输出',write_5m:'写入 5 分钟',write_1h:'写入 1 小时',write_30m:'写入 30 分钟',write_12h:'写入 12 小时'}
export const states={completed:'完成',success:'完成',failed:'异常',unknown:'回执未知',pending:'已登记',registered:'已登记'}
export function today(){
  return new Date(Date.now()+28800000).toISOString().slice(0,10)
}
export function range(key){
  const end=today()
  const shift=n=>new Date(Date.parse(end)-n*86400000).toISOString().slice(0,10)
  if(key==='yesterday')return [shift(1),shift(1)]
  return [key==='month'?end.slice(0,7)+'01':shift(Number(key)-1),end]
}
