<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { guardian, ApiError, fieldErrors, message } from '../api'
import type { Member } from '../domain'
import { useAuth } from '../stores/auth'
import { useUi } from '../stores/ui'
import ParentFields from '../components/ParentFields.vue'
import ChildFields from '../components/ChildFields.vue'
import Submit from '../components/Submit.vue'
import Status from '../components/Status.vue'
import FieldError from '../components/FieldError.vue'
const router = useRouter(),
  auth = useAuth(),
  ui = useUi()
const me = ref<Member>(),
  busy = ref(true),
  error = ref(''),
  saving = ref(false),
  notice = ref('')
const verify = ref(''),
  withdrawal = ref(false)
const password = ref(''),
  next = ref(''),
  mode = ref('password'),
  consent = ref(false)
const errors = ref<{ form: string; fields: Record<string, string> }>({ form: '', fields: {} })
const errorsOf = (form: string) => (errors.value.form === form ? errors.value.fields : {})
async function load() {
  busy.value = true
  error.value = ''
  try {
    me.value = await guardian<Member>('/members/me')
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
onMounted(load)
async function save(key: string) {
  if (saving.value || !me.value || (withdrawal.value && key !== 'withdraw')) return
  if (auth.demo) {
    ui.notify('체험 계정에서는 회원 정보를 변경할 수 없어요.')
    return
  }
  if ((key === 'pin' || key === 'password') && next.value !== verify.value) {
    notice.value = '새 값과 확인 입력이 일치하지 않아요.'
    return
  }
  if (key === 'withdraw' && !withdrawal.value) {
    withdrawal.value = true
    return
  }
  saving.value = true
  notice.value = ''
  errors.value = { form: '', fields: {} }
  const { name, region, phone, child } = me.value
  try {
    const path = '/members/me'
    if (key === 'parent') await guardian(path, 'PUT', { name, phone, region })
    else if (key === 'child') {
      const { nickname, birthDate, commLevel, interests } = child
      await guardian(path + '/children/' + child.childId, 'PUT', {
        nickname,
        birthDate,
        commLevel,
        interests,
      })
    } else if (key === 'withdraw') {
      if (!consent.value) return
      await guardian(path, 'DELETE', { password: password.value })
      auth.logout()
      router.replace('/login')
    } else
      await guardian(path + '/' + key, 'PATCH', {
        currentPassword: password.value,
        [key === 'pin' ? 'newPin' : 'newPassword']: next.value,
      })
    password.value = ''
    next.value = ''
    verify.value = ''
    ui.notify('변경을 완료했어요.')
  } catch (e) {
    const wrong = e instanceof ApiError && e.code === 'PASSWORD_MISMATCH'
    const fields = wrong ? { currentPassword: message(e) } : fieldErrors(e)
    const form = ['parent', 'child'].includes(key) ? key : 'security'
    errors.value = { form, fields }
    const text = message(e, !Object.keys(fields).length)
    if (form === 'security') notice.value = wrong ? '' : text
    ui.notify(text)
  } finally {
    saving.value = false
    withdrawal.value = false
  }
}
function clearFields() {
  next.value = ''
  password.value = ''
  consent.value = false
  verify.value = ''
  notice.value = ''
  errors.value = { form: '', fields: {} }
  withdrawal.value = false
}
</script>
<template>
  <h1>내 정보</h1>
  <Status :busy="busy" :error="error" @retry="load"
    ><template v-if="me"
      ><p v-if="auth.demo">체험용 예시 정보입니다. 개인정보는 입력하지 마세요.</p>
      <div class="columns">
        <form class="card" @submit.prevent="save('parent')">
          <h2>보호자 정보</h2>
          <small>{{ me.email }} · 가입일 {{ me.createdAt.slice(0, 10) }}</small
          ><ParentFields v-model="me" :errors="errorsOf('parent')" /><Submit :busy="saving || withdrawal"
            >보호자 정보 저장</Submit
          >
        </form>
        <form class="card" @submit.prevent="save('child')">
          <h2>아이 정보</h2>
          <ChildFields v-model="me.child" :errors="errorsOf('child')" /><Submit :busy="saving || withdrawal"
            >아이 정보 저장</Submit
          >
        </form>
      </div>
      <form class="card security" v-if="!auth.demo" @submit.prevent="save(mode)">
        <h2>계정 관리</h2>
        <fieldset :disabled="saving || withdrawal">
          <select v-model="mode" aria-label="계정 관리 항목" @change="clearFields">
            <option value="password">비밀번호 변경</option>
            <option value="pin">PIN 변경</option>
            <option value="withdraw">회원 탈퇴</option>
          </select>
          <label
            >현재 비밀번호<input
              required
              type="password"
              v-model="password"
              autocomplete="current-password" /><FieldError
              :text="errorsOf('security').currentPassword || errorsOf('security').password" /></label
          ><label v-if="mode === 'withdraw'" class="choice"
            ><input required type="checkbox" v-model="consent" />탈퇴 후 같은 이메일로 재가입할 수 없음을
            확인했습니다.</label
          >
          <label v-else
            >{{ mode === 'pin' ? '새 PIN 네 자리' : '새 비밀번호 (영문과 숫자 포함 8자 이상)'
            }}<input
              required
              type="password"
              :pattern="mode === 'pin' ? '[0-9]{4}' : '(?=.*[A-Za-z])(?=.*[0-9]).{8,}'"
              v-model="next"
              autocomplete="new-password" /><FieldError
              :text="errorsOf('security').newPin || errorsOf('security').newPassword"
          /></label>
          <label v-if="mode !== 'withdraw'"
            >{{ mode === 'pin' ? '새 PIN 확인' : '새 비밀번호 확인'
            }}<input type="password" autocomplete="new-password" required v-model="verify"
          /></label>
        </fieldset>
        <template v-if="withdrawal"
          ><p class="error">정말 탈퇴할까요? 같은 이메일로 다시 가입할 수 없어요.</p>
          <button type="button" :disabled="saving" @click="clearFields">취소</button></template
        >
        <Submit :busy="saving" :error="notice">{{
          mode === 'withdraw' ? (withdrawal ? '탈퇴 확정' : '탈퇴 전 확인') : '변경하기'
        }}</Submit>
      </form></template
    ></Status
  >
</template>
