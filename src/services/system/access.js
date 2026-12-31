import {
  api, getAdminUsers, getPermissionsTree, getAdminMenus,
  assignRolePermissions, createAdminUser, updateUserStatus,
  createRole, updateRole, deleteRole, createPermission, updatePermission, deletePermission,
  createMenu, updateMenu, deleteMenu
} from '@/services/api'

async function read (request) {
  const { data } = await request
  if (data?.status !== 'success') throw new Error(data?.message || '请求未完成')
  return data.data
}

export const access = {
  workspace: () => read(api.get('/permissions/workspace')),
  members: (id, params, signal) => read(api.get(`/roles/${id}/members`, { params, signal })),
  people: params => read(getAdminUsers(params)),
  menus: () => read(getAdminMenus()),
  catalog: async () => Object.entries(await read(getPermissionsTree()))
    .flatMap(([module, rows]) => rows.map(row => ({ ...row, module }))),
  user: id => read(api.get(`/users/${id}/access`)),
  saveUser (id, expected, changes, roles) {
    const ids = new Set(expected.role_ids.concat(changes.role_ids || []))
    const snapshot = roles.filter(r => ids.has(r.id)).map(({ id, authority_level, status, shop_ids, permission_ids }) =>
      ({ id, authority_level, status, shop_ids, permission_ids }))
    return read(api.put(`/users/${id}/access`, { expected, changes, role_snapshot: snapshot }))
  },
  saveShops: (id, expected, ids) => read(assignRolePermissions(id, { expected, shop_ids: ids })),
  saveRole: (id, expected, ids) => read(assignRolePermissions(id, { expected, permission_ids: ids })),
  status: row => read(updateUserStatus(row.id, { status: row.status ? 0 : 1 })),
  remove: (kind, id) => read(({ roles: deleteRole, permissions: deletePermission, menus: deleteMenu })[kind](id)),
  edit (kind, id, values) {
    const methods = {
      users: [createAdminUser], roles: [createRole, updateRole],
      permissions: [createPermission, updatePermission], menus: [createMenu, updateMenu]
    }[kind]
    return read(id ? methods[1](id, values) : methods[0](values))
  }
}

export const errorText = error => error.response?.data?.message || error.message || '请求未完成，请重试'
