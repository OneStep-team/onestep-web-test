<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import { guardian, message } from '../api'
import { emotions, type Detail } from '../domain'
import Status from '../components/Status.vue'
const id = Number(useRoute().params.id)
const report = ref<Detail>(),
  error = ref(''),
  busy = ref(true)
const detail = computed(() => report.value?.detail)
const headings = {
  sessionOverview: '연습 개요',
  parentStrengthSummary: '잘한 점',
  receptiveCognitiveAnalysis: '이해와 인지',
  expressiveNonverbalAnalysis: '표현과 비언어',
  counselorClinicalImpression: '종합 소견',
  safetyObservation: '안전 관찰',
}
async function load() {
  busy.value = true
  error.value = ''
  try {
    report.value = await guardian<Detail>('/reports/' + id)
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
  }
}
function jump(id: string) {
  document.getElementById(id)?.focus()
}
onMounted(load)
</script>
<template>
  <RouterLink to="/guardian">← 연습 기록</RouterLink>
  <Status :busy="busy" :error="error" @retry="load"
    ><article v-if="report" class="card story">
      <small class="eyeline">연습 리포트</small>
      <h1>{{ report.topicTitle }}</h1>
      <small>{{ report.startedAt?.slice(0, 10) }}</small>
      <p class="overview">{{ report.summary }}</p>
      <div class="jump">
        <button @click="jump('missions')">가정 미션 ↓</button
        ><button v-if="detail?.nextSessionPlan" @click="jump('plan')">다음 연습 ↓</button>
      </div>
      <template v-for="(title, key) in headings" :key="key"
        ><section v-if="detail?.[key]">
          <h2>{{ title }}</h2>
          <p>{{ detail[key] }}</p>
        </section></template
      >
      <h2 tabindex="-1" id="missions">가정 미션</h2>
      <p v-if="!detail?.homeMissions?.length">{{ report.homeMission }}</p>
      <section class="mission" v-for="m in detail?.homeMissions" :key="m.title">
        <b>{{ m.title }}</b> <span v-if="m.durationMinutes" class="tag">{{ m.durationMinutes }}분</span>
        <p>{{ m.situationAndPrep }}</p>
        <blockquote v-if="m.parentScriptExample">{{ m.parentScriptExample }}</blockquote>
        <p>{{ m.coachingTip }}</p>
      </section>
      <section v-if="detail?.nextSessionPlan">
        <h2 tabindex="-1" id="plan">다음 연습</h2>
        {{ emotions[detail.nextSessionPlan.recommendedEmotion] }} ·
        {{ detail.nextSessionPlan.recommendedTargetSkill }}
        <p>
          {{ detail.nextSessionPlan.commLevelGuidance }} {{ detail.nextSessionPlan.therapistFocusPoints }}
        </p>
      </section>
    </article></Status
  >
</template>
