<template>
  <div class="assignments">
    <div v-for="type in roleTypes" :key="type.key" :class="['assignment', type.key]">
      <strong :title="type.hint"><el-icon><Shop v-if="type.key === 'shop'" /><UserFilled v-else /></el-icon>{{ type.label }}</strong>
      <span v-for="role in items(type.key).filter(r => ids.includes(r.id))" :key="role.id" class="chip" :title="hint(role) || role.code">
        {{ role.name }} · {{ roleInfo(role) }}{{ role.status ? '' : ' · 已停用' }}
        <button v-if="!hint(role)" :disabled="disabled" type="button" :aria-label="'移出' + role.name" @click="$emit('toggle', role)">
          <el-icon><Close /></el-icon>
        </button>
      </span>
      <small v-if="!items(type.key).some(r => ids.includes(r.id))">未分配</small>
      <el-popover v-if="!readonly && items(type.key).length" trigger="click" placement="bottom-start" :width="310"
                  :disabled="disabled" @show="keyword = ''">
        <template #reference>
          <button class="assign" type="button" :disabled="disabled" :aria-label="'分配' + type.label"><el-icon><Plus /></el-icon>分配</button>
        </template>
        <el-input v-model="keyword" :prefix-icon="Search" clearable :placeholder="'搜索' + type.label + '或标识'" />
        <div class="options">
          <button v-for="role in items(type.key).filter(r => matchesRole(r, keyword))" :key="role.id"
                  type="button" :disabled="disabled || !!hint(role)" :aria-pressed="ids.includes(role.id)" @click="$emit('toggle', role)">
            <span>{{ role.name }} · {{ roleInfo(role) }}<small v-if="hint(role)">{{ hint(role) }}</small></span>
            <el-icon v-if="ids.includes(role.id)"><Check /></el-icon>
          </button>
          <p v-if="!items(type.key).some(r => matchesRole(r, keyword))">没有匹配结果</p>
        </div>
      </el-popover>
      <small v-if="admin && type.key === 'shop'">管理员可访问全部店铺</small>
    </div>
  </div>
</template>
<script setup>
import { ref } from 'vue'
import { Shop, UserFilled, Close, Plus, Check, Search } from '@element-plus/icons-vue'
import { roleTypes, roleInfo, matchesRole } from './policy'
const props = defineProps({ roles: Array, ids: Array, disabled: Boolean, readonly: Boolean, admin: Boolean, hint: Function })
defineEmits(['toggle'])
const keyword = ref('')
const items = type => props.roles.filter(r => r.purpose === type)
</script>
<style scoped>
.assignments{margin:0 22px 12px;max-height:144px;overflow:auto;flex:none}
.assignment,.chip,button,strong{display:flex;align-items:center;gap:6px;font-size:13px}
.assignment{--ink:#3056bb;--bg:#eef3ff;flex-wrap:wrap;padding:3px 0}
.shop{--ink:#067265;--bg:#e6f8f4}
strong{width:85px;color:#4c5e78;font-weight:500}
strong .el-icon{color:var(--ink);font-size:16px}
button{border:0;background:none;color:inherit;cursor:pointer;padding:2px}
.assign,.chip{color:var(--ink);border-radius:7px;padding:5px 9px;line-height:18px}
.chip{background:var(--bg);overflow-wrap:anywhere}
.assign{border:1px dashed #c4cede;padding-block:4px}
.assign:hover,.chip button:hover{background:var(--bg);color:#102452}
.options{max-height:min(38vh,300px);overflow:auto;margin-top:8px}
.options button{justify-content:space-between;text-align:left;width:100%;padding:9px;border-radius:6px;overflow-wrap:anywhere}
.options button[aria-pressed=true],.options button:enabled:hover{background:#edf3ff;color:#2952c4}
.options button:disabled{cursor:not-allowed;color:#748199}
small,.options p{display:block;color:#7988a0;font-size:12px}
</style>
