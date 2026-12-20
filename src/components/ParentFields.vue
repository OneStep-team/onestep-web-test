<script setup lang="ts">
import { regionGroups, type Region } from '../regions'
import FieldError from './FieldError.vue'
defineProps<{ errors?: Record<string, string> }>()
const parent = defineModel<{ name: string; phone: string; region: Region | null }>({
  required: true,
})
const listed = (name: string) => regionGroups.some((g) => g.regions.some((r) => r.name === name))
// 서버에 저장된 동네는 목록과 좌표가 조금 달라도 그대로 선택돼 보이도록 저장된 값을 쓴다.
const valueOf = (r: Region) => (parent.value.region?.name === r.name ? parent.value.region : r)
</script>
<template>
  <label
    >보호자 이름<input required v-model.trim="parent.name" maxlength="50" autocomplete="name" /><FieldError
      :text="errors?.name" /></label
  ><label
    >연락처 (선택)<input
      type="tel"
      maxlength="20"
      v-model.trim="parent.phone"
      autocomplete="tel" /><FieldError :text="errors?.phone"
  /></label>
  <label
    >동네 (선택)<select v-model="parent.region">
      <option :value="null">선택하지 않음</option>
      <option v-if="parent.region && !listed(parent.region.name)" :value="parent.region">
        {{ parent.region.name }}
      </option>
      <optgroup v-for="g in regionGroups" :key="g.group" :label="g.group">
        <option v-for="r in g.regions" :key="r.name" :value="valueOf(r)">{{ r.name }}</option>
      </optgroup></select
    ><small>마을 날씨에만 써요.</small
    ><FieldError
      :text="errors?.region || errors?.['region.name'] || errors?.['region.lat'] || errors?.['region.lon']"
  /></label>
</template>
