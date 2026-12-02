import { defineBoot } from '#q-app'

/* =====================================================
   Keeps the book on the device.

   Registered only in a real build and only where a service worker is
   allowed (https, or localhost while developing). In `quasar dev` it would
   fight the hot reload, so it stays out of the way there.

   A new version lands by itself: the worker asks the network for the page
   first and only falls back to its copy when there is nothing to ask. So
   nothing has to be announced – a book should not interrupt itself to say
   it has been reprinted.
===================================================== */
export default defineBoot(() => {
  // import.meta.env, not process.env: there is no `process` in a browser
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return

  const register = () =>
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // no offline copy this time; the book still works with a connection
    })

  // a boot file can run after the page has finished loading, and a listener
  // added then would never be called: ask the document, don't assume
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
})
