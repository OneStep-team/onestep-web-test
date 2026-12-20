<script setup lang="ts">
import { regions } from '../domain'
const parent = defineModel<{ name: string; phone: string; region: (typeof regions)[number] | null }>({
  required: true,
})
</script>
<template>
  <label>보호자 이름<input required v-model.trim="parent.name" maxlength="50" autocomplete="name" /></label
  ><label
    >연락처 (선택)<input type="tel" maxlength="20" v-model.trim="parent.phone" autocomplete="tel"
  /></label>
  <label
    >동네 (선택)<select v-model="parent.region">
      <option :value="null">선택하지 않음</option>
      <option
        v-if="parent.region && !regions.some((r) => r.name === parent.region?.name)"
        :value="parent.region"
      >
        {{ parent.region.name }}
      </option>
      <option v-for="r in regions" :key="r.name" :value="r">{{ r.name }}</option>
    </select></label
  >
</template>
