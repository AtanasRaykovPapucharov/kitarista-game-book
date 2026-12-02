import { defineRouter } from '#q-app'
import {
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
  createWebHistory,
} from 'vue-router'

import routes from './routes.js'
import { useReaderStore } from 'src/stores/reader-store'
import { unlocked } from 'src/services/access'

/*
 * If not building with SSR mode, you can
 * directly export the Router instantiation;
 *
 * The function below can be async too; either use
 * async/await or return a Promise which resolves
 * with the Router instance.
 */

export default defineRouter(({ store }) => {
  const createHistory = import.meta.env.QUASAR_SERVER
    ? createMemoryHistory
    : import.meta.env.QUASAR_VUE_ROUTER_MODE === 'history'
      ? createWebHistory
      : createWebHashHistory

  const Router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,

    // Leave this as is and make changes in quasar.conf.js instead!
    // quasar.conf.js -> build -> vueRouterMode
    // quasar.conf.js -> build -> publicPath
    history: createHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE),
  })

  // The book needs to know who is reading; once it does, there is nothing
  // left to ask, so the "who are you" page steps aside.
  Router.beforeEach((to) => {
    // the access gate comes first: nothing is reachable until the code is entered
    if (!unlocked.value) {
      return to.name === 'access' ? true : { name: 'access', query: { redirect: to.fullPath } }
    }
    if (to.name === 'access') return { name: 'cover' }

    const reader = useReaderStore(store)
    if (to.meta.requiresReader && !reader.known) {
      return { name: 'reader', query: { redirect: to.fullPath } }
    }
    if (to.meta.beforeReader && reader.known) return { name: 'cover' }
    return true
  })

  return Router
})
