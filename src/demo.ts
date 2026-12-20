import { ApiError } from './api'
import type { TopicForm, Emotion } from './domain'
const places = [
  { placeId: 1, name: '놀이터', code: 'PLAYGROUND', npc: { name: '민수', modelKey: 'npc_minsu' } },
  { placeId: 2, name: '빵집', code: 'BAKERY', npc: { name: '지유', modelKey: 'npc_jiyu' } },
]
let topics = [
  { placeId: 1, title: '같이 그네를 타요', targetSkill: '차례 기다리기', npcEmotion: 'HAPPY' as Emotion },
  { placeId: 2, title: '초코빵이 다 팔렸어요', targetSkill: '위로하기', npcEmotion: 'SAD' as Emotion },
].map((t, i) => ({
  ...t,
  topicId: i + 1,
  difficulty: 1,
  situation: t.title,
  editable: false,
  isDefault: true,
  authorName: '한걸음',
})) as (TopicForm & { topicId: number; editable: boolean; isDefault: boolean; authorName: string })[]
let count = 2,
  checked = false,
  place = 1
function turn(turnNo: number) {
  const bakery = place === 2
  const lines = bakery
    ? ['내가 좋아하는 초코빵이 다 팔렸어.', '지금 내 기분이 어떨까?', '나한테 뭐라고 말해 줄래?']
    : ['나 오늘 혼자 그네를 탔어!', '지금 내 기분은 어떨까?', '다음에는 같이 타 볼래?']
  const answers = bakery
    ? ['초코빵이 먹고 싶었구나.', '슬플 것 같아.', '다음에 같이 사러 오자.']
    : ['혼자 타다니 멋지다!', '기쁠 것 같아!', '좋아, 차례대로 타자.']
  return {
    turnNo,
    npcLine: lines[turnNo - 1] || '나랑 더 이야기할래?',
    choices:
      turnNo === 4
        ? [
            { index: 0, text: '영상편지 보내기', closingChoice: 'VIDEO_LETTER' },
            { index: 1, text: '오늘은 여기까지', closingChoice: 'QUIT' },
          ]
        : [
            { index: 0, text: answers[turnNo - 1], emoji: '💬' },
            { index: 1, text: '잘 모르겠어', emoji: '💭' },
          ],
  }
}
export function respond(url: string, method: string, data: unknown) {
  const body = data as TopicForm & {
    pin: string
    choiceIndex: number
    turnNo: number
    choice: string
    topicId: number
  }
  if (url === '/profiles')
    return { guardian: { name: '보호자' }, children: [{ childId: 1, nickname: '하늘' }] }
  if (url === '/profiles/guardian') {
    if (body.pin !== '1234') throw new ApiError('체험용 PIN은 1234예요.')
    return { role: 'GUARDIAN', accessToken: 'demo-parent' }
  }
  if (url === '/game/places')
    return places.map((p) => ({ ...p, topics: topics.filter((t) => t.placeId === p.placeId) }))
  if (url === '/game/weather')
    return { weatherType: 'SUNNY', temperature: 22, regionName: null, isDefault: false }
  if (url === '/game/sessions') {
    place = body.placeId
    const t = topics.find((t) => t.topicId === body.topicId)!
    return {
      sessionId: 1,
      turn: turn(1),
      topicEmotion: t.npcEmotion,
      topicTitle: t.title,
      commLevel: 2,
      timings: { noResponseThresholdMs: 12000 },
    }
  }
  if (url.endsWith('/answers'))
    return body.choiceIndex
      ? { result: 'UNKNOWN', npcReaction: '괜찮아. 첫 번째 말을 같이 읽어 볼까?' }
      : {
          result: 'CORRECT',
          npcReaction: '내 얘기를 들어 줘서 고마워!',
          nextTurn: turn(body.turnNo + 1),
          transitionDelayMs: 900,
        }
  if (url.endsWith('/closing'))
    return {
      status: body.choice === 'QUIT' ? 'DONE' : 'READY',
      greetingText: '오늘의 마음을 나에게 들려줄래?',
      successText: '마음이 잘 전해졌어요.',
    }
  if (url.endsWith('/finish')) return { status: 'DONE' }
  if (url.endsWith('/video-letters'))
    return {
      finished: true,
      isSuccess: true,
      playEndingAnimation: true,
      npcReaction: '다음에 또 놀자!',
      feedbackAudios: [],
    }
  if (url === '/reports/weekly') return { total: 5, days: [1, 0, 2, 0, 1, 1, 0] }
  const report = {
    reportId: 1,
    status: 'DONE',
    topicTitle: topics[0].title,
    createdAt: '2026-12-17',
    startedAt: '2026-12-17',
  }
  if (url === '/reports') return [report]
  if (url === '/reports/1')
    return {
      ...report,
      summary: '친구의 기쁜 표정을 알아보고 함께 웃었어요.',
      detail: {
        parentStrengthSummary: '차례를 기다리며 친구에게 말을 건넸어요.',
        homeMissions: [
          { title: '장난감을 번갈아 써요', parentScriptExample: '다음은 누구 차례일까?', durationMinutes: 5 },
        ],
        nextSessionPlan: { recommendedEmotion: 'HAPPY', recommendedTargetSkill: '감정 공감' },
      },
    }
  if (url === '/alerts')
    return {
      uncheckedCount: checked ? 0 : 1,
      alerts: [
        {
          alertId: 1,
          category: '걱정 표현 예시',
          source: '짧은 대화',
          createdAt: '2026-12-17T11:00',
          isChecked: checked,
        },
      ],
    }
  if (url.endsWith('/check')) {
    checked = true
    return
  }
  if (url === '/places') return places
  if (url === '/topics/summarize')
    return { ...topics[0], title: '모래성을 함께 쌓아요', situation: '친구와 모래놀이를 하는 상황' }
  if (url === '/topics') {
    if (method === 'POST') {
      topics.push({ ...body, topicId: ++count, editable: true, isDefault: false, authorName: '보호자' })
      return
    }
    return topics.map((t) => ({ ...t, placeName: places.find((p) => p.placeId === t.placeId)?.name }))
  }
  if (url.startsWith('/topics/')) {
    const t = topics.find((t) => t.topicId === Number(url.split('/').pop()))!
    if (method === 'DELETE') {
      topics = topics.filter((x) => x !== t)
      return
    }
    if (method === 'PUT') Object.assign(t, body)
    return { ...t, place: places.find((p) => p.placeId === t.placeId) }
  }
  if (url === '/members/me' && method === 'GET')
    return {
      name: '보호자',
      email: 'demo@example.com',
      createdAt: '2026-12-01',
      region: null,
      child: { childId: 1, nickname: '하늘', birthDate: '2019-03-12', commLevel: 2 },
    }
  throw new ApiError('체험 모드에서는 지원하지 않는 기능이에요.')
}
