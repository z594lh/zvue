<template>
  <el-dialog :model-value="true" append-to-body :title="(row ? '编辑' : '新增') + names[kind]" width="min(460px,94vw)"
             :show-close="!busy" :close-on-click-modal="false" :close-on-press-escape="!busy" @close="cancel">
    <el-form label-position="top" :disabled="busy" @submit.prevent="submit">
      <template v-if="kind === 'users'">
        <el-form-item v-if="!hasAi" label="账号类型">
          <el-radio-group v-model="form.account_type">
            <el-radio-button value="human">普通人员</el-radio-button>
            <el-radio-button value="ai">AI 运营</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <template v-if="form.account_type === 'human'">
          <el-form-item label="用户名" required><el-input v-model.trim="form.username" maxlength="50" placeholder="3–50 位字母、数字、点、短横线或下划线" /></el-form-item>
          <el-form-item label="昵称"><el-input v-model.trim="form.nickname" maxlength="50" /></el-form-item>
          <el-form-item label="初始密码" required><el-input v-model="form.password" type="password" show-password autocomplete="new-password" placeholder="8–128 位" maxlength="128" /></el-form-item>
          <p>创建后请为新成员分配角色。</p>
        </template>
        <p v-else>创建不可登录的 AI 运营账号，仅用于托管执行和操作留痕。</p>
      </template>
      <template v-else-if="kind === 'menus'">
        <el-form-item label="菜单名称" required><el-input v-model.trim="form.label" maxlength="50" /></el-form-item>
        <el-form-item label="上级菜单">
          <el-select v-model="form.parent_id" :disabled="hasChildren">
            <el-option label="顶级菜单" :value="0" />
            <el-option v-for="r in roots" :key="r.id" :label="r.label" :value="r.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="路径"><el-input v-model.trim="form.path" maxlength="100" placeholder="/system/permissions" /></el-form-item>
        <el-form-item label="图标"><el-input v-model.trim="form.icon" maxlength="50" /></el-form-item>
        <el-form-item v-if="canBind" label="访问权限">
          <el-select v-model="form.permission_id" clearable filterable placeholder="未绑定权限">
            <el-option v-for="p in catalog" :key="p.id" :label="p.name + ' · ' + p.code" :value="p.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="排序"><el-input-number v-model="form.sort_order" :precision="0" /></el-form-item>
      </template>
      <template v-else>
        <el-form-item label="名称" required><el-input v-model.trim="form.name" :maxlength="role ? 50 : 100" /></el-form-item>
        <el-form-item :label="role ? '角色标识' : '权限码'" required>
          <el-input v-model.trim="form.code" :disabled="role && !!row" :maxlength="role ? 50 : 100" />
        </el-form-item>
        <el-form-item v-if="role" label="角色类型">
          <el-radio-group v-model="form.purpose" :disabled="!!row">
            <el-radio-button value="function">功能角色</el-radio-button><el-radio-button value="shop">店铺角色</el-radio-button>
          </el-radio-group>
          <p>功能角色决定能做什么，店铺角色决定在哪些店铺生效。保存后不能换类型。</p>
        </el-form-item>
        <el-form-item v-if="role && form.purpose !== 'shop'" label="管理等级" required>
          <el-input-number v-model="form.authority_level" :disabled="admin" :min="admin ? 1 : 2" :max="99" :precision="0" />
          <p>数字越小，级别越高。1 级仅限管理员。改级会影响全部关联成员的管理范围。</p>
        </el-form-item>
        <template v-else-if="!role">
          <el-alert v-if="row && row.code !== form.code" title="修改权限码可能导致原有功能无法访问。" type="warning" :closable="false" />
          <el-form-item label="模块">
            <el-select v-model="form.module" filterable allow-create default-first-option clearable placeholder="选择或输入模块标识">
              <el-option v-for="r in modules" :key="r.id" :label="r.label + ' · ' + r.id" :value="r.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="类型"><el-radio-group v-model="form.type"><el-radio value="page">页面</el-radio><el-radio value="action">操作</el-radio></el-radio-group></el-form-item>
        </template>
        <el-form-item label="说明"><el-input v-model.trim="form.description" type="textarea" maxlength="255" /></el-form-item>
      </template>
      <el-form-item v-if="role || kind === 'menus'" label="启用">
        <el-switch v-model="form.status" :disabled="admin" :active-value="1" :inactive-value="0" />
      </el-form-item>
      <el-alert v-if="error" :title="error" type="error" :closable="false" />
    </el-form>
    <template #footer>
      <el-button :disabled="busy" @click="cancel">取消</el-button>
      <el-button type="primary" :loading="busy" @click="submit">{{ row ? '保存' : '创建' }}</el-button>
    </template>
  </el-dialog>
</template>
<script setup>
import { reactive, ref } from 'vue'
import { access, errorText } from '@/services/system/access'
import { grouped } from './policy'
const props = defineProps({ editor: Object, menus: Array, catalog: Array, hasAi: Boolean, canBind: Boolean })
const emit = defineEmits(['cancel', 'saved'])
// 每次打开重新挂载，对当前记录生成独立表单快照。
const { kind, row } = { ...props.editor }
const role = kind === 'roles'
const admin = role && row?.code === 'admin'
const names = { users: '人员', roles: '角色', menus: '菜单', permissions: '权限' }
const defaults = {
  users: { account_type: 'human', username: '', nickname: '', password: '' },
  roles: { purpose: 'function', name: '', code: '', description: '', authority_level: 3, status: 1 },
  menus: { label: '', path: '', icon: '', sort_order: 0, status: 1, parent_id: 0, permission_id: null },
  permissions: { name: '', code: '', description: '', module: '', type: 'action' }
}
const form = reactive(Object.fromEntries(Object.entries(defaults[kind]).map(([k,v]) => [k,row?.[k] ?? v])))
const roots = props.menus.filter(r => !r.parent_id && r.id !== row?.id)
const hasChildren = !!row && props.menus.some(r => r.parent_id === row.id)
const modules = grouped(props.catalog).filter(r => r.id)
const busy = ref(false)
const error = ref('')
function cancel () { if (!busy.value) emit('cancel') }
async function submit () {
  if (busy.value) return
  const values = form.account_type === 'ai' ? { account_type: 'ai', username: 'ai_operator', nickname: 'AI 运营' } : { ...form }
  if (kind === 'menus') {
    if (!values.label) { error.value = '请填写菜单名称'; return }
    values.permission_id ||= null
    values.sort_order ??= 0
  } else if (kind !== 'users' && (!values.name || !values.code)) {
    error.value = '请填写名称和标识'
    return
  }
  if (kind === 'permissions') values.module ||= ''
  busy.value = true
  try { emit('saved', await access.edit(kind, row?.id, values)) }
  catch (e) { error.value = errorText(e) }
  finally { busy.value = false }
}
</script>
<style scoped>
p{font-size:13px;color:#697992;line-height:1.65;margin:6px 0}
</style>
