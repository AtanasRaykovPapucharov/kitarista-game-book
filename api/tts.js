/* =====================================================
   The narrator's voice, spoken by Azure Neural TTS.

   The key stays here, on the server: the browser only ever asks for a piece
   of text and gets back audio. Answers are cached hard, because the same
   paragraph is read again by every reader who opens that chapter.

   Set in Vercel → Project Settings → Environment Variables:
     AZURE_SPEECH_KEY     the key from the Speech resource
     AZURE_SPEECH_REGION  its region, e.g. westeurope
   Without them this endpoint answers 503 and the app reads with the
   browser's own voices, as it did before.
===================================================== */

const VOICES = {
  bg: 'bg-BG-KalinaNeural',
  en: 'en-GB-SoniaNeural',
}

const MAX_CHARS = 1200

/** Text is data, not markup: anything that could close a tag is escaped. */
const escapeXml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

export default async function handler(req, res) {
  const key = process.env.AZURE_SPEECH_KEY
  const region = process.env.AZURE_SPEECH_REGION

  if (req.method === 'GET' && req.query?.probe !== undefined) {
    // the app asks once whether this voice exists at all
    return res.status(200).json({ available: !!(key && region), voices: VOICES })
  }
  if (!key || !region) {
    return res.status(503).json({ error: 'no voice configured' })
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'post the text' })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body ?? {})
    const text = String(body.text ?? '').slice(0, MAX_CHARS)
    if (!text.trim()) return res.status(400).json({ error: 'nothing to say' })

    const lang = String(body.lang ?? 'bg')
      .toLowerCase()
      .startsWith('bg')
      ? 'bg'
      : 'en'
    const voice = VOICES[lang]
    // the reader's own speed, kept inside what still sounds human
    const rate = Math.min(1.4, Math.max(0.7, Number(body.rate) || 1))
    const percent = Math.round((rate - 1) * 100)

    const ssml =
      `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" ` +
      `xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${voice.slice(0, 5)}">` +
      `<voice name="${voice}">` +
      `<mstts:express-as style="narration-relaxed" styledegree="1">` +
      `<prosody rate="${percent >= 0 ? '+' : ''}${percent}%">${escapeXml(text)}</prosody>` +
      `</mstts:express-as></voice></speak>`

    const answer = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'kitarista',
      },
      body: ssml,
    })

    if (!answer.ok) {
      const detail = await answer.text()
      // a style the voice does not support is the usual cause: say it plainly
      return res.status(502).json({ error: 'the voice refused', detail: detail.slice(0, 300) })
    }

    const audio = Buffer.from(await answer.arrayBuffer())
    res.setHeader('Content-Type', 'audio/mpeg')
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    return res.status(200).send(audio)
  } catch (err) {
    return res.status(500).json({ error: String(err?.message ?? err) })
  }
}
