<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { guardian, fieldErrors, message } from '../api'
import { emotions, skills, type Summary, type TopicForm } from '../domain'
import { useUi } from '../stores/ui'
import Modal from '../components/Modal.vue'

import Status from '../components/Status.vue'
import FieldError from '../components/FieldError.vue'
const ui = useUi(),
  items = ref<Summary[]>([]),
  places = ref<{ placeId: number; name: string }[]>([])
const busy = ref(true),
  saving = ref(false),
  error = ref(''),
  warning = ref(''),
  errors = ref<Record<string, string>>({}),
  editing = ref(false),
  editable = ref(false),
  confirm = ref(false),
  id = ref(0),
  prompt = ref('')
const blank = (): TopicForm => ({
  placeId: places.value[0]?.placeId || 0,
  title: '',
  npcEmotion: 'HAPPY',
  targetSkill: '',
  difficulty: null,
  situation: '',
})
const form = ref(blank())
const search = ref(''),
  place = ref(''),
  group = ref(''),
  draft = ref<TopicForm>()
function undoDraft() {
  if (draft.value) form.value = draft.value
  draft.value = undefined
}
function resetFilters() {
  search.value = ''
  place.value = ''
  group.value = ''
}
const shown = computed(() =>
  items.value.filter(
    (t) =>
      (!place.value || t.placeName === place.value) &&
      (!group.value || (t.isDefault ? 'base' : 'family') === group.value) &&
      [t.title, t.targetSkill, emotions[t.npcEmotion]].some((v) => v?.includes(search.value.trim())),
  ),
)
async function load() {
  busy.value = true
  error.value = ''
  try {
    ;[items.value, places.value] = await Promise.all([
      guardian<Summary[]>('/topics'),
      guardian<typeof places.value>('/places'),
    ])
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
onMounted(load)
async function open(key = 0) {
  draft.value = undefined
  id.value = key
  warning.value = ''
  errors.value = {}
  confirm.value = false
  prompt.value = ''
  editable.value = !key
  form.value = blank()
  if (key) {
    busy.value = true
    try {
      const t = await guardian<TopicForm & { place: { placeId: number }; editable: boolean }>(
        '/topics/' + key,
      )
      form.value = {
        title: t.title,
        placeId: t.place.placeId,
        npcEmotion: t.npcEmotion,
        situation: t.situation || '',
        difficulty: t.difficulty,
        targetSkill: t.targetSkill,
      }
      editable.value = t.editable
    } catch (e) {
      error.value = message(e)
      return
    } finally {
      busy.value = false
    }
  }
  editing.value = true
}
async function save(mode: 'draft' | 'delete' | 'save') {
  if (saving.value) return
  saving.value = true
  warning.value = ''
  errors.value = {}
  try {
    const path = '/topics' + (id.value ? '/' + id.value : '')
    if (mode === 'draft') {
      const d = await guardian<TopicForm & { blocked: boolean; stabilizingMessage: string }>(
        '/topics/summarize',
        'POST',
        {
          placeId: form.value.placeId,
          rawGuardianPrompt: prompt.value,
          preferredEmotion: form.value.npcEmotion,
        },
      )
      if (d.blocked) {
        warning.value = d.stabilizingMessage || '다른 상황을 적어 주세요.'
        return
      }
      draft.value = { ...form.value }
      form.value = {
        placeId: form.value.placeId,
        title: d.title,
        npcEmotion: d.npcEmotion,
        situation: d.situation,
        targetSkill: d.targetSkill,
        difficulty: d.difficulty,
      }
      return
    }
    if (mode === 'delete') await guardian(path, 'DELETE')
    else await guardian(path, id.value ? 'PUT' : 'POST', form.value)
    ui.notify(mode === 'delete' ? '주제를 삭제했어요.' : '주제를 저장했어요.')
    if (mode === 'save') resetFilters()
    editing.value = false
    await load()
  } catch (e) {
    errors.value = fieldErrors(e)
    warning.value = message(e, false)
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <div class="row">
    <h1>연습 주제</h1>
    <button class="primary" :disabled="busy" @click="open()">주제 추가</button>
  </div>
  <div class="tools catalog">
    <input
      v-model="search"
      type="search"
      aria-label="주제 검색"
      placeholder="주제, 감정, 목표 기술 검색"
    /><select v-model="place" aria-label="장소 필터">
      <option value="">모든 장소</option>
      <option v-for="p in places" :key="p.placeId">{{ p.name }}</option></select
    ><select v-model="group" aria-label="주제 유형">
      <option value="">모든 주제</option>
      <option value="base">기본</option>
      <option value="family">우리 가족</option>
    </select>
  </div>
  <Status :busy="busy" :error="error" :empty="!items.length ? '등록된 주제가 없어요.' : ''" @retry="load">
    <div class="row">
      <p>총 {{ shown.length }}개</p>
      <button class="soft" v-if="search || place || group" @click="resetFilters">조건 지우기</button>
    </div>
    <p v-if="!shown.length">조건에 맞는 주제가 없어요.</p>
    <div class="columns">
      <button class="card topic" v-for="t in shown" :key="t.topicId" @click="open(t.topicId)">
        <div class="row">
          <small>{{ t.placeName }}</small><span class="tag" :class="{ own: !t.isDefault }">{{
            t.isDefault ? '기본' : '우리 가족'
          }}</span>
        </div>
        <h2>{{ t.title }}</h2>
        <span>{{ emotions[t.npcEmotion] }} · {{ t.targetSkill }}</span>
      </button>
    </div></Status
  >
  <Modal
    v-if="editing"
    :title="!id ? '주제 추가' : editable ? '주제 수정' : '기본 주제'"
    @close="!saving && (editing = false)"
  >
    <form @submit.prevent="!confirm && editable && save('save')">
      <small v-if="!editable">기본 주제는 읽기 전용이에요.</small>
      <button type="button" v-if="draft" :disabled="saving" @click="undoDraft">
        초안 적용 전으로 되돌리기
      </button>
      <fieldset :disabled="!editable || saving || confirm">
        <label
          >장소<select v-model="form.placeId" required>
            <option v-for="p in places" :value="p.placeId" :key="p.placeId">{{ p.name }}</option></select
          ><FieldError :text="errors.placeId"
        /></label>
        <label
          >감정<select v-model="form.npcEmotion" required>
            <option v-for="(name, k) in emotions" :key="k" :value="k">{{ name }}</option></select
          ><FieldError :text="errors.npcEmotion"
        /></label>
        <details v-if="editable">
          <summary>AI로 초안 채우기</summary>
          <textarea
            maxlength="1000"
            aria-label="연습할 상황"
            v-model.trim="prompt"
            placeholder="연습하고 싶은 상황을 적어 주세요"
          /><FieldError :text="errors.rawGuardianPrompt" /><button
            type="button"
            :disabled="!prompt || !form.placeId"
            @click="save('draft')"
          >
            초안 만들기
          </button>
        </details>
        <label
          >제목<input v-model.trim="form.title" required maxlength="100" /><FieldError
            :text="errors.title" /></label
        ><label
          >목표 기술<select v-model="form.targetSkill" required>
            <option disabled value="">선택</option>
            <option v-if="form.targetSkill && !skills.includes(form.targetSkill)">
              {{ form.targetSkill }}
            </option>
            <option v-for="s in skills" :key="s">{{ s }}</option></select
          ><FieldError :text="errors.targetSkill"
        /></label>
        <label>상황<textarea v-model="form.situation" /><FieldError :text="errors.situation" /></label
        ><label
          >난이도<select v-model="form.difficulty">
            <option :value="null">선택 안 함</option>
            <option v-for="n in 3" :value="n" :key="n">{{ n }}</option></select
          ><FieldError :text="errors.difficulty"
        /></label>
      </fieldset>
      <template v-if="editable"
        ><p class="error" v-if="warning">{{ warning }}</p>
        <template v-if="confirm"
          ><strong>이 주제를 삭제할까요?</strong
          ><button type="button" @click="save('delete')" :disabled="saving">삭제 확인</button
          ><button type="button" @click="confirm = false">취소</button></template
        >
        <template v-else
          ><button
            type="submit"
            class="primary"
            :disabled="saving || !form.placeId || !form.title || !form.npcEmotion || !form.targetSkill"
          >
            {{ saving ? '처리 중…' : '저장' }}</button
          ><button v-if="id" type="button" @click="confirm = true" class="danger" :disabled="saving">
            삭제
          </button></template
        ></template
      >
    </form></Modal
  >
</template>
