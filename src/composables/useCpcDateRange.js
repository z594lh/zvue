import { ref } from 'vue'

const CPC_DATE_KEY = 'cpc_date_range'

const zone = ref('UTC')
function yesterday() {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone:zone.value }).format(new Date())
  return new Date(Date.parse(today+'T00:00:00Z') - 86400000).toISOString().slice(0,10)
}
const getLast30Days = () => {
  const end = new Date(yesterday()+'T00:00:00Z')
  const start = new Date(end.getTime() - 29 * 86400000)
  const fmt = (d) => d.toISOString().split('T')[0]
  return { startDate: fmt(start), endDate: fmt(end) }
}

const loadDateRange = () => {
  const saved = sessionStorage.getItem(CPC_DATE_KEY)
  if (saved) {
    try {
      const parsed = JSON.parse(saved)
      if (parsed.startDate && parsed.endDate) {
        return { startDate: parsed.startDate, endDate: parsed.endDate }
      }
    } catch { /* noop */ }
  }
  return getLast30Days()
}

const startDate = ref('')
const endDate = ref('')
let initialized = false

const initDateRange = () => {
  if (initialized) return
  initialized = true
  const { startDate: s, endDate: e } = loadDateRange()
  startDate.value = s
  endDate.value = e
}

export function useCpcDateRange() {
  initDateRange()

  const setStartDate = (val) => {
    if (val && endDate.value && val > endDate.value) {
      endDate.value = val
    }
    startDate.value = val
    sessionStorage.setItem(CPC_DATE_KEY, JSON.stringify({ startDate: startDate.value, endDate: endDate.value }))
  }

  const setEndDate = (val) => {
    if (val && startDate.value && val < startDate.value) {
      startDate.value = val
    }
    endDate.value = val
    sessionStorage.setItem(CPC_DATE_KEY, JSON.stringify({ startDate: startDate.value, endDate: endDate.value }))
  }

  const resetDateRange = () => {
    const { startDate: s, endDate: e } = getLast30Days()
    startDate.value = s
    endDate.value = e
    sessionStorage.setItem(CPC_DATE_KEY, JSON.stringify({ startDate: s, endDate: e }))
  }

  function setZone(value) {
    zone.value = value || 'UTC'
    if (!sessionStorage.getItem(CPC_DATE_KEY)) resetDateRange()
  }

  return {
    zone, setZone, yesterday,
    startDate,
    endDate,
    setStartDate,
    setEndDate,
    resetDateRange
  }
}
