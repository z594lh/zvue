<template>
  <el-drawer v-model="shown" append-to-body size="min(560px, 100vw)" :close-on-click-modal="false"
    :close-on-press-escape="!busy" :show-close="!busy" @closed="$emit('close')">
    <template #header>
      <strong class="title">{{ creating ? '添加店铺' : shop.shop_name }}</strong>
    </template>
    <div class="access">
      <el-steps v-if="creating" :active="step" simple finish-status="success">
        <el-step title="店铺信息" /><el-step title="卖家授权" /><el-step title="广告授权" />
      </el-steps>
      <el-tabs v-else :model-value="tab" @tab-change="switchTab" :before-leave="canLeave">
        <el-tab-pane label="店铺信息" name="basic" />
        <el-tab-pane label="卖家授权" name="sp" />
        <el-tab-pane label="广告授权" name="ads" />
      </el-tabs>
      <template v-if="tab === 'basic'">
        <h2>{{ creating ? '连接一个亚马逊站点' : '店铺信息' }}</h2>
        <p v-if="creating">同一卖家的不同站点请分别添加。先准备卖家 ID 和对应应用的 SP-API 刷新令牌，广告授权可稍后完成。</p>
        <p v-else>卖家、站点与应用组关联订单和财务历史，仅可修改显示名称。添加其他站点请使用「添加店铺」。</p>
        <p v-if="shop">店铺编号 #{{ shop.id }} · 创建于 {{ shop.created_at || '—' }}</p>
        <el-form label-position="top" :disabled="busy" @submit.prevent>
          <el-form-item label="店铺名称" required>
            <el-input v-model.trim="form.shop_name" maxlength="100" show-word-limit placeholder="例如 北美旗舰店" />
          </el-form-item>
          <el-form-item label="卖家 ID（Seller ID）" required>
            <el-input v-model.trim="form.seller_id" maxlength="50" :disabled="!creating" placeholder="输入亚马逊卖家 ID" />
            <small v-if="creating">在卖家平台的账户信息中查找「卖家记号」，请勿填写登录邮箱。</small>
          </el-form-item>
          <el-form-item label="销售站点" required>
            <el-select v-model="form.marketplace_id" filterable placeholder="搜索或选择站点" :disabled="!creating">
              <el-option-group v-for="(name, code) in regions" :key="code" :label="name + ' · ' + code.toUpperCase()">
                <el-option v-for="m in setup.markets.filter(x => x.region === code)" :key="m.id" :value="m.id" :label="marketName(m.id)" />
              </el-option-group>
            </el-select>
            <small v-if="site">{{ site.id }} · {{ regions[site.region] }}（{{ site.region.toUpperCase() }}）</small>
          </el-form-item>
          <el-form-item label="应用凭证组" required>
            <el-select v-if="creating" v-model="form.credential_group_id" placeholder="选择生成此授权的应用">
              <el-option v-for="g in setup.groups" :key="g.id" :disabled="!g.sp_app" :value="g.id"
                :label="g.group_name + (g.sp_app ? '' : ' · 缺少卖家应用')" />
            </el-select>
            <el-input v-else :model-value="shop.group_name || '应用不可用'" disabled />
            <small v-if="creating">{{ groups.length ? '选择与刷新令牌对应的应用，无需填写应用密钥。' : '没有可用的应用组，请联系管理员配置 SP-API 应用。' }}</small>
          </el-form-item>
          <el-form-item v-if="setup.networks?.length || form.proxy_ref" label="店铺网络出口">
            <el-select v-model="form.proxy_ref" clearable placeholder="沿用开发者应用"><el-option v-for="name in setup.networks" :key="name" :value="name" /></el-select>
          </el-form-item>
          <el-checkbox v-if="creating && hasPermission('shops:set_default')" v-model="form.is_default">设为默认店铺</el-checkbox>
        </el-form>
        <el-alert v-if="site && !site.accounting_ready" type="warning" :closable="false" show-icon title="该站点暂缺报表时区或币种，请先联系管理员配置 SHOP_FINANCE_MARKETS。" />
      </template>
      <template v-else>
        <div class="summary"><b>{{ form.shop_name }} · {{ marketName(form.marketplace_id) }}</b>
          <p>{{ form.seller_id }} · {{ group?.group_name || shop?.group_name }}</p>
        </div>
        <template v-if="tab === 'sp'">
          <h2>卖家授权 · SP-API</h2>
          <p>用于同步订单、商品和库存。保存时会尝试读取该卖家站点的 Listing，不会修改商品。</p>
          <div v-if="shop" class="verify">
            <span>{{ shop.sp.title }}</span>
            <el-button v-if="shop.sp.state === 'ok'" :disabled="busy" :loading="checking" @click="probe">检查连接</el-button>
          </div>
          <el-alert v-if="checked" type="success" title="本次检查通过，可以读取该站点的 Listing。" :closable="false" show-icon />
          <template v-if="creating || (shop.sp_app && shop.siteValid)">
            <h3>{{ creating || !shop?.sp_authorized ? '刷新令牌' : '替换刷新令牌' }}（Refresh Token）</h3>
            <el-input v-model.trim="form.sp_refresh_token" type="password" autocomplete="new-password" :disabled="busy"
              :placeholder="shop?.sp_authorized ? '仅更换授权时填写，留空保留现有授权' : '粘贴 SP-API 刷新令牌'" />
            <div class="guide">
              <b>如何获取刷新令牌？</b>
              <ol>
                <li>登录对应的卖家账号，确认卖家 ID 与所选站点。</li>
                <li>自有应用在开发者控制台找到对应应用，选择「授权」并确认卖家。第三方应用请向应用管理员获取该卖家的授权。</li>
                <li>复制 Refresh Token 到上方。请勿使用广告令牌、应用密钥或临时 Access Token。</li>
              </ol>
            </div>
          </template>
          <p v-else>请管理员先核对应用组配置与站点区域。</p>
        </template>
        <template v-else>
          <el-alert v-if="creating" type="success" title="店铺已添加，卖家授权检查通过" show-icon :closable="false" />
          <AdsConnection v-if="current && hasPermission('shops:edit')" :shop="current" @changed="refresh" @busy="adsBusy = $event" />
          <p v-else>可请有店铺编辑权限的人员在「管理授权」中接入广告账户。</p>
        </template>
      </template>
      <el-alert v-if="error" type="error" :title="error" :closable="false" show-icon />
    </div>
    <template #footer>
      <el-button v-if="creating && tab === 'sp'" :disabled="busy" @click="switchTab('basic')">上一步</el-button>
      <el-button v-else :disabled="busy" @click="shown = false">{{ tab === 'ads' ? '完成' : '取消' }}</el-button>
      <el-button v-if="tab !== 'ads'" type="primary" :loading="saving" :disabled="busy || (tab === 'sp' && !form.sp_refresh_token)" @click="submit">
        {{ creating ? (tab === 'basic' ? '下一步' : '验证并添加店铺') : (tab === 'basic' ? '保存名称' : '验证并保存授权') }}
      </el-button>
    </template>
  </el-drawer>
</template>

<script setup>
import { computed, ref, reactive } from 'vue'
import { ElMessage } from 'element-plus'
import { createShop, updateShop, checkShopSp, getShop } from '@/services/api'
import { hasPermission } from '@/composables/usePermission'
import AdsConnection from './AdsConnection.vue'
import { regions, marketName, failure, withStatus } from './access'

const props = defineProps({ shop: Object, initial: String, setup: Object })
const emit = defineEmits(['changed', 'close'])
const shown = ref(true)
const tab = ref(props.initial)
const step = computed(() => ['basic', 'sp', 'ads'].indexOf(tab.value))
const creating = !props.shop
const current = ref(props.shop)
const groups = props.setup.groups.filter(g => g.sp_app)
const form = reactive({
  proxy_ref: props.shop?.proxy_ref || null,
  shop_name: props.shop?.shop_name || '', seller_id: props.shop?.seller_id || '',
  marketplace_id: props.shop?.marketplace_id || '', sp_refresh_token: '', is_default: false,
  credential_group_id: props.shop?.credential_group_id ?? (groups.length === 1 ? groups[0].id : null)
})
const group = computed(() => props.setup.groups.find(g => g.id === form.credential_group_id))
const site = computed(() => props.setup.markets.find(m => m.id === form.marketplace_id))
const error = ref('')
const saving = ref(false)
const checking = ref(false)
const checked = ref(false)
const adsBusy = ref(false)
const busy = computed(() => saving.value || checking.value || adsBusy.value)
const canLeave = () => !busy.value

function switchTab (key) {
  error.value = ''
  form.sp_refresh_token = ''
  checked.value = false
  tab.value = key
}
async function probe () {
  checking.value = true
  error.value = ''
  checked.value = false
  try {
    await checkShopSp(props.shop.id)
    checked.value = true
  } catch (e) {
    error.value = failure(e)
  } finally { checking.value = false }
}
async function refresh (row) {
  error.value = ''
  if (row) current.value = withStatus(row, props.setup.markets)
  emit('changed')
  if (row) return
  try {
    const { data } = await getShop(current.value.id)
    current.value = withStatus(data.data, props.setup.markets)
  } catch (e) { error.value = failure(e) }
}
async function submit () {
  error.value = ''
  if (busy.value) return
  if (tab.value === 'basic') {
    if (!form.shop_name) { error.value = '请输入店铺名称'; return }
    if (creating) {
      if (!/^[a-z0-9]+$/i.test(form.seller_id)) { error.value = '请填写由字母与数字组成的卖家 ID'; return }
      if (!site.value || !group.value?.sp_app) { error.value = '请选择站点和可用的应用组'; return }
      switchTab('sp')
      return
    }
  }
  saving.value = true
  try {
    if (creating) {
      const { data } = await createShop({ ...form, region: site.value.region })
      switchTab('ads')
      current.value = withStatus({ ...form, id: data.data.id, region: site.value.region, status: 1, group_active: 1,
        sp_authorized: 1, sp_app: 1, ads_app: group.value.ads_app }, props.setup.markets)
      emit('changed', true)
    } else {
      const body = tab.value === 'basic' ? { shop_name: form.shop_name, ...(props.setup.networks?.length || props.shop?.proxy_ref ? { proxy_ref: form.proxy_ref || null } : {}) } : { sp_refresh_token: form.sp_refresh_token }
      await updateShop(props.shop.id, body)
      form.sp_refresh_token = ''
      ElMessage.success('店铺信息已更新')
      shown.value = false
      emit('changed')
    }
  } catch (e) { error.value = failure(e) } finally { saving.value = false }
}
</script>

<style scoped>
.title{font-size:19px;color:#142944;overflow-wrap:anywhere}
.access{color:#20324e;font-size:14px;line-height:1.6;padding:0 8px 24px}
.access :deep(.el-step__title){font-size:14px}
.access :deep(.el-steps--simple){padding:14px}
h2{font-size:18px;margin:22px 0 6px}
h3{font-size:14px;margin:22px 0 10px}
p,small{color:#657790;line-height:1.7;margin:5px 0 0;overflow-wrap:anywhere}
small{font-size:13px}
.el-form{margin:22px 0 12px}
.el-select{width:100%}
.summary,.guide{border-radius:10px;padding:15px 18px;background:#f4f7fc;margin-top:16px;overflow-wrap:anywhere}
.guide{font-size:13px}
ol{padding-left:18px;margin-bottom:0;color:#52657e}
li+li{margin-top:8px}
.verify{display:flex;align-items:center;justify-content:space-between;margin-top:14px;padding-bottom:14px;border-bottom:1px solid #e5ebf4}
.el-alert{margin-top:14px}
</style>
