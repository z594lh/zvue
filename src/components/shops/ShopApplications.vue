<template>
  <section v-loading="busy" class="apps">
    <header><div><h2>开发者应用</h2><p>密钥只可替换，不展示原文。更新会校验受影响店铺的已有授权。</p></div>
      <el-button type="primary" @click="open()">添加应用</el-button></header>
    <el-alert v-if="error" type="error" :title="error" :closable="false" />
    <article v-for="app in groups" :key="app.id">
      <div><strong>{{ app.group_name }}</strong><p>{{ app.shops.map(s => s.shop_name).join('、') || '尚未关联店铺' }}</p></div>
      <div v-for="(label,k) in labels" :key="k"><small>{{ label }}</small>
        <p>{{ app[k + '_ready'] ? '已配置 ' + app[k + '_hint'] : '未配置' }}</p></div>
      <div><small>网络出口</small><p>{{ app.proxy_ref || (app.legacy_proxy ? '应用原配置' : '服务器默认') }}</p></div>
      <el-tag :type="app.status ? 'success' : 'info'">{{ app.status ? '启用' : '停用' }}</el-tag>
      <el-button @click="open(app)">编辑</el-button>
    </article>
    <el-empty v-if="!groups.length && !busy" description="先登记一个 SP-API 应用" />
    <el-drawer v-model="visible" :title="id ? '编辑开发者应用' : '添加开发者应用'" size="min(510px, 100vw)" append-to-body :close-on-click-modal="false" :before-close="close" destroy-on-close>
      <el-form label-position="top" :disabled="saving">
        <el-form-item required label="应用名称"><el-input v-model.trim="form.group_name" maxlength="50" /></el-form-item>
        <el-form-item label="默认网络出口"><el-select v-model="form.proxy_ref" clearable placeholder="沿用原代理或服务器配置">
          <el-option v-for="n in networks" :key="n" :value="n" /></el-select></el-form-item>
        <section v-for="(label,k) in labels" :key="k">
          <h3>{{ label }}</h3>
          <p v-if="k === 'ads'" style="overflow-wrap:anywhere">广告授权回调地址<br>{{ callback || '请检查服务器回调配置' }}</p>
          <el-form-item label="Client ID"><el-input v-model.trim="form[k + '_client_id']" autocomplete="off" :placeholder="id ? '留空保持原值' : '应用 ID'" /></el-form-item>
          <el-form-item label="Client Secret"><el-input v-model.trim="form[k + '_client_secret']" type="password" autocomplete="new-password" :placeholder="id ? '留空保持原值' : '应用密钥'" /></el-form-item>
        </section>
        <el-switch v-model="form.status" :active-value="1" :inactive-value="0" active-text="启用应用" />
        <el-alert v-if="message" type="error" :closable="false" :title="message" />
      </el-form>
      <template #footer><el-button :disabled="saving" @click="close">取消</el-button><el-button type="primary" :loading="saving" @click="save">验证并保存</el-button></template>
    </el-drawer>
  </section>
</template>
<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { saveShopApp, shopApps } from '@/services/api'
import { failure } from './access'
defineProps({ networks: Array })
const emit = defineEmits(['updated'])
const labels = { sp: 'SP-API · 私有卖家应用', ads: 'Ads · 直接广告主' }
const busy = ref(false), saving = ref(false), visible = ref(false)
const form = ref({}), error = ref(''), message = ref('')
const groups = ref([]), id = ref(null), callback = ref('')
function open (row = {}) {
  id.value = row.id
  form.value = { group_name: row.group_name || '', status: row.status ?? 1, version: row.version, proxy_ref: row.proxy_ref }
  message.value = ''
  visible.value = true
}
function close () {
  if (saving.value) return
  visible.value = false
  form.value = {}
}
async function save () {
  if (saving.value) return
  saving.value = true
  try {
    await saveShopApp(id.value, form.value)
    ElMessage.success('应用已保存')
    form.value = {}
    visible.value = false
    emit('updated')
  } catch (e) { message.value = failure(e) } finally { saving.value = false }
}
onMounted(async () => {
  busy.value = true
  try {
    const { data } = await shopApps()
    groups.value = data.data.groups
    callback.value = data.data.callback
  } catch (e) { error.value = failure(e) } finally { busy.value = false }
})
</script>
<style scoped>
.apps{padding:22px 26px;background:#fff;border:1px solid #e4eaf4;border-radius:16px;color:#243657}
header,article{display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap}
article{padding:22px 0;border-top:1px solid #eaf0f7}article div{flex:1;min-width:140px;overflow-wrap:anywhere}
header{padding-bottom:16px}h2{font-size:17px;margin:0}p,small{color:#667b99;margin:6px 0;font-size:13px;line-height:1.7}
</style>
