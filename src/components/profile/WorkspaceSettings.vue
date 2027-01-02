<template>
  <div class="settings">
    <header>
      <div><h2>{{ shortcutMode ? '快捷键' : '工作偏好' }}</h2>
        <p>{{ shortcutMode ? '点击按键框，再按下新的组合键。按 Esc 取消录制。' : '按账号保存，在其他电脑重新打开 ERP 也能使用。' }}</p>
      </div>
      <span v-if="status==='ready'" class="state" role="status">{{ saving ? '正在保存…' : saved ? '已保存' : '自动保存' }}</span>
    </header>
    <div v-if="status==='error'" class="hint">暂时无法加载个人偏好，其他功能仍可使用。<el-button link type="primary" @click="loadPreferences">重试</el-button></div>
    <div v-else-if="status!=='ready'" class="hint">正在加载个人偏好…</div>
    <template v-else-if="shortcutMode">
      <section>
        <div v-for="action in availableActions" :key="action.id" class="key-row">
          <strong>{{ action.label }}</strong>
          <button class="record" :class="{recording:recording===action.id}" :disabled="saving"
            :aria-label="'设置'+action.label+'快捷键'" @click="start(action.id)" @blur="stop"
            @keydown="capture($event,action.id)">
            <template v-if="recording===action.id">请按组合键…</template>
            <template v-else-if="preferences.shortcuts[action.id]">
              <kbd v-for="key in preferences.shortcuts[action.id].split('+')" :key="key">{{ key }}</kbd>
            </template>
            <span v-else>未设置</span>
          </button>
          <el-button link :disabled="!preferences.shortcuts[action.id] || saving" @click="bind(action.id,'')">停用</el-button>
        </div>
        <div role="alert" class="warning" v-if="warning">{{ warning }}</div>
        <p class="hint">可用 Alt + 字母或 Alt + Shift + 字母。保留浏览器常用的 Alt + D、E、F。输入文字或打开弹窗时不触发，Ctrl + Alt + A 留给截图工具。</p>
        <el-button :disabled="saving" @click="resetKeys">恢复默认快捷键</el-button>
      </section>
    </template>
    <template v-else>
      <section>
        <h3><el-icon><Star /></el-icon>常用页面<small>{{ selected.length }} / 6</small></h3>
        <p>固定到右上角头像菜单，按添加顺序排列。</p>
        <el-select class="pages" :model-value="selected" multiple filterable :multiple-limit="6" :disabled="saving || !pageOptions.length"
          placeholder="搜索并选择常用页面" @change="ids=>save({favorites:ids})">
          <el-option v-for="item in pageOptions" :key="item.id" :label="item.label" :value="item.id" />
        </el-select>
      </section>
      <section v-if="permissions.includes('reports:page')" class="sku-defaults">
        <h3><el-icon><DataAnalysis /></el-icon>SKU 销售报表
          <el-button link type="primary" :disabled="saving" @click="save({skuWindows:defaults.skuWindows})">恢复默认</el-button>
        </h3>
        <div class="setting-row">
          <div><strong>默认时间窗口</strong><p>至少选一个。报表内临时切换不影响此设置，重置筛选时恢复。</p></div>
          <el-checkbox-group :model-value="preferences.skuWindows" :min="1" :disabled="saving"
            aria-label="默认时间窗口" @change="changeWindows">
            <el-checkbox-button v-for="w in skuWindows" :key="w" :value="w">{{ skuWindowLabel(w) }}</el-checkbox-button>
          </el-checkbox-group>
        </div>
      </section>
      <section v-if="visiblePages.length" class="page-defaults">
        <h3><el-icon><Tickets /></el-icon>默认每页条数
          <el-button link type="primary" :disabled="saving || !hasCustomSizes" @click="resetSizes">恢复默认</el-button>
        </h3>
        <p>下次新开或刷新页面时生效。页面里临时切换条数，不会改变这里的设置。</p>
        <div v-for="[key,item] in visiblePages" :key="key" class="setting-row">
          <strong>{{ item.label }}</strong>
          <el-radio-group :class="{tail:item.sizes[0]===20}" :aria-label="item.label+'每页条数'" :model-value="preferredSize(key)" :disabled="saving"
            @change="value=>save({[key]:value})">
            <el-radio-button v-for="n in item.sizes" :key="n" :value="n">{{ n }} 条</el-radio-button>
          </el-radio-group>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch, onDeactivated } from 'vue'
import { Star, Tickets, DataAnalysis } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { defaults, favorites, loadPreferences, skuWindows, skuWindowLabel, pageOptions, permissions,
  preferences, savePreferences, status } from '@/services/profile/preferences'
import { pagination, preferredSize } from '@/services/profile/pageSizes'
import { availableActions, combination } from '@/services/profile/shortcuts'

const props = defineProps({shortcutMode:Boolean})
const recording = ref(''), warning = ref(''), saving = ref(false), saved = ref(false)
const selected = computed(() => favorites.value.map(item => item.id))
const visiblePages = computed(() => Object.entries(pagination).filter(([, item]) => permissions.value.includes(item.permission)))
const hasCustomSizes = computed(() => visiblePages.value.some(([key,item]) => preferredSize(key) !== item.initial))
function resetSizes() {
  save(Object.fromEntries(visiblePages.value.map(([key,item]) => [key,item.initial])))
}
function changeWindows(values) {
  if (values.length) save({skuWindows:skuWindows.filter(w => values.includes(w))})
}
function stop() { recording.value = ''; warning.value = '' }
watch(() => props.shortcutMode, () => {stop(); saved.value = false})
onDeactivated(stop)
async function save(patch) {
  if (saving.value) return
  saving.value = true
  saved.value = false
  try { await savePreferences(patch); saved.value = true }
  catch (e) { ElMessage.error(e.response?.data?.message || '设置未保存，请稍后重试') }
  finally { saving.value = false }
}
function start(id) { warning.value = ''; recording.value = id }
function bind(id, value) {
  const shortcuts = {...preferences.value.shortcuts, [id]:value}
  if (value && Object.keys(shortcuts).some(k=>k!==id && shortcuts[k]===value)) {
    warning.value = '这个快捷键已分配，请换一个组合键。'
    return
  }
  stop()
  save({shortcuts})
}
function capture(e, id) {
  if (recording.value !== id || e.key === 'Tab') return
  e.stopPropagation()
  if (e.key === 'Escape') return stop()
  if (e.repeat || ['Alt','Control','Shift','Meta'].includes(e.key)) return
  const value = combination(e)
  if (!value) {
    warning.value = '请使用 Alt 或 Alt + Shift 搭配字母，并避开浏览器保留键。'
    return
  }
  e.preventDefault()
  bind(id,value)
}
function resetKeys() { stop(); save({shortcuts:defaults.shortcuts}) }
</script>
<style scoped>
.settings{--el-color-primary:#345fe4}
header,h3,.setting-row,.key-row{display:flex;align-items:center;gap:14px}
header,.setting-row{justify-content:space-between}
header{padding-bottom:22px;border-bottom:1px solid #e7ecf4}
h2{font-size:20px} h3{font-size:16px;gap:9px}
h3 i{color:#355fe2;font-size:19px}
small,.state{font-weight:400;color:#7586a1;font-size:12px;white-space:nowrap}
.state{color:#087968;padding:5px 10px;background:#ebf8f4;border-radius:20px}
section{padding:23px 0 0}
section+section{border-top:1px solid #e7ecf4;margin-top:26px}
p,.hint{font-size:13px;line-height:1.7;color:#687c98;margin-top:6px}
.hint{padding:14px 16px;margin:20px 0;background:#f4f7fb;border-radius:10px}
.pages{margin-top:16px;width:100%;--el-component-size:40px}
.setting-row{padding:19px 0;flex-wrap:wrap}
.setting-row>div:first-child{flex:1;min-width:180px}
.setting-row:last-child{padding-bottom:0}
.setting-row+.setting-row,.key-row+.key-row{border-top:1px solid #edf1f7}
strong{font-size:14px;font-weight:500}
h3 .el-button,.record{margin-left:auto}
.key-row{min-height:68px}
.record{background:#f7f9fd;color:#667c9c;border:1px solid #dde4f1;border-radius:9px;padding:8px;display:flex;gap:5px;justify-content:center;align-items:center;min-width:146px;min-height:42px;cursor:pointer}
.record:hover,.recording{color:#2e59d8;border-color:#628aff}
kbd{font:600 13px system-ui;color:#2d4567;background:white;border:1px solid #d7deee;box-shadow:0 2px #e6ebf5;padding:1px 7px;border-radius:5px}
.warning{color:#b4450a;font-size:13px}
.page-defaults .setting-row{padding:12px 0}
.page-defaults .setting-row:last-child{padding-bottom:0}
.page-defaults .el-radio-group{width:288px}
.page-defaults .el-radio-group.tail{justify-content:flex-end}
.page-defaults :deep(.el-radio-button__inner){width:72px;padding-inline:0}
@media(max-width:560px){
 .page-defaults .setting-row{flex-direction:column;align-items:stretch;gap:8px}
 .page-defaults .el-radio-group{width:100%;flex-wrap:nowrap}
 .page-defaults :deep(.el-radio-button){flex:1}
 .page-defaults :deep(.el-radio-button__inner){width:100%}
}
.sku-defaults :deep(.el-checkbox-button__inner){padding:9px 14px}
@media(max-width:560px){.sku-defaults :deep(.el-checkbox-button__inner){padding:9px 8px}.key-row{gap:6px}.record{min-width:103px;padding:4px}kbd{padding:2px 4px}.settings :deep(.el-checkbox){margin-right:14px}}
</style>
