<template>
  <button class="chat-thumbnail" @click="enlarge" type="button" aria-label="放大图片">
    <img v-if="url" :src="url" alt="附件预览"/><span v-else>{{ error?'重试':'…' }}</span>
  </button>
  <el-image-viewer v-if="large" teleported :url-list="[large]" @close="close"/>
</template>
<script setup>
import {ref,onMounted,onBeforeUnmount} from 'vue'
import {imageBlob} from '@/services/ai/assistant'
const props=defineProps({id:{type:String,required:true},local:File})
const url=ref(''),large=ref(''),error=ref(false)
let active=true
async function fetchImage(preview){
  try{
    error.value=false
    const data=props.local || (await imageBlob(props.id,preview)).data
    if(active)(preview?url:large).value=URL.createObjectURL(data)
  }catch{error.value=true}
}
function enlarge(){fetchImage(!url.value)}
function close(){if(large.value)URL.revokeObjectURL(large.value);large.value=''}
onMounted(()=>fetchImage(true))
onBeforeUnmount(()=>{active=false;close();if(url.value)URL.revokeObjectURL(url.value)})
</script>
<style scoped>
.chat-thumbnail{cursor:zoom-in;border:1px solid #e1e7f2;background:white;border-radius:8px;overflow:hidden;width:62px;height:62px;display:inline-grid;place-items:center;vertical-align:middle;margin:3px}
.chat-thumbnail img{width:100%;height:100%;object-fit:contain}
</style>
