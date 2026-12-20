<script setup lang="ts">
import { onMounted, onUnmounted, ref, computed } from 'vue'
import { guardian, message } from '../api'
import { statusNames, type Report, type Alert } from '../domain'
import Status from '../components/Status.vue'
const reports = ref<Report[]>([]),
  weekly = ref({ total: 0, days: [] as number[] }),
  alerts = ref({ uncheckedCount: 0, alerts: [] as Alert[] })
const busy = ref(true),
  error = ref(''),
  saving = ref(false)
const state = ref(''),
  query = ref(''),
  unread = ref(false)
const visible = computed(() =>
  reports.value.filter(
    (r) => (!state.value || r.status === state.value) && r.topicTitle.includes(query.value.trim()),
  ),
)
const peak = computed(() => Math.max(1, ...weekly.value.days))
const visibleAlerts = computed(() => alerts.value.alerts.filter((a) => !unread.value || !a.isChecked))
function resetSearch() {
  query.value = ''
  state.value = ''
}
let revision = 0
let timer = 0,
  alive = true
async function load(quiet = false) {
  const request = ++revision
  if (!quiet) busy.value = true
  clearTimeout(timer)
  error.value = ''
  try {
    const [a, b, c] = await Promise.all([
      guardian<Report[]>('/reports'),
      guardian<typeof weekly.value>('/reports/weekly'),
      guardian<typeof alerts.value>('/alerts'),
    ])
    if (!alive || request !== revision) return
    reports.value = a
    weekly.value = b
    alerts.value = c
    if (alive && a.some((r) => r.status === 'GENERATING')) timer = window.setTimeout(() => load(true), 6000)
  } catch (e) {
    if (request === revision) error.value = message(e)
  } finally {
    if (request === revision) busy.value = false
  }
}
async function action(path: string, method: string) {
  if (saving.value) return
  saving.value = true
  try {
    await guardian(path, method)
    await load()
  } catch (e) {
    error.value = message(e)
  } finally {
    saving.value = false
  }
}
onMounted(() => load())
onUnmounted(() => {
  clearTimeout(timer)
  alive = false
})
</script>
<template>
  <div class="row">
    <h1>우리 아이 연습 기록</h1>
    <button class="soft" :disabled="busy || saving" @click="load()">↻ 새로고침</button>
  </div>
  <Status :busy="busy" :error="error" @retry="load()">
    <div class="columns">
      <section class="card week">
        <small>이번 주 연습</small>
        <h2>{{ weekly.total }}회</h2>
        <div class="chart">
          <div v-for="(n, i) in weekly.days" :key="i">
            {{ n }}<i :style="{ height: Math.max(4, (76 * n) / peak) + 'px', opacity: n ? 1 : 0.22 }"></i
            >{{ '월화수목금토일'[i] }}
          </div>
        </div>
      </section>
      <section class="card">
        <div class="row">
          <h2>
            안전 알림 <span class="count">{{ alerts.uncheckedCount }}</span>
          </h2>
          <button class="soft" :aria-pressed="unread" @click="unread = !unread">미확인만</button>
        </div>
        <p v-if="!visibleAlerts.length">{{ unread ? '모두 확인했어요.' : '도착한 알림이 없어요.' }}</p>
        <div v-for="a in visibleAlerts" :key="a.alertId" class="row item">
          <div>
            {{ a.category }} · {{ a.source }}<small>{{ a.createdAt?.replace('T', ' ').slice(0, 16) }}</small>
          </div>
          <button
            v-if="!a.isChecked"
            :disabled="saving"
            @click="action('/alerts/' + a.alertId + '/check', 'PATCH')"
          >
            확인</button
          ><span v-else>확인함</span>
        </div>
      </section>
    </div>
    <section class="card">
      <div class="row">
        <h2>연습 리포트</h2>
        <small>{{ visible.length }}건</small>
      </div>
      <div class="tools">
        <input
          type="search"
          placeholder="주제 이름으로 찾기"
          aria-label="리포트 검색"
          v-model="query"
        /><select aria-label="리포트 상태" v-model="state">
          <option value="">모든 상태</option>
          <option v-for="(text, k) in statusNames" :value="k" :key="k">{{ text }}</option>
        </select>
      </div>
      <p v-if="reports.length && !visible.length">
        조건에 맞는 기록이 없어요.
        <button @click="resetSearch">전체 보기</button>
      </p>
      <p v-if="!reports.length">아직 연습 기록이 없어요.</p>
      <div v-for="r in visible" :key="r.reportId" class="row item">
        <div>
          <strong>{{ r.topicTitle }}</strong><small
            >{{ r.createdAt?.replace('T', ' ').slice(0, 16) }}
            <span class="tag" :class="r.status">{{ statusNames[r.status] }}</span></small
          >
        </div>
        <RouterLink class="detail-link" v-if="r.status === 'DONE'" :to="'/guardian/reports/' + r.reportId"
          >자세히 보기 →</RouterLink
        >
        <button
          v-if="r.status === 'FAILED'"
          :disabled="saving"
          @click="action('/reports/' + r.reportId + '/regenerate', 'POST')"
        >
          다시 생성
        </button>
      </div>
    </section></Status
  >
</template>
