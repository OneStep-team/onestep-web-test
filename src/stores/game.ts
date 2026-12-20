import { defineStore } from 'pinia'
import type { Place, Weather, Session, Closing } from '../domain'
export const useGame = defineStore('game', {
  state: () => ({
    position: null as { x: number; z: number; yaw: number; pitch: number; distance: number } | null,
    places: [] as Place[],
    weather: null as Weather | null,
    npc: '',
    session: null as Session | null,
    closing: null as Closing | null,
    muted: false,
  }),
})
