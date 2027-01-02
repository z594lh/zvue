<template>
  <el-dialog :model-value="true" align-center append-to-body title="阅读统计" width="min(630px,94vw)" @closed="emit('close')">
    <h3>{{ row.title }}</h3>
    <p>按当前启用的人员账号统计。只有点击「我知道了」才计为已读。</p>
    <div class="modes">
      <button v-for="(tab,k) in modes" :key="k" :aria-pressed="mode===k" @click="load(k,1)">{{ tab }}</button>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table v-loading="loading" :data="items" max-height="48vh" empty-text="没有符合条件的人员">
      <el-table-column label="人员" min-width="122" show-overflow-tooltip>
        <template #default="{row:r}">{{ r.nickname || r.username }} <small v-if="r.nickname && r.nickname!==r.username">{{ r.username }}</small></template>
      </el-table-column>
      <el-table-column label="确认时间 · 北京时间" width="182">
        <template #default="{row:r}"><span v-if="r.read_at">{{ stamp(r.read_at) }}</span><small v-else>未读</small></template>
      </el-table-column>
    </el-table>
    <template #footer>
      <el-pagination small background layout="prev,pager,next" :page-size="10" :total="numbers[mode]" :current-page="page"
        :disabled="loading" @current-change="n=>load(mode,n)" />
    </template>
  </el-dialog>
</template>
<script setup>
import {computed, ref} from 'vue'
import {readers, failure, stamp} from '@/services/announcements'
const props=defineProps({row:Object})
const emit=defineEmits(['close'])
const items=ref([]), number=ref(0), read=ref(0), loading=ref(false), error=ref(''), mode=ref('all'),page=ref(1)
const numbers=computed(()=>({all:number.value,read:read.value,unread:number.value-read.value}))
const modes=computed(()=>({all:'全部 '+number.value, read:'已读 '+read.value,unread:'未读 '+numbers.value.unread}))
let seq=0
async function load(key,n) {
  const current=++seq
  loading.value=true
  page.value=n
  mode.value=key
  items.value=[]
  error.value=''
  try {
    const data=await readers(props.row.id,n,key)
    if(seq!==current) return
    number.value=data.total
    read.value=data.confirmed
    items.value=data.items
  } catch(e) { if(seq===current) error.value=failure(e) }
  finally { if(seq===current) loading.value=false }
}
load('all',1)
</script>
<style scoped>
h3{overflow-wrap:anywhere;color:#1f3553}
p,small{color:#7687a0;font-size:13px;line-height:1.8}
.modes{display:flex;gap:6px;margin:16px 0}
button{border:none;background:none;color:#526480;padding:8px 15px;border-radius:8px;cursor:pointer}
button[aria-pressed=true]{background:#eaf0ff;color:#3054c7;font-weight:bold}
</style>
