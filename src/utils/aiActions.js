const labels={state:'状态',match:'匹配方式',bid:'竞价 (USD)',budget:'每日预算 (USD)',target:'投放对象',keyword:'关键词',asin:'ASIN',sku:'SKU',group:'广告组',campaign:'广告活动',mode:'投放方式',strategy:'竞价策略'}
const values={ENABLED:'启用',PAUSED:'暂停',AUTO:'自动投放',KEYWORDS:'关键词',PRODUCTS:'商品',EXACT:'精准',PHRASE:'词组',BROAD:'广泛',LEGACY_FOR_SALES:'只降低',AUTO_FOR_SALES:'提高和降低',MANUAL:'固定竞价'}
export function actionScope(action){
  const s=action.subject || {}
  return [action.risk && action.risk+'风险',s.campaign_id && '活动 '+s.campaign_id,s.ad_group_id && '组 '+s.ad_group_id,s.entity_id && '对象 '+s.entity_id,
    s.sku,s.affected_skus?.length && '涉及 '+s.affected_skus.join('、')].filter(Boolean).join(' · ')
}
export function actionParameters(action){
  const describe=(key,v)=>['state','strategy','match','mode'].includes(key)?values[v]||v:v
  return (action.parameters || []).map((key,i)=>{
    const value=action.params[key]
    if(!value)return ''
    const from=action.before?.[i]
    return labels[key]+' '+(from?describe(key,from)+' → ':'')+describe(key,value)
  }).filter(Boolean).join(' · ')
}
