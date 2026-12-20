<script setup lang="ts">
import { onErrorCaptured } from 'vue'
import { useUi } from './stores/ui'
import { useAuth } from './stores/auth'
import { router } from './router'
const ui = useUi(),
  auth = useAuth()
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
