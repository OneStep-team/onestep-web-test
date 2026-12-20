<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { guardian, message } from '../api'
import { statusNames, type Report, type Alert } from '../domain'
import Status from '../components/Status.vue'
const reports = ref<Report[]>([]),
  weekly = ref({ total: 0, days: [] as number[] }),
  alerts = ref({ uncheckedCount: 0, alerts: [] as Alert[] })
const busy = ref(true),
  error = ref(''),
  saving = ref(false)
let timer = 0,
  alive = true
async function load() {
  clearTimeout(timer)
  error.value = ''
  try {
    const [a, b, c] = await Promise.all([
      guardian<Report[]>('/reports'),
      guardian<typeof weekly.value>('/reports/weekly'),
      guardian<typeof alerts.value>('/alerts'),
    ])
    reports.value = a
    weekly.value = b
    alerts.value = c
    if (alive && a.some((r) => r.status === 'GENERATING')) timer = window.setTimeout(load, 6000)
  } catch (e) {
    error.value = message(e)
  } finally {
    busy.value = false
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
onMounted(load)
onUnmounted(() => {
  clearTimeout(timer)
  alive = false
})
</script>
<template>
  <h1>우리 아이 연습 기록</h1>
  <Status :busy="busy" :error="error" @retry="load">
    <div class="columns">
      <section class="card">
        <h2>이번 주 {{ weekly.total }}회</h2>
        <div class="chart">
          <div v-for="(n, i) in weekly.days" :key="i">
            {{ n }}<i :style="{ height: Math.max(3, (100 * n) / Math.max(1, ...weekly.days)) + 'px' }"></i
            >{{ '월화수목금토일'[i] }}
          </div>
        </div>
      </section>
      <section class="card">
        <h2>안전 알림 · 미확인 {{ alerts.uncheckedCount }}</h2>
        <p v-if="!alerts.alerts.length">도착한 알림이 없어요.</p>
        <div v-for="a in alerts.alerts" :key="a.alertId" class="row item">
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
      <h2>연습 리포트</h2>
      <p v-if="!reports.length">아직 연습 기록이 없어요.</p>
      <div v-for="r in reports" :key="r.reportId" class="row item">
        <div>
          {{ r.topicTitle }}<small>{{ r.createdAt?.slice(0, 10) }} · {{ statusNames[r.status] }}</small>
        </div>
        <RouterLink v-if="r.status === 'DONE'" :to="'/guardian/reports/' + r.reportId"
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
