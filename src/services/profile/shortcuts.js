import { computed } from 'vue'
import { pageOptions, permissions, preferences, status } from './preferences'

const actions = [
  {id:'assistant', label:'打开或收起 AI 助手'},
  {id:'orders', label:'订单列表', path:'/amazon-orders'},
  {id:'reports', label:'店铺报表', path:'/reports'},
  {id:'sku', label:'SKU 销售报表', path:'/reports/sku-sales'},
  {id:'profile', label:'个人中心', path:'/profile'}
]
export const availableActions = computed(() => actions.filter(action => {
  if (action.id === 'assistant') return permissions.value.includes('ai_chat:use')
  return action.id === 'profile' || pageOptions.value.some(m => m.path === action.path)
}))
export const keyLabel = key => key?.split('+').join(' + ') || '未设置'
export function combination(event) {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
      event.getModifierState?.('AltGraph') || !/^Key[A-Z]$/.test(event.code)) return ''
  const value = (event.shiftKey ? 'Alt+Shift+' : 'Alt+') + event.code.slice(3)
  return ['Alt+D','Alt+E','Alt+F'].includes(value) ? '' : value
}
export function matchedAction(e) {
  if (e.repeat || e.defaultPrevented || status.value !== 'ready' ||
      e.target?.isContentEditable || e.target?.closest?.('input,textarea,select,[role="textbox"],[role="dialog"]')) return
  const key = combination(e)
  if (!key || [...document.querySelectorAll('[aria-modal="true"],.el-overlay')].some(el=>el.getClientRects().length)) return
  return availableActions.value.find(action => preferences.value.shortcuts[action.id] === key)
}
