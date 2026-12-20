<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { api, message, ApiError } from '../api'
import { useAuth } from '../stores/auth'
import Modal from './Modal.vue'
import Submit from './Submit.vue'
const props = defineProps<{ next?: string }>()
defineEmits(['close'])
const auth = useAuth(),
  router = useRouter()
const pin = ref(''),
  busy = ref(false),
  error = ref(''),
  left = ref(0)
let alive = true
const timer = setInterval(() => {
  if (left.value > 0 && !--left.value) error.value = ''
}, 1000)
onUnmounted(() => {
  alive = false
  clearInterval(timer)
})
async function verify() {
  if (busy.value || left.value) return
  busy.value = true
  error.value = ''
  try {
    const r = await api<{ accessToken: string; role: string }>('/profiles/guardian', 'POST', {
      pin: pin.value,
    })
    if (!alive || r.role !== 'GUARDIAN') return
    auth.guardian = r.accessToken
    const target = props.next && /^\/guardian(?:\/|$)/.test(props.next) ? props.next : '/guardian'
    await router.replace(target)
  } catch (e) {
    pin.value = ''
    error.value = message(e)
    if (e instanceof ApiError && !Array.isArray(e.result)) {
      if (e.code === 'PIN_MISMATCH' && e.result?.remainingCount != null)
        error.value += ' 남은 횟수 ' + e.result.remainingCount + '회'
      if (e.code === 'PIN_LOCKED')
        left.value = Math.min(
          60,
          Math.max(1, Math.ceil((Date.parse(e.result?.lockedUntil || '') - Date.now()) / 1000) || 60),
        )
    }
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <Modal title="보호자 인증" @close="$emit('close')"
    ><form @submit.prevent="verify">
      <label
        >PIN 네 자리<input
          required
          autofocus
          v-model="pin"
          maxlength="4"
          pattern="[0-9]{4}"
          type="password"
          inputmode="numeric"
          autocomplete="off"
          :disabled="!!left"
      /></label>
      <p v-if="left">{{ left }}초 후 다시 시도해 주세요.</p>
      <Submit :busy="busy || !!left" :error="error">확인</Submit>
    </form></Modal
  >
</template>
