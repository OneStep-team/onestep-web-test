import { defineStore } from 'pinia'
import type { Profile } from '../domain'
export const useAuth = defineStore('auth', {
  state: () => ({
    member: sessionStorage.getItem('one.member') || '',
    guardian: '',
    childId: Number(sessionStorage.getItem('one.child')) || 0,
    profile: null as Profile | null,
    demo: false,
  }),
  actions: {
    login(token: string, demo = false) {
      this.logout()
      this.member = token
      this.demo = demo
      if (!demo) sessionStorage.setItem('one.member', token)
    },
    child(id: number) {
      this.guardian = ''
      this.childId = id
      if (!this.demo) sessionStorage.setItem('one.child', String(id))
    },
    logout() {
      this.$reset()
      this.member = ''
      this.childId = 0
      sessionStorage.removeItem('one.member')
      sessionStorage.removeItem('one.child')
    },
  },
})
