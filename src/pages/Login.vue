<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, message, ApiError } from '../api'
import { useAuth } from '../stores/auth'
import Brand from '../components/Brand.vue'
import Submit from '../components/Submit.vue'
const email = ref(''),
  password = ref(''),
  busy = ref(false),
  error = ref(''),
  show = ref(false)
const auth = useAuth(),
  router = useRouter(),
  dev = import.meta.env.DEV
async function login() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await api<{ accessToken: string; role: string }>(
      '/auth/login',
      'POST',
      { email: email.value, password: password.value },
      'public',
    )
    if (result.role !== 'MEMBER' || !result.accessToken) throw new ApiError('회원 정보를 확인해 주세요.')
    auth.login(result.accessToken)
    await router.replace('/profiles')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
function demo() {
  auth.login('demo', true)
  router.replace('/profiles')
}
</script>
<template>
  <div class="login">
    <section class="scene">
      <Brand />
      <div>
        <span class="eyebrow">마음 연습 마을</span>
        <h1>오늘은 어떤 마음을<br />나눠 볼까요?</h1>
        <p>친구의 표정을 읽고, 내 마음을 말로 전해요.</p>
      </div>
    </section>
    <section class="formside">
      <Brand />
      <div>
        <h2>로그인</h2>
        <p>보호자 계정으로 시작해 주세요.</p>
        <form @submit.prevent="login">
          <label
            >이메일<input
              v-model.trim="email"
              required
              type="email"
              placeholder="name@example.com"
              autocomplete="username"
          /></label>
          <label
            >비밀번호<span class="secret"
              ><input
                v-model="password"
                required
                :type="show ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="비밀번호를 입력해 주세요" /><button
                type="button"
                :aria-label="show ? '비밀번호 숨기기' : '비밀번호 보기'"
                @click="show = !show"
              >
                <svg viewBox="0 0 24 24" width="21" fill="none" stroke="currentColor" stroke-width="1.7">
                  <path d="M2 12Q12-3 22 12Q12 27 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                  <path v-if="show" d="M3 3L21 21" />
                </svg></button></span
          ></label>
          <Submit :busy="busy" :error="error">로그인</Submit>
        </form>
        <p class="signup">처음 오셨나요? <RouterLink to="/signup">회원가입</RouterLink></p>
        <button class="preview" v-if="dev" :disabled="busy" @click="demo">
          체험 계정으로 둘러보기 <span>→</span>
        </button>
      </div>
    </section>
  </div>
</template>
