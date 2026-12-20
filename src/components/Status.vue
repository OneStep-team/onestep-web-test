<script setup lang="ts">
defineProps<{ busy?: boolean; error?: string; empty?: string }>()
defineEmits(['retry'])
</script>
<template>
  <p v-if="busy" role="status">불러오는 중…</p>
  <div v-else-if="error" role="alert" class="error">
    {{ error }} <button class="soft" @click="$emit('retry')">다시 시도</button>
  </div>
  <p v-else-if="empty">{{ empty }}</p>
  <slot v-else />
</template>
