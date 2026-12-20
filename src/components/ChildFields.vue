<script setup lang="ts">
import { levels } from '../domain'
import FieldError from './FieldError.vue'
defineProps<{ errors?: Record<string, string> }>()
const child = defineModel<{ nickname: string; birthDate: string; commLevel: number; interests: string }>({
  required: true,
})
const yesterday = new Date(Date.now() - 86400000 - new Date().getTimezoneOffset() * 60000)
  .toISOString()
  .slice(0, 10)
</script>
<template>
  <label
    >아이 별명<input v-model.trim="child.nickname" maxlength="50" required /><FieldError
      :text="errors?.nickname" /></label
  ><label
    >생년월일<input v-model="child.birthDate" type="date" :max="yesterday" required /><FieldError
      :text="errors?.birthDate" /></label
  ><label
    >좋아하는 것 (선택)<input v-model.trim="child.interests" maxlength="255" /><FieldError
      :text="errors?.interests"
  /></label>
  <fieldset>
    <legend>평소 어떻게 이야기하나요?</legend>
    <label class="choice" v-for="(item, i) in levels" :key="item"
      ><input type="radio" v-model="child.commLevel" :value="i + 1" required />{{ item }}</label
    ><FieldError :text="errors?.commLevel" />
  </fieldset>
</template>
