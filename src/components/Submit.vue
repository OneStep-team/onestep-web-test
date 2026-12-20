<script setup lang="ts">
defineProps<{ busy: boolean; error?: string }>()
</script>
<template>
  <p v-if="error" role="alert" class="error">{{ error }}</p>
  <button class="primary" type="submit" :disabled="busy">
    {{ busy ? '처리 중…' : '' }}<slot v-if="!busy" />
  </button>
</template>
