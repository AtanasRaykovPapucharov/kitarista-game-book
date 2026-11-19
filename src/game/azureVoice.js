/* =====================================================
   Kalina: the Bulgarian narrator, spoken by Azure Neural TTS.

   The browser never sees the key – it asks /api/tts for a piece of text and
   gets audio back. Every answer is kept, in memory for this visit and in the
   browser's own cache for the next one, because a chapter is read again by
   the same child and by every other child.

   When the endpoint is not configured (local work, or no key on Vercel) this
   module simply reports that it is unavailable and the narrator falls back to
   the browser's own voices, exactly as before.
===================================================== */
import { ref } from 'vue'
import { volume } from 'src/game/sound'

const ENDPOINT = '/api/tts'
const STORE = 'kitarista-voice-v1'

/** null = not asked yet, true/false = the answer from the server */
export const azureReady = ref(null)

let probe = null
export function checkAzure() {
  if (probe) return probe
  probe = fetch(`${ENDPOINT}?probe`)
    .then((r) => (r.ok ? r.json() : { available: false }))
    .then((d) => {
      azureReady.value = !!d.available
      return azureReady.value
    })
    .catch(() => {
      azureReady.value = false
      return false
    })
  return probe
}

/* ---------- keeping what has already been spoken ---------- */

const memory = new Map() // key → object URL, for this visit
const keyOf = (text, lang, rate) => `${lang}|${rate}|${text}`

async function fromCache(key) {
  try {
    const cache = await caches.open(STORE)
    const hit = await cache.match(new Request(`${ENDPOINT}#${encodeURIComponent(key)}`))
    return hit ? await hit.blob() : null
  } catch {
    return null // private mode, or no cache storage: not a problem
  }
}

async function toCache(key, blob) {
  try {
    const cache = await caches.open(STORE)
    await cache.put(
      new Request(`${ENDPOINT}#${encodeURIComponent(key)}`),
      new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } }),
    )
  } catch {
    /* nothing to do: the voice still works, it just asks again next time */
  }
}

/** The audio for one piece of text, from memory, from the cache, or new. */
async function audioFor(text, lang, rate) {
  const key = keyOf(text, lang, rate)
  if (memory.has(key)) return memory.get(key)

  let blob = await fromCache(key)
  if (!blob) {
    const answer = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang, rate }),
    })
    if (!answer.ok) throw new Error(`the voice answered ${answer.status}`)
    blob = await answer.blob()
    toCache(key, blob)
  }
  const url = URL.createObjectURL(blob)
  memory.set(key, url)
  return url
}

/* ---------- speaking ---------- */

let player = null

/** Stops whatever is being said, at once. */
export function stopAzure() {
  if (!player) return
  player.onended = null
  player.pause()
  player = null
}

/**
 * Says one piece of text and resolves when it is finished.
 * Rejects when the voice is unavailable, so the narrator can fall back.
 */
export async function sayAzure(text, lang, rate, { onStart } = {}) {
  const url = await audioFor(text, lang, rate)
  return new Promise((resolve, reject) => {
    stopAzure()
    const audio = new Audio(url)
    audio.volume = volume.value
    player = audio
    audio.onplay = () => onStart?.()
    audio.onended = () => {
      if (player === audio) player = null
      resolve()
    }
    audio.onerror = () => reject(new Error('the audio would not play'))
    audio.play().catch(reject)
  })
}

/** The volume slider moves while a paragraph is being read. */
export function setAzureVolume(value) {
  if (player) player.volume = Math.min(1, Math.max(0, value))
}
