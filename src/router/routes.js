const routes = [
  // "coming soon" gate – stands alone, without the app's header and menu
  { path: '/access', name: 'access', component: () => import('@/pages/AccessPage.vue') },

  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      /* ---------- the game-book ---------- */
      { path: '', name: 'cover', component: () => import('@/pages/CoverPage.vue') },
      { path: 'rules', name: 'rules', component: () => import('@/pages/RulesPage.vue') },
      { path: 'author', name: 'author', component: () => import('@/pages/AuthorPage.vue') },
      { path: 'creators', name: 'creators', component: () => import('@/pages/CreatorsPage.vue') },
      { path: 'support', name: 'support', component: () => import('@/pages/SupportPage.vue') },
      { path: 'privacy', name: 'privacy', component: () => import('@/pages/PrivacyPage.vue') },
      // asked once per browser: a name and a form of address, no account
      {
        path: 'reader',
        name: 'reader',
        component: () => import('@/pages/ReaderPage.vue'),
        meta: { beforeReader: true },
      },
      {
        path: 'hero',
        name: 'hero',
        component: () => import('@/pages/CreateHeroPage.vue'),
        meta: { requiresReader: true },
      },
      {
        path: 'play',
        name: 'play',
        component: () => import('@/pages/PlayPage.vue'),
        meta: { requiresReader: true },
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('@/pages/ProfilePage.vue'),
        meta: { requiresReader: true },
      },

      /* ---------- the practice room (the original Kitarista tools) ---------- */
      { path: 'compas', name: 'compas', component: () => import('@/pages/IndexPage.vue') },
      {
        path: 'intervals',
        name: 'intervals',
        component: () => import('@/pages/GuitarIntervalsPage.vue'),
      },
      { path: 'scales', name: 'scales', component: () => import('@/pages/GuitarScalesPage.vue') },
      { path: 'chords', name: 'chords', component: () => import('@/pages/GuitarChordsPage.vue') },
      {
        path: 'flamenco',
        name: 'flamenco',
        component: () => import('@/pages/GuitarFlamencoPage.vue'),
      },
      { path: 'tuner', name: 'tuner', component: () => import('@/pages/GuitarTunerPage.vue') },
      { path: 'drums', name: 'drums', component: () => import('@/pages/DrumsPage.vue') },
      { path: 'bass', name: 'bass', component: () => import('@/pages/BassPage.vue') },
      { path: 'brass', name: 'brass', component: () => import('@/pages/BrassPage.vue') },
      { path: 'strings', name: 'strings', component: () => import('@/pages/StringsPage.vue') },
      { path: 'composer', name: 'composer', component: () => import('@/pages/ComposerPage.vue') },
      { path: 'coach', name: 'coach', component: () => import('@/pages/GuitarCoachPage.vue') },
      { path: 'about', name: 'about', component: () => import('@/pages/AboutPage.vue') },
      { path: 'notes', name: 'notes', component: () => import('@/pages/NotesSheetPage.vue') },
      { path: 'tones', name: 'tones', component: () => import('@/pages/GuitarTonesPage.vue') },
    ],
  },

  // Always leave this as last one,
  // but you can also remove it
  {
    path: '/:catchAll(.*)*',
    component: () => import('@/pages/ErrorNotFound.vue'),
  },
]

export default routes
