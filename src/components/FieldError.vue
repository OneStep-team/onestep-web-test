<script setup lang="ts">
defineProps<{ text?: string }>()
</script>
<template>
  <small v-if="text" class="error field" role="alert">{{ text }}</small>
</template>
