<template>
  <CpcLayout shop-disabled active-tab="groups" :breadcrumbs="breadcrumbs" :refresh-handler="refreshInfo" @shop-change="onShopChange">
    <div class="group-detail-page">
      <!-- 顶部标题区 -->
      <div class="detail-header">
        <div class="header-left">
          <h2 class="group-title">广告组: {{ groupInfo?.name || '-' }}</h2>
          <div class="header-status">
            <el-switch
              :model-value="groupInfo?.state === 'ENABLED'"
              inline-prompt
              :disabled="!canManageCpc || !shopId || !(groupInfo && campaignInfo) || stateLoading || groupInfo?.state==='ARCHIVED'"
              :loading="stateLoading"
              @change="toggleGroupState"
            />
            <span class="status-label">状态:</span>
            <el-tag size="small" :type="servingStatusType">{{ servingStatusLabel }}</el-tag>
          </div>
        </div>
        <div class="header-right">
          <span class="back-link" @click="goBack">&lt; 返回广告活动</span>
        </div>
      </div>

      <el-empty v-if="loadFailed" description="当前店铺无法读取此广告，请返回活动列表核对店铺" />
      <div v-else-if="groupInfo && campaignInfo" class="detail-body" :class="{ 'history-body': activeMenu === 'history' }">
        <!-- 左侧导航 -->
        <div class="detail-sidebar">
          <div
            v-for="menu in menus"
            :key="menu.key"
            class="sidebar-item"
            :class="{ active: activeMenu === menu.key }"
            @click="activeMenu = menu.key"
          >
            {{ menu.label }}
          </div>
        </div>

        <!-- 右侧内容 -->
        <div class="detail-content">
          <GroupAds v-if="activeMenu === 'ads'" :shop-id="shopId" :campaign-id="campaignId" :ad-group-id="adGroupId" />
          <GroupTargets v-else-if="activeMenu === 'targets'" :shop-id="shopId" :campaign-id="campaignId" :ad-group-id="adGroupId" :targeting-type="campaignInfo?.targeting_type" />
          <GroupNegative v-else-if="activeMenu === 'negative'" :shop-id="shopId" :campaign-id="campaignId" :ad-group-id="adGroupId" />
          <GroupSearchTerms v-else-if="activeMenu === 'searchTerms'" :shop-id="shopId" :campaign-id="campaignId" :ad-group-id="adGroupId" />
          <GroupSettings v-else-if="activeMenu === 'settings'" :shop-id="shopId" :campaign-id="campaignId" :ad-group-id="adGroupId" :group-info="groupInfo" @updated="loadGroupInfo" />
          <GroupHistory v-else-if="activeMenu === 'history'" :shop-id="shopId" :campaign-id="campaignId" :ad-group-id="adGroupId" />
        </div>
      </div>
    </div>
  </CpcLayout>
</template>

<script setup>
import { canManageCpc, cpcWriteError } from '@/composables/useCpcAccess'
/* eslint-disable no-undef */
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import CpcLayout from '@/components/cpc/CpcLayout.vue'
import GroupAds from './GroupAds.vue'
import GroupTargets from './GroupTargets.vue'
import GroupNegative from './GroupNegative.vue'
import GroupSearchTerms from './GroupSearchTerms.vue'
import GroupSettings from './GroupSettings.vue'
import GroupHistory from './GroupHistory.vue'
import { getCpcGroup, updateCpcGroup, getCpcCampaign } from '@/services/cpc'

const route = useRoute()
const router = useRouter()
const campaignId = route.params.id
const adGroupId = route.params.adGroupId
const shopId = ref(null)
const loadFailed = ref(false)
const groupInfo = ref(null)
const campaignInfo = ref(null)
const activeMenu = ref('ads')
const stateLoading = ref(false)
let groupRequest = 0, campaignRequest = 0
const refreshInfo = async () => {
  loadFailed.value = false
  return (await Promise.all([loadGroupInfo(), loadCampaignInfo()])).every(Boolean)
}
const breadcrumbs = computed(() => [
  { key: 'campaign', label: `广告活动：${campaignInfo.value?.name || campaignId}`, to: { name: 'CpcCampaignDetail', params: { id: campaignId } } },
  { key: 'group', label: `广告组：${groupInfo.value?.name || adGroupId}`, to: { name: 'CpcGroupDetail', params: { id: campaignId, adGroupId } } }
])

const menus = [
  { key: 'ads', label: '广告' },
  { key: 'targets', label: '定向策略' },
  { key: 'negative', label: '否定投放' },
  { key: 'searchTerms', label: '搜索词' },
  { key: 'settings', label: '广告组设置' },
  { key: 'history', label: '历史记录' }
]

const servingStatusLabel = computed(() => {
  const state = groupInfo.value?.state
  if (state === 'ENABLED') return '正在投放'
  if (state === 'PAUSED') return '已暂停'
  if (state === 'ARCHIVED') return '已归档'
  return '未知'
})

const servingStatusType = computed(() => {
  const state = groupInfo.value?.state
  if (state === 'ENABLED') return 'success'
  if (state === 'PAUSED') return 'warning'
  if (state === 'ARCHIVED') return 'info'
  return ''
})

const onShopChange = (val) => {
  loadFailed.value = false
  shopId.value = val
  groupInfo.value = null
  campaignInfo.value = null
  loadGroupInfo()
  loadCampaignInfo()
}

const loadGroupInfo = async () => {
  const version = ++groupRequest
  const requestedShop = shopId.value
  if (!shopId.value || !campaignId || !adGroupId) return false
  try {
    const res = await getCpcGroup(adGroupId, { shop_id: requestedShop, campaign_id: campaignId })
    if (requestedShop !== shopId.value || version !== groupRequest) return false
    if (res.data.status === 'success') {
      const info = res.data.data || null
      if (info && info.state) info.state = info.state.toUpperCase()
      groupInfo.value = info
      return true
    }
  } catch {
    if (requestedShop !== shopId.value || version !== groupRequest) return false
    ElMessage.error('获取广告组信息失败')
  }
  loadFailed.value = true
  groupInfo.value = null
  return false
}

const loadCampaignInfo = async () => {
  const version = ++campaignRequest
  const requestedShop = shopId.value
  if (!shopId.value || !campaignId) return false
  try {
    const res = await getCpcCampaign(campaignId, { shop_id: requestedShop })
    if (requestedShop !== shopId.value || version !== campaignRequest) return false
    if (res.data.status === 'success') {
      const info = res.data.data || {}
      if (info.targeting_type) info.targeting_type = info.targeting_type.toUpperCase()
      campaignInfo.value = info
      return true
    }
  } catch {
    if (requestedShop !== shopId.value || version !== campaignRequest) return false
    ElMessage.error('获取广告活动信息失败')
  }
  loadFailed.value = true
  campaignInfo.value = null
  return false
}

const toggleGroupState = async (val) => {
  if (!canManageCpc.value) return
  if (!groupInfo.value || stateLoading.value) return
  stateLoading.value = true
  try {
    await updateCpcGroup(groupInfo.value.ad_group_id, { shop_id: shopId.value, state: val ? 'enabled' : 'paused' })
    groupInfo.value.state = val ? 'ENABLED' : 'PAUSED'
    ElMessage.success('更新成功')
  } catch (error) {
    ElMessage.error(cpcWriteError(error, '更新失败'))
  } finally {
    stateLoading.value = false
  }
}

const goBack = () => {
  router.push({ name: 'CpcCampaignDetail', params: { id: campaignId }, query: { shop_id:shopId.value } })
}

onMounted(() => {
  if (shopId.value) {
    loadGroupInfo()
    loadCampaignInfo()
  }
})
</script>

<style scoped src="../../components/cpc/detail.css"></style>
<style scoped>
.group-detail-page { background: #fff; min-height: calc(100vh - 120px); }
.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 16px 20px;
  border-bottom: 1px solid #ebeef5;
}
.group-title { margin: 0 0 10px 0; font-size: 20px; color: #303133; }
.header-status { display: flex; align-items: center; gap: 10px; }
.status-label { font-size: 13px; color: #606266; }
.back-link { color: #409eff; cursor: pointer; font-size: 13px; }
.back-link:hover { text-decoration: underline; }
.detail-body { display: flex; min-height: calc(100vh - 180px); }
.detail-sidebar { width: 160px; border-right: 1px solid #ebeef5; padding: 12px 0; }
.sidebar-item {
  padding: 12px 20px;
  cursor: pointer;
  font-size: 14px;
  color: #303133;
  transition: background 0.2s;
}
.sidebar-item:hover { background: #f5f7fa; }
.sidebar-item.active { background: #f5f7fa; font-weight: 600; }
.detail-content { flex: 1; padding: 16px 20px; }
/* 历史表在内容区内横向滚动，不撑宽页面或挤压侧栏。 */
.history-body .detail-sidebar { flex: 0 0 160px; }
.history-body .detail-content { min-width: 0; }
</style>
