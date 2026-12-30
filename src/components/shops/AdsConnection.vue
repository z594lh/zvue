<template>
  <section class="ads">
    <h2>广告授权 · Ads API</h2>
    <p>用于广告报表和投放管理。若暂时不用广告，可以稍后再连接。</p>
    <el-alert v-if="!shop.ads_app || !shop.siteValid" type="warning" show-icon :closable="false"
      title="请先联系管理员核对应用组中的广告应用和站点区域。" />
    <template v-else>
      <div class="account">
        <div>
          <strong>{{ shop.ads.title }}</strong>
          <p v-if="shop.ads_profile_id">广告账户 ID {{ shop.ads_profile_id }}</p>
        </div>
        <el-button v-if="shop.ads_authorized" :loading="busy === 'check'" :disabled="!!busy" @click="check">检查账户</el-button>
      </div>
      <ol>
        <li>生成专属链接，复制到已登录本店卖家账号的浏览器中打开。</li>
        <li>核对店铺和授权范围，确认授权。系统会匹配当前卖家及站点，匹配失败将保留原配置。</li>
        <li>看到授权结果后，回到这里刷新并检查账户。</li>
      </ol>
      <el-button :type="link || shop.ads_authorized ? 'default' : 'primary'" :disabled="!!busy" :loading="busy === 'issue'" @click="issue">
        {{ link ? '重新生成链接' : shop.ads_authorized ? '重新授权' : '生成广告授权链接' }}
      </el-button>
      <div v-if="link" class="link">
        <b>一次性链接 · {{ minutes }} 分钟内有效</b>
        <p>请勿转发。请确认下方回调地址指向本次操作的 ERP 环境。</p>
        <p>回调地址 {{ link.redirect_uri }}</p>
        <el-input ref="url" :model-value="link.authorize_url" readonly aria-label="一次性广告授权链接">
          <template #append><el-button :icon="CopyDocument" @click="copy">复制</el-button></template>
        </el-input>
        <el-button type="primary" :disabled="!!busy" :loading="busy === 'check'" @click="check">已操作，刷新并检查</el-button>
      </div>
      <el-alert v-if="message" :type="ok ? 'success' : 'warning'" :title="message" :closable="false" show-icon />
      <div v-if="profiles.length" class="accounts">
        <h3>当前卖家在本站点的广告账户</h3>
        <div v-for="p in profiles" :key="p.profileId" class="account">
          <div>{{ p.accountInfo.name || '广告账户' }}<p>ID {{ p.profileId }}</p></div>
          <el-tag type="success" v-if="p.profileId === bound">已绑定</el-tag>
          <el-button v-else :disabled="!!busy" @click="bind(p.profileId)">绑定此账户</el-button>
        </div>
      </div>
    </template>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { CopyDocument } from '@element-plus/icons-vue'
import { getAdsAuthorizeUrl, getAdsProfiles, setAdsProfile, getShop } from '@/services/api'
import { failure } from './access'

const props = defineProps({ shop: Object })
const emit = defineEmits(['busy', 'changed'])
const link = ref(null)
const minutes = computed(() => Math.floor(link.value.expires_in / 60))
const message = ref('')
const ok = ref(false)
const profiles = ref([])
const url = ref(null)
const busy = ref('')
const bound = ref(props.shop.ads_profile_id)
async function run (action, request) {
  if (busy.value) return
  busy.value = action
  emit('busy', true)
  ok.value = false
  message.value = ''
  try { await request() } catch (e) { message.value = failure(e) } finally {
    busy.value = ''
    emit('busy', false)
  }
}
function issue () {
  return run('issue', async () => {
    profiles.value = []
    link.value = (await getAdsAuthorizeUrl(props.shop.id)).data.data
  })
}
async function copy () {
  try {
    await navigator.clipboard.writeText(link.value.authorize_url)
    ElMessage.success('授权链接已复制')
  } catch {
    url.value.select()
    ElMessage.info('链接已选中，请手动复制')
  }
}
function check () {
  return run('check', async () => {
    profiles.value = []
    const row = (await getShop(props.shop.id)).data.data
    emit('changed', row)
    if (!row.ads_authorized) {
      message.value = '暂未收到授权，请先在卖家浏览器中完成授权。'
      return
    }
    bound.value = row.ads_profile_id
    profiles.value = (await getAdsProfiles(row.id)).data.data
    ok.value = profiles.value.some(p => p.profileId === bound.value)
    message.value = ok.value ? '当前绑定的广告账户可访问。新授权是否完成请以回调页面为准。' : '请选择下方已核对的广告账户。'
  })
}
async function bind (id) {
  try {
    await ElMessageBox.confirm('确认绑定广告账户 ' + id + '？后续广告同步和投放将使用此账户。', '绑定账户')
  } catch { return }
  await run('bind', async () => {
    await setAdsProfile({ shop_id: props.shop.id, profile_id: id })
    bound.value = id
    ok.value = true
    message.value = '账户已绑定'
    emit('changed')
  })
}
</script>
<style scoped>
.ads{overflow-wrap:anywhere}
h2{font-size:18px;margin:20px 0 6px}
h3{font-size:14px}
p,ol{color:#64758f;line-height:1.7;margin:4px 0 0}
ol{padding-left:20px;margin:20px 0}
li+li{margin-top:8px}
.account,.link{margin-top:16px;border-radius:10px;padding:16px;background:#f5f8fc}
.account{display:flex;align-items:center;gap:12px;justify-content:space-between}
.account p,.link p{font-size:13px}
.link .el-input{margin:14px 0}
.el-alert{margin-top:15px}
</style>
