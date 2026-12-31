// 模块标识沿用数据库原值，未登记的新模块仍能检索、授权和编辑。
const modules = {
  shop_finance: '店铺财务',
  ai: 'AI', 'Artificial Intelligence': 'AI 图片', amazon_inbound_plans: '入库计划',
  amazon_inventory: '亚马逊库存', amazon_invoice_export: '发票导出', amazon_listings: 'Listing 管理',
  amazon_orders: '亚马逊订单', amazon_shipments: '亚马逊仓库', daily_reports: '运营日报',
  expenses: '支出记账', fba_tools: 'FBA 工具', logistics_providers: '货代管理',
  logistics_waybills: '物流运单', performance: '人员绩效', pricing: '售价计算',
  products: '产品维护', products_categories: '产品类目', product_board: '备货看板',
  purchase_orders: '采购管理', reports: '数据报表', shops: '店铺管理',
  suppliers: '供应商管理', system: '系统管理', tasks: '计划任务', tools: '工具'
}
export const moduleName = name => Object.hasOwn(modules, name) ? modules[name] : name || '未分组'

export function filterPermission (row, keyword, module) {
  return (module === null || module === row.module) &&
    [row.name, row.code, row.description, row.module, moduleName(row.module)].some(
      value => value?.toLowerCase().includes(keyword.trim().toLowerCase()))
}

export function grouped (rows) {
  const groups = new Map()
  for (const row of rows) {
    if (!groups.has(row.module)) groups.set(row.module, [])
    groups.get(row.module).push(row)
  }
  return [...groups].map(([id, items]) => ({ id, label: moduleName(id), items }))
}

export function setItem (ids, id, enabled) {
  if (ids.includes(id) === enabled) return ids
  return enabled ? [...ids, id] : ids.filter(value => value !== id)
}

export function overrides (state, id, mode) {
  return { ...state,
    grant_ids: setItem(state.grant_ids, id, mode === 'allow'),
    deny_ids: setItem(state.deny_ids, id, mode === 'deny') }
}

export function describe (catalog, roles, state) {
  const inherited = new Map()
  for (const role of roles) {
    if (role.purpose !== 'function' || !role.status || !state.role_ids?.includes(role.id)) continue
    for (const id of role.permission_ids) {
      if (!inherited.has(id)) inherited.set(id, [])
      inherited.get(id).push(role.name)
    }
  }
  const allowed = new Set(state.grant_ids)
  const denied = new Set(state.deny_ids)
  return catalog.map(row => {
    const source = inherited.get(row.id) || []
    const mode = denied.has(row.id) ? 'deny' : allowed.has(row.id) ? 'allow' : 'inherit'
    return { ...row, source, mode, enabled: mode === 'allow' || (mode === 'inherit' && !!source.length) }
  })
}

export function changes (catalog, roles, original, draft, shops = []) {
  const list = []
  for (const shop of shops) {
    const mode = state => state.deny_shop_ids?.includes(shop.id) ? '拒绝' : state.shop_ids?.includes(shop.id) ? '允许' : state.role_ids ? '跟随店铺组' : '未授权'
    if (mode(original) !== mode(draft)) list.push({ label: shop.shop_name, text: mode(original) + ' → ' + mode(draft) })
  }
  if (draft.role_ids) {
    for (const role of roles) {
      const assigned = draft.role_ids.includes(role.id)
      if (assigned !== original.role_ids.includes(role.id)) {
        list.push({ label: role.name, text: (assigned ? '加入' : '移出') + roleLabel(role.purpose) })
      }
    }
  }
  for (const row of catalog) {
    const mode = state => state.deny_ids?.includes(row.id) ? '拒绝' : state.grant_ids.includes(row.id)
      ? '允许' : state.role_ids ? '跟随角色' : '未授予'
    const before = mode(original)
    const after = mode(draft)
    if (before !== after) list.push({ label: row.name, code: row.code, text: before + ' → ' + after })
  }
  return list
}

export const roleTypes = [
  { key: 'function', label: '系统角色', hint: '决定可用功能和管理等级' },
  { key: 'shop', label: '店铺组', hint: '决定可访问的店铺范围' }
]
export const roleLabel = purpose => roleTypes.find(t => t.key === purpose)?.label || '角色'
export const roleInfo = role => role.purpose === 'shop' ? role.shop_ids.length + ' 家店铺' : role.authority_level + ' 级'
export const matchesRole = (role, query) => (role.name + ' ' + role.code).toLowerCase().includes(query.trim().toLowerCase())

// 授权预览和撤权交接使用同一份店铺判定，停用组不参与继承。
export function describeShops (shops, roles, state) {
  const active = roles.filter(r => r.status && state.role_ids?.includes(r.id))
  const admin = active.some(r => r.purpose === 'function' && r.code === 'admin')
  const groups = active.filter(r => r.purpose === 'shop')
  return shops.map(shop => {
    const source = groups.filter(r => r.shop_ids.includes(shop.id)).map(r => r.name).join('、')
    const mode = state.deny_shop_ids?.includes(shop.id) ? 'no' : state.shop_ids.includes(shop.id) ? 'yes' : 'inherit'
    return { ...shop, source: admin ? '管理员' : source, mode, enabled: admin || mode === 'yes' || (mode === 'inherit' && !!source) }
  })
}
