import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import type { Emotion } from '../../src/domain'
type Metrics = Record<string, unknown>
export interface Frame {
  faceDetected: boolean
  noFaceAlert?: boolean
  detectedEmotion?: Emotion
  isLookingAtNpc: boolean
  isExpressionOk?: boolean
  expressionCue?: string
}
type Payload = { metrics: Metrics; audioBlob: Blob | null }
export function preloadFaceLandmarker(options?: {
  wasmPath?: string
  modelAssetPath?: string
}): Promise<FaceLandmarker>
export function useVideoLetterAi(): {
  startHandsFreeSession(options: {
    stopOnSilence?: boolean
    videoElement: HTMLVideoElement
    audioStream: MediaStream
    landmarker: FaceLandmarker
    npcSide: 'LEFT' | 'RIGHT'
    targetEmotion: Emotion
    commLevel: number
    onVolume: (v: number) => void
    onFrame: (data: Frame) => void
    onAutoSpeechEnded: (data: Payload) => void
    onSpeechStarted: () => void
    onNoResponse: (data: Metrics) => void
  }): Promise<void>
  setNpcSpeaking(value: boolean): void
  submitNow(): Promise<Payload>
  stopByUser(): Promise<Payload>
}
