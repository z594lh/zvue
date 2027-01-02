export function displayTime(value) { return value ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '—' }
export const operationNames = { price: '修改价格', text: '修改文字', images: '修改图片', variants: '同步到变体', create: '创建Listing', update: '其他修改', delete: '删除Listing' }
export const writeNames = { accepted: '已接受提交', rejected: '明确拒绝', unknown: '结果待核实', submitting: '等待回执' }
export const writeTips = { accepted: 'Amazon接受了请求，不代表商城展示已生效', rejected: 'Amazon明确拒绝了本次提交，不是后台同步失败', unknown: '没有可靠回执，不等于操作失败，请勿直接重发', submitting: '操作意图已保存，尚无完整回执；长时间未更新请人工核实，勿重复提交' }
export const verificationNames = { unverified: '尚未核对', pending: '等待平台回读', attributes_confirmed: '属性已回读确认', effective_confirmed: '实际报价已确认', image_matched: '候选图片相似匹配', issues: '平台处理有问题', conflict: '检测到其他变化' }
export const origins = { human: '人工操作', daily: 'AI 自动托管', approved: 'AI 审批执行', platform: '平台记录' }
