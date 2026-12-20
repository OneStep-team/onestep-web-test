<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
defineProps<{ title: string }>()
defineEmits(['close'])
const el = ref<HTMLDialogElement>()
onMounted(() => el.value?.showModal())
onBeforeUnmount(() => el.value?.close())
</script>
<template>
  <dialog ref="el" @cancel.prevent="$emit('close')" @keydown.stop :aria-label="title">
    <div class="row">
      <h2>{{ title }}</h2>
      <button class="icon" aria-label="닫기" @click="$emit('close')">×</button>
    </div>
    <slot />
  </dialog>
</template>
