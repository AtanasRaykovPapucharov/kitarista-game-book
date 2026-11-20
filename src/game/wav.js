/* =====================================================
   A finished song, as a file.

   WAV rather than MP3: a browser can write it without a library, every
   program opens it, and nothing is lost on the way. A two-minute song is
   about twenty megabytes, which is why the composer keeps songs short.
===================================================== */

/** An AudioBuffer as a 16-bit WAV blob. */
export function toWav(buffer) {
  const channels = Math.min(2, buffer.numberOfChannels)
  const frames = buffer.length
  const rate = buffer.sampleRate
  const bytes = 44 + frames * channels * 2
  const view = new DataView(new ArrayBuffer(bytes))

  const text = (at, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i))
  }

  text(0, 'RIFF')
  view.setUint32(4, bytes - 8, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true) // the size of this block
  view.setUint16(20, 1, true) // plain PCM
  view.setUint16(22, channels, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * channels * 2, true) // bytes a second
  view.setUint16(32, channels * 2, true) // bytes a frame
  view.setUint16(34, 16, true) // bits a sample
  text(36, 'data')
  view.setUint32(40, frames * channels * 2, true)

  const data = []
  for (let c = 0; c < channels; c++) data.push(buffer.getChannelData(c))

  let at = 44
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      // anything past full scale is held at it, rather than wrapping round
      const v = Math.max(-1, Math.min(1, data[c][i]))
      view.setInt16(at, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      at += 2
    }
  }
  return new Blob([view], { type: 'audio/wav' })
}

/** Hands the file to the reader, under a name they will recognise. */
export function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
