<template>
  <el-tooltip v-if="offset" placement="top-start" :trigger="['hover', 'focus']" :show-after="120">
    <template #content>
      <div class="time-pair">
        <strong>北京时间</strong><strong>{{ beijing }}</strong>
        <span>{{ zone === 'America/Los_Angeles' ? '美西时间' : '站点时间' }}</span>
        <span>{{ local }} · {{ offset }}</span>
      </div>
    </template>
    <time :datetime="value" tabindex="0" :aria-label="local + ' ' + offset + '，北京时间 ' + beijing">
      {{ local }} <span class="offset">{{ offset }}</span>
    </time>
  </el-tooltip>
  <span v-else>{{ local }}</span>
</template>

<script>
const beijingTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
})
</script>
<script setup>
import { computed } from 'vue'
import { stamp } from './orders'

const props = defineProps({ value: String, zone: String })
const local = computed(() => stamp(props.value))
// 使用下单当时的偏移。缺少偏移时不允许浏览器按电脑所在时区猜测。
const offset = computed(() => {
  const suffix = props.value?.match(/(Z|[+-]\d{2}:\d{2})$/)?.[0]
  if (!suffix || Number.isNaN(Date.parse(props.value))) return ''
  if (suffix === 'Z' || suffix === '+00:00') return 'UTC'
  return 'UTC' + suffix.replace(/:00$/, '').replace(/^([+-])0(\d)$/, '$1$2')
})
const beijing = computed(() => offset.value ? beijingTime.format(new Date(props.value)) : '')
</script>

<style scoped>
time,.time-pair{font-variant-numeric:tabular-nums;white-space:nowrap}
time{display:inline-flex;align-items:center;gap:6px;cursor:help;color:#586e8b;font-size:12px}
.offset{font-size:11px;line-height:16px;border-bottom:1px dotted currentColor}
time:hover,time:focus-visible{color:#3158d9}
.time-pair{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;line-height:1.7}
.time-pair span{color:#d1dbea}
</style>
