import { defineStore } from 'pinia'
import { ref } from 'vue'
export const useUi = defineStore('ui', () => {
  const toast = ref('')
  let timer = 0
  function notify(text: string) {
    toast.value = text
    clearTimeout(timer)
    timer = window.setTimeout(() => (toast.value = ''), 3500)
  }
  return { toast, notify }
})
