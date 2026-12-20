<script setup lang="ts">
import { nextTick, onErrorCaptured } from 'vue'
import { useUi } from './stores/ui'
import { useAuth } from './stores/auth'
import { router } from './router'
document.getElementById('app')?.setAttribute('tabindex', '-1')
const ui = useUi(),
  auth = useAuth()
router.afterEach(async (to, from, failure) => {
  if (failure || to.path === from.path) return
  const titles: Record<string, string> = {
    '/login': '로그인',
    '/signup': '회원가입',
    '/profiles': '프로필 선택',
    '/village': '마을',
    '/chat': '친구와 대화',
    '/letter': '영상편지',
    '/guardian': '연습 기록',
    '/guardian/topics': '연습 주제',
    '/guardian/account': '내 정보',
  }
  document.title =
    (titles[to.path] || (to.path.startsWith('/guardian/reports/') ? '연습 리포트' : '페이지 안내')) +
    ' · 한걸음'
  await nextTick()
  if (!document.querySelector('dialog[open]')) document.getElementById('app')?.focus({ preventScroll: true })
})
onErrorCaptured(() => {
  void router.replace('/error')
  return false
})
</script>
<template>
  <RouterView />
  <div class="toast" role="status" v-if="ui.toast">{{ ui.toast }}</div>
  <small v-if="auth.demo" class="demo">체험 모드</small>
</template>
