import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from './stores/auth'
import { useGame } from './stores/game'
import { useUi } from './stores/ui'
export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', redirect: '/profiles' },
    { path: '/login', component: () => import('./pages/Login.vue'), meta: { public: true } },
    { path: '/signup', component: () => import('./pages/Signup.vue'), meta: { public: true } },
    { path: '/profiles', component: () => import('./pages/Profiles.vue') },
    { path: '/village', component: () => import('./pages/Village.vue'), meta: { child: true } },
    { path: '/chat', component: () => import('./pages/Chat.vue'), meta: { child: true } },
    { path: '/letter', component: () => import('./pages/Letter.vue'), meta: { child: true } },
    {
      path: '/guardian',
      meta: { guardian: true },
      component: () => import('./pages/Guardian.vue'),
      children: [
        { path: '', component: () => import('./pages/Dashboard.vue') },
        { path: 'reports/:id', component: () => import('./pages/Report.vue') },
        { path: 'topics', component: () => import('./pages/Topics.vue') },
        { path: 'account', component: () => import('./pages/Account.vue') },
      ],
    },
    { path: '/error', component: () => import('./pages/Error.vue'), meta: { public: true } },
    { path: '/:pathMatch(.*)*', component: () => import('./pages/Error.vue'), meta: { public: true } },
  ],
})
router.beforeEach((to) => {
  const path = to.path.toLowerCase().replace(/\/+$/, '') || '/'
  const auth = useAuth(),
    game = useGame()
  if (!to.meta.public && !auth.member) return '/login'
  if (auth.member && ['/login', '/signup'].includes(path)) return '/profiles'
  if (to.meta.guardian && !auth.guardian) return { path: '/profiles', query: { next: to.fullPath } }
  if (to.meta.child && !auth.childId) return '/profiles'
  if (!to.meta.guardian) auth.guardian = ''
  if (path === '/letter' && (!game.session || !game.closing)) return '/village'
  if (path === '/chat' && !game.session) {
    useUi().notify('마을에서 대화를 다시 시작해 주세요.')
    return '/village'
  }
  if (!['/chat', '/letter'].includes(path)) {
    game.session = null
    game.closing = null
  }
  if (!auth.member || path === '/profiles') game.$reset()
})
window.addEventListener('session-expired', () => {
  useUi().notify('로그인 시간이 끝났어요.')
  void router.replace('/login')
})
