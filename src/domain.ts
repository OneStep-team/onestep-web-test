export const emotions = {
  HAPPY: '😊 기쁨',
  SAD: '😢 슬픔',
  ANGRY: '😠 화남',
  SURPRISED: '😮 놀람',
  NEUTRAL: '😌 차분함',
}
export const colors = {
  HAPPY: '#ffeda4',
  SAD: '#d4eafa',
  ANGRY: '#ffd8cf',
  SURPRISED: '#ebdafa',
  NEUTRAL: '#e0f2cd',
}
export type Emotion = keyof typeof emotions
export const weatherNames = { SUNNY: '☀️ 맑음', CLOUDY: '☁️ 흐림', RAINY: '🌧️ 비', SNOWY: '❄️ 눈' }
export const skills = [
  '감정 공감',
  '위로하기',
  '함께 화내주기',
  '놀람 반응하기',
  '정중한 거절',
  '차례 기다리기',
]
export const levels = [
  '짧은 낱말로 말해요 · “같이!”',
  '짧은 문장을 말해요 · “같이 놀자.”',
  '이유도 말해요 · “재미있어서 같이 놀고 싶어.”',
]
export const regions = [
  { name: '서울 종로구', lat: 37.573, lon: 126.979 },
  { name: '부산 해운대구', lat: 35.163, lon: 129.164 },
  { name: '제주시', lat: 33.499, lon: 126.531 },
]
export const statusNames = { GENERATING: '생성 중', DONE: '완료', FAILED: '생성 실패' }
export interface Profile {
  guardian: { name: string }
  children: { childId: number; nickname: string }[]
}
export interface Topic {
  topicId: number
  title: string
  npcEmotion: Emotion
  isDefault: boolean
}
export interface Place {
  placeId: number
  code: string
  name: string
  npc: { name: string; modelKey: string }
  topics: Topic[]
}
export interface Weather {
  weatherType: keyof typeof weatherNames
  temperature: number | null
  regionName: string
}
export interface Choice {
  index: number
  text: string
  emoji: string
  closingChoice?: 'QUIT' | 'VIDEO_LETTER'
}
export interface Turn {
  turnNo: number
  npcLine: string
  choices: Choice[]
}
export interface Session {
  sessionId: number
  topicEmotion: Emotion
  topicTitle: string
  turn: Turn
  timings: { noResponseThresholdMs: number; dialogueTransitionDelayMs: number }
}
export interface AudioClip {
  audioBase64: string
  mimeType: string
  text: string
  kind: string
}
export interface Closing {
  status: string
  greetingText: string
  greetingAudioBase64: string
  audioMimeType: string
  speechHintText: string
  successText: string
}
export interface Answer {
  result: 'BLOCKED' | 'CORRECT' | 'RETRY' | 'UNKNOWN'
  npcReaction: string
  nextTurn?: Turn
  transitionDelayMs: number
  stabilizingMessage: string
}
export interface Feedback {
  attemptNo: number
  isSuccess: boolean
  isBlocked: boolean
  finished: boolean
  stabilizingMessage: string
  npcReaction: string
  expressionCoachingText: string
  feedbackAudios: AudioClip[]
  showModelAnswer: boolean
  modelAnswerExpressionGuide: string
  modelAnswerSpeech: string
}
export interface Member {
  email: string
  name: string
  phone: string
  region: (typeof regions)[number] | null
  createdAt: string
  child: { nickname: string; childId: number; birthDate: string; commLevel: number; interests: string }
}
export interface Summary extends Topic {
  placeName: string
  authorName: string
  targetSkill: string
}
export interface TopicForm {
  placeId: number
  title: string
  npcEmotion: Emotion
  situation: string
  targetSkill: string
  difficulty: number | null
}
export interface Report {
  reportId: number
  status: keyof typeof statusNames
  topicTitle: string
  createdAt: string
}
export interface Alert {
  alertId: number
  category: string
  source: string
  createdAt: string
  isChecked: boolean
}
export interface Detail extends Report {
  summary: string
  homeMission: string
  startedAt: string
  detail?: {
    sessionOverview: string
    parentStrengthSummary: string
    receptiveCognitiveAnalysis: string
    expressiveNonverbalAnalysis: string
    counselorClinicalImpression: string
    safetyObservation: string
    homeMissions: {
      title: string
      situationAndPrep: string
      parentScriptExample: string
      coachingTip: string
      durationMinutes: number
    }[]
    nextSessionPlan?: {
      recommendedEmotion: Emotion
      recommendedTargetSkill: string
      commLevelGuidance: string
      therapistFocusPoints: string
    }
  }
}
