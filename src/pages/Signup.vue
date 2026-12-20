<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, ApiError, fieldErrors, message } from '../api'
import { useUi } from '../stores/ui'
import type { Region } from '../regions'
import FieldError from '../components/FieldError.vue'
import ChildFields from '../components/ChildFields.vue'
import ParentFields from '../components/ParentFields.vue'
import Submit from '../components/Submit.vue'
const parent = ref({ name: '', phone: '', region: null as Region | null })
const child = ref({ nickname: '', birthDate: '', commLevel: 0, interests: '' })
const email = ref(''),
  password = ref(''),
  pin = ref(''),
  confirm = ref(''),
  agreed = ref(false),
  busy = ref(false),
  error = ref(''),
  step = ref(1),
  fields = ref<Record<string, string>>({}),
  childFields = ref<Record<string, string>>({})
function showErrors(e: unknown) {
  const all = e instanceof ApiError && e.code === 'DUPLICATE_EMAIL' ? { email: e.message } : fieldErrors(e)
  fields.value = all
  childFields.value = Object.fromEntries(
    Object.entries(all)
      .filter(([k]) => k.startsWith('child.'))
      .map(([k, v]) => [k.slice(6), v]),
  )
  const steps = Object.keys(all).map((k) =>
    k.startsWith('child') ? 2 : ['pin', 'agreed'].includes(k) ? 3 : 1,
  )
  if (steps.length) step.value = Math.min(...steps)
  error.value = all.email === message(e) ? '' : message(e, false)
}
const router = useRouter(),
  ui = useUi()
async function submit() {
  error.value = ''
  if (step.value < 3) {
    step.value++
    return
  }
  if (busy.value) return
  if (pin.value !== confirm.value) {
    error.value = 'PIN이 일치하지 않아요.'
    return
  }
  busy.value = true
  fields.value = {}
  childFields.value = {}
  try {
    await api(
      '/members',
      'POST',
      {
        ...parent.value,
        child: child.value,
        email: email.value,
        password: password.value,
        pin: pin.value,
        agreed: agreed.value,
      },
      'public',
    )
    ui.notify('가입이 완료됐어요. 로그인해 주세요.')
    router.replace('/login')
  } catch (e) {
    showErrors(e)
  } finally {
    busy.value = false
  }
}
function previous() {
  step.value--
  error.value = ''
}
</script>
<template>
  <div class="center">
    <div class="panel">
      <div class="row">
        <RouterLink to="/login">← 로그인</RouterLink><span>{{ step }} / 3</span>
      </div>
      <h1>{{ ['보호자 정보', '아이 정보', '보호자 PIN 설정'][step - 1] }}</h1>
      <form @submit.prevent="submit" :key="step">
        <template v-if="step === 1"
          ><label
            >이메일<input required type="email" v-model.trim="email" maxlength="100" /><FieldError
              :text="fields.email" /></label
          ><label
            >비밀번호 (영문과 숫자 포함 8자 이상)<input
              v-model="password"
              type="password"
              autocomplete="new-password"
              required
              pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,}" /><FieldError :text="fields.password" /></label
          ><ParentFields v-model="parent" :errors="fields"
        /></template>
        <ChildFields v-else-if="step === 2" v-model="child" :errors="childFields" />
        <template v-else
          ><label
            >PIN 네 자리<input
              v-model="pin"
              required
              type="password"
              pattern="[0-9]{4}"
              maxlength="4"
              inputmode="numeric" /><FieldError :text="fields.pin" /></label
          ><label
            >PIN 확인<input
              v-model="confirm"
              required
              type="password"
              pattern="[0-9]{4}"
              maxlength="4"
              inputmode="numeric" /></label
          ><label class="choice"
            ><input type="checkbox" v-model="agreed" required />아이의 별명, 생년월일, 의사소통 수준과
            관심사를 연습에 활용하는 데 동의합니다.</label
          ><FieldError :text="fields.agreed"
        /></template>
        <Submit :busy="busy" :error="error">{{ step === 3 ? '가입하기' : '다음' }}</Submit><button
          type="button"
          v-if="step > 1"
          :disabled="busy"
          @click="previous"
        >
          이전
        </button>
      </form>
    </div>
  </div>
</template>
