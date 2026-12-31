<template>
  <section class="shop-grants">
    <header><strong>已授权店铺 · {{ shops.filter(r => r.enabled).length }} / {{ shops.length }}</strong>
      <el-input v-model="query" clearable placeholder="查找店铺或站点" /></header>
    <p>{{ admin ? '管理员可访问全部店铺，包括以后新增的店铺。' : personal ? '功能权限只在获准店铺内生效。个人拒绝优先于所有店铺组。' : '店铺组只分配数据范围，不改变成员的功能权限和管理等级。' }}</p>
    <article v-for="r in visible" :key="r.id">
      <div><strong>{{ r.shop_name }}</strong> <el-tag size="small" type="info">{{ marketName(r.marketplace_id) }}</el-tag>
        <small>{{ r.source || (personal ? '未加入相关店铺组' : '店铺编号 ' + r.id) }}{{ r.status ? '' : ' · 已停用' }}</small></div>
      <span :class="{ok: r.enabled}">{{ r.enabled ? '已授权' : '未授权' }}</span>
      <el-radio-group v-if="personal" size="small" :model-value="r.mode" :disabled="admin || disabled" @change="v => update(r.id, v)">
        <el-radio-button value="inherit">跟随店铺组</el-radio-button><el-radio-button value="yes">允许</el-radio-button><el-radio-button value="no">拒绝</el-radio-button>
      </el-radio-group>
      <el-switch v-else :model-value="r.enabled" :disabled="disabled" @change="v => update(r.id, v ? 'yes' : 'inherit')" />
    </article>
    <el-empty v-if="!visible.length" description="没有可分配的店铺" />
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import { marketName } from '@/components/shops/access'
import { setItem } from './policy'
const props = defineProps({ modelValue: Object, shops: Array, admin: Boolean, disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
const query = ref('')
const personal = computed(() => !!props.modelValue.role_ids)
const visible = computed(() => props.shops.filter(s => (s.shop_name + marketName(s.marketplace_id)).includes(query.value.trim())))
function update (id, mode) {
  const v = props.modelValue
  const next = { ...v, shop_ids: setItem(v.shop_ids, id, mode === 'yes') }
  if (personal.value) next.deny_shop_ids = setItem(v.deny_shop_ids, id, mode === 'no')
  emit('update:modelValue', next)
}
</script>
<style scoped>
.shop-grants{flex:1;min-height:0;overflow:auto;padding:16px 24px;color:#273958}
header,article{display:flex;align-items:center;gap:22px;flex-wrap:wrap;justify-content:space-between}
header .el-input{width:240px}
article{border-bottom:1px solid #e9eef6;padding:16px 0;font-size:14px}
article>div:first-child{flex:1;min-width:160px}
small,p,article>span{color:#7284a1;font-size:13px}
small{display:block;margin-top:5px}
.ok{color:#008364}
</style>
