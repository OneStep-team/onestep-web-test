<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuth } from '../stores/auth'
import '../guardian.css'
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
  <div class="family">
    <div class="dashboard">
      <header class="row">
        <div class="brandline"><Brand /><small>보호자 공간</small></div>
        <div>
          <button @click="exit()">아이 화면으로</button> <button @click="exit(true)">로그아웃</button>
        </div>
      </header>
      <nav aria-label="보호자 메뉴">
        <RouterLink to="/guardian" :class="{ current: $route.path.includes('/reports/') }"
          >연습 기록</RouterLink
        ><RouterLink to="/guardian/topics">연습 주제</RouterLink
        ><RouterLink to="/guardian/account">내 정보</RouterLink>
      </nav>
      <RouterView :key="$route.fullPath" />
    </div>
  </div>
</template>
