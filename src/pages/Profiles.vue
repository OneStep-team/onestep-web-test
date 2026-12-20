<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { api, message } from '../api'
import { useAuth } from '../stores/auth'
import type { Profile } from '../domain'
import Pin from '../components/Pin.vue'
import Brand from '../components/Brand.vue'
import Status from '../components/Status.vue'
const auth = useAuth(),
  router = useRouter(),
  route = useRoute()
const busy = ref(true),
  error = ref(''),
  pin = ref(false),
  next = String(route.query.next || '')
async function load() {
  busy.value = true
  error.value = ''
  try {
    auth.profile = await api<Profile>('/profiles')
    pin.value = !!next
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
onMounted(load)
function logout() {
  auth.logout()
  router.replace('/login')
}
function enter(id: number) {
  auth.child(id)
  router.replace('/village')
}
</script>
<template>
  <div class="center">
    <section class="panel profiles">
      <div class="row"><Brand /><button @click="logout">로그아웃</button></div>
      <h1>누구와 함께할까요?</h1>
      <Status :busy="busy" :error="error" @retry="load"
        ><div class="tiles">
          <button v-for="c in auth.profile?.children" :key="c.childId" @click="enter(c.childId)">
            <strong>🌱</strong>{{ c.nickname }}<small>마을에서 놀기</small>
          </button>
          <button @click="pin = true">
            <strong>🌳</strong>{{ auth.profile?.guardian.name }}<small>보호자 공간</small>
          </button>
        </div>
        <p v-if="auth.demo">체험용 보호자 PIN은 1234예요.</p></Status
      ><Pin v-if="pin" :next="next" @close="pin = false" />
    </section>
  </div>
</template>
