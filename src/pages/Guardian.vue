<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuth } from '../stores/auth'
import Brand from '../components/Brand.vue'
const auth = useAuth(),
  router = useRouter()
function exit(logout = false) {
  auth.guardian = ''
  if (logout) auth.logout()
  router.replace(logout ? '/login' : '/profiles')
}
</script>
<template>
  <div class="dashboard">
    <header class="row">
      <Brand />
      <div><button @click="exit()">아이 화면으로</button> <button @click="exit(true)">로그아웃</button></div>
    </header>
    <nav>
      <RouterLink to="/guardian">연습 기록</RouterLink><RouterLink to="/guardian/topics">연습 주제</RouterLink
      ><RouterLink to="/guardian/account">내 정보</RouterLink>
    </nav>
    <RouterView :key="$route.fullPath" />
  </div>
</template>
