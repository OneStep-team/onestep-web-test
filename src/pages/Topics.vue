<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { guardian, message } from '../api'
import { emotions, skills, type Summary, type TopicForm } from '../domain'
import { useUi } from '../stores/ui'
import Modal from '../components/Modal.vue'
import Submit from '../components/Submit.vue'
import Status from '../components/Status.vue'
const ui = useUi(),
  items = ref<Summary[]>([]),
  places = ref<{ placeId: number; name: string }[]>([])
const busy = ref(true),
  saving = ref(false),
  error = ref(''),
  warning = ref(''),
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
  id.value = key
  warning.value = ''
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
    editing.value = false
    await load()
  } catch (e) {
    warning.value = message(e)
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
  <Status :busy="busy" :error="error" :empty="!items.length ? '등록된 주제가 없어요.' : ''" @retry="load">
    <div class="columns">
      <button class="card topic" v-for="t in items" :key="t.topicId" @click="open(t.topicId)">
        <small>{{ t.isDefault ? '기본' : t.authorName || '우리 가족' }} · {{ t.placeName }}</small>
        <h2>{{ t.title }}</h2>
        {{ emotions[t.npcEmotion] }} · {{ t.targetSkill }}
      </button>
    </div></Status
  >
  <Modal
    v-if="editing"
    :title="!id ? '주제 추가' : editable ? '주제 수정' : '기본 주제'"
    @close="!saving && (editing = false)"
  >
    <form @submit.prevent="save('save')">
      <fieldset :disabled="!editable || saving">
        <label
          >장소<select v-model="form.placeId" required>
            <option v-for="p in places" :value="p.placeId" :key="p.placeId">{{ p.name }}</option>
          </select></label
        >
        <label
          >감정<select v-model="form.npcEmotion" required>
            <option v-for="(name, k) in emotions" :key="k" :value="k">{{ name }}</option>
          </select></label
        >
        <details v-if="editable">
          <summary>AI로 초안 채우기</summary>
          <textarea
            aria-label="연습할 상황"
            v-model.trim="prompt"
            placeholder="연습하고 싶은 상황을 적어 주세요"
          /><button type="button" :disabled="!prompt || !form.placeId" @click="save('draft')">
            초안 만들기
          </button>
        </details>
        <label>제목<input v-model.trim="form.title" required maxlength="100" /></label
        ><label
          >목표 기술<select v-model="form.targetSkill" required>
            <option disabled value="">선택</option>
            <option v-for="s in skills" :key="s">{{ s }}</option>
          </select></label
        >
        <label>상황<textarea v-model="form.situation" /></label
        ><label
          >난이도<select v-model="form.difficulty">
            <option :value="null">선택 안 함</option>
            <option v-for="n in 3" :value="n" :key="n">{{ n }}</option>
          </select></label
        >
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
          ><button v-if="id" type="button" @click="confirm = true">삭제</button></template
        ></template
      >
    </form></Modal
  >
</template>
