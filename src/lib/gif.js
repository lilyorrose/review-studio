// 올린 동영상을 블로그에 바로 붙일 수 있는 움짤(GIF)로 바꾼다.
//
// 왜 이 파일이 있나
//  1) 체험단 글에는 짧은 움직임(고기 굽는 모습·시술 장면·매장 안쪽)이 사진보다 잘 읽힌다.
//     네이버 블로그에 mp4를 그대로 올리면 재생이 안 되거나 무거워서, GIF 한 장이 가장 쉽다.
//  2) 영상 파일은 서버로 보내지 않는다. 브라우저가 영상에서 장면을 뽑아 GIF로 만들고,
//     만든 GIF만 보관함(localStorage)에 담는다.
//  3) 길이·프레임·크기는 블로그에 올리기 좋은 선(가로 480px · 8fps · 4초)으로 자른다.
//     어느 4초를 담을지는 올린 사람이 카드의 슬라이더로 고른다(startSec).
//     기기 저장소가 5MB뿐이라, 너무 커지면 더 작게 다시 만들고, 그래도 크면
//     이 화면에서만 저장(.gif)할 수 있게 두고 보관함에는 첫 장면 그림만 담는다.
//
// 이 파일의 계산 함수(frameTimes·fitGifSize·encodeGif·downscaleFrame…)는 브라우저 없이도 돈다.
// (시험은 이 함수들을 부른다. 영상을 읽는 videoToGif만 브라우저가 필요하다)

// gifenc — 5KB짜리 순수 JS GIF 인코더 (MIT). 브라우저·노드 같은 ESM 빌드를 직접 가져온다.
// (패키지 기본 진입점은 CommonJS라 노드 시험에서 named export를 못 찾는다)
import { GIFEncoder, applyPalette, quantize } from 'gifenc/dist/gifenc.esm.js'

// 블로그·클립에 올리기 좋은 움짤 한 장의 기준
export const GIF_PRESET = {
  width: 480, // 가로 최대 폭 (네이버 블로그 본문에서 흐려지지 않는 선)
  fps: 8, // 초당 장면 수 — 10보다 가볍고 6보다 부드럽다
  maxSeconds: 4, // 한 장에 담을 길이 (5초를 넘기면 용량이 급격히 커진다)
  colors: 64, // 한 장면에 쓰는 색 수
  format: 'rgb444',
  minFrames: 2,
}

// 보관함(localStorage)에 담을 수 있는 GIF data URL 길이(글자 수)의 선.
// 5MB 저장소를 다 쓰면 다른 설정까지 못 쓰므로, 움짤 몫은 1.8MB 남짓으로 묶어 둔다.
export const GIF_BUDGET = {
  perItem: 1_000_000, // 움짤 한 개의 상한 (base64 글자 수, 약 750KB)
  total: 1_800_000, // 한 글에 담는 움짤 전체의 상한
  min: 180_000, // 동영상이 아주 많아도 이보다 작게는 줄이지 않는다
}

// 저장용으로 한 단계씩 낮춰 보는 순서 — 앞에서부터 '담을 수 있는' 첫 결과를 쓴다.
export const GIF_LADDER = [
  { width: 480, colors: 64, skip: 1, quality: 'full' },
  { width: 480, colors: 32, skip: 1, quality: 'full' },
  { width: 400, colors: 32, skip: 1, quality: 'light' },
  { width: 320, colors: 32, skip: 1, quality: 'light' },
  { width: 240, colors: 32, skip: 2, quality: 'light' },
]

// 첫 장면 그림(보관함 미리보기) — media.js의 MEDIA_THUMB와 같은 크기·품질
export const GIF_POSTER = { max: 320, quality: 0.6 }

// 시작 지점 슬라이더 — 몇 초 단위로 움직일지 (0.5초면 6초 영상이 4칸)
export const GIF_TRIM = { step: 0.5 }

export const isVideoFile = (file) => /^video\//.test(String(file?.type || ''))

/** 초를 '2.0'처럼 한 자리 소수로 적는다 (슬라이더 표시·저장에 같은 모양을 쓴다) */
export const formatSec = (value) => {
  const n = Number(value)
  return (Number.isFinite(n) ? Math.max(0, n) : 0).toFixed(1)
}

/**
 * 시작 지점을 옮길 수 있는 가장 늦은 자리(초).
 * 4초를 담아야 하므로 '영상 길이 - 4초'를 넘지 않고, 0.5초 단위로 내림한다.
 * (내림하지 않으면 고른 구간이 영상 끝을 넘어 마지막 장면이 검게 나온다)
 */
export function trimMax(duration, maxSeconds = GIF_PRESET.maxSeconds) {
  const d = Number(duration)
  const clip = Number(maxSeconds) > 0 ? Number(maxSeconds) : GIF_PRESET.maxSeconds
  if (!Number.isFinite(d) || d <= clip) return 0
  const step = GIF_TRIM.step
  return Math.max(0, Math.round(Math.floor((d - clip) / step) * step * 10) / 10)
}

/** 시작 지점을 0.5초 단위로 맞추고, 영상 밖으로 나가지 않게 잡는다 */
export function clampStart(startSec, duration, maxSeconds = GIF_PRESET.maxSeconds) {
  const raw = Number(startSec)
  const wanted = Number.isFinite(raw) ? Math.max(0, raw) : 0
  const snapped = Math.round(wanted / GIF_TRIM.step) * GIF_TRIM.step
  const max = trimMax(duration, maxSeconds)
  return Math.min(max, Math.max(0, Math.round(snapped * 10) / 10))
}

/**
 * 고른 구간이 실제로 몇 초부터 몇 초까지인지.
 * 짧은 영상(4초 이하)은 시작이 0이고 끝이 영상 길이다 → 구간을 고를 필요가 없다.
 */
export function trimRange(duration, startSec = 0, maxSeconds = GIF_PRESET.maxSeconds) {
  const d = Number(duration)
  const total = Number.isFinite(d) && d > 0 ? d : 0
  const start = clampStart(startSec, total, maxSeconds)
  const seconds = clipSeconds(Math.max(0, total - start), maxSeconds)
  return {
    start,
    end: Math.round((start + seconds) * 10) / 10,
    seconds: Math.round(seconds * 10) / 10,
    max: trimMax(total, maxSeconds),
    duration: Math.round(total * 10) / 10,
    trimmable: trimMax(total, maxSeconds) > 0,
  }
}

/** 카드에 적을 구간 — '2.0초 ~ 6.0초' / '전체 3.2초' */
export function trimLabel(duration, startSec = 0, maxSeconds = GIF_PRESET.maxSeconds) {
  const range = trimRange(duration, startSec, maxSeconds)
  if (!range.duration) return ''
  if (!range.trimmable) return `전체 ${formatSec(range.duration)}초`
  return `${formatSec(range.start)}초 ~ ${formatSec(range.end)}초`
}

/**
 * 카드에 무엇을 보여 줄지 정한다. (화면 없이도 시험할 수 있게 계산만 한다)
 *
 *  - slider   : 원본 동영상이 이 화면 메모리에 있다 → 슬라이더를 보여 준다
 *  - short    : 4초 이하라 전체가 담긴다 → 구간을 고를 필요가 없다고 알린다
 *  - reupload : 새로고침 등으로 원본이 없다 → 다시 올려야 바꿀 수 있다고 알린다
 *  - unknown  : 길이를 몰라 구간을 고를 수 없다
 */
export function trimUiState(media, hasSource = false, maxSeconds = GIF_PRESET.maxSeconds) {
  const range = trimRange(media?.duration, media?.startSec, maxSeconds)
  const label = trimLabel(media?.duration, media?.startSec, maxSeconds)
  if (!range.duration) return { kind: 'unknown', label: '', ...range }
  if (!range.trimmable) return { kind: 'short', label, ...range }
  if (!hasSource) return { kind: 'reupload', label, ...range }
  return { kind: 'slider', label, ...range }
}

/** 지금 화면에서만 쓸 수 있는 움짤(보관함에 담지 못한 것)인지 */
export const isLiveOnlyGif = (media) => Boolean(media?.gifLiveOnly)

/**
 * 영상 크기에서 움짤 크기를 정한다. 원본이 기준보다 작으면 늘리지 않는다.
 * (늘리면 용량만 커지고 화질은 그대로다)
 */
export function fitGifSize(width, height, maxWidth = GIF_PRESET.width) {
  const w = Math.max(0, Math.round(Number(width) || 0))
  const h = Math.max(0, Math.round(Number(height) || 0))
  if (!w || !h) return { width: 0, height: 0 }
  const scale = Math.min(1, Number(maxWidth) / w)
  return { width: Math.max(2, Math.round(w * scale)), height: Math.max(2, Math.round(h * scale)) }
}

/** 움짤로 자를 길이 — 영상이 짧으면 영상 길이만큼 */
export function clipSeconds(duration, maxSeconds = GIF_PRESET.maxSeconds) {
  const d = Number(duration)
  if (!Number.isFinite(d) || d <= 0) return maxSeconds
  return Math.min(d, maxSeconds)
}

/**
 * 영상에서 뽑을 장면의 시각(초) 목록.
 * 마지막 장면은 영상 끝에 딱 붙이지 않는다 — 끝 프레임은 검게 나오는 경우가 있다.
 */
export function frameTimes(
  duration,
  { fps = GIF_PRESET.fps, maxSeconds = GIF_PRESET.maxSeconds, start = 0, minFrames = GIF_PRESET.minFrames } = {}
) {
  // 시작 지점을 옮기면 남은 길이만 담는다 — 영상 끝을 넘겨 검은 장면을 만들지 않는다
  const startAt = Math.max(0, Number(start) || 0)
  const d = Number(duration)
  const room = Number.isFinite(d) && d > 0 ? Math.max(0, d - startAt) : Number.POSITIVE_INFINITY
  const total = Math.min(clipSeconds(duration, maxSeconds), room)
  const rate = Math.max(1, Number(fps) || GIF_PRESET.fps)
  const count = Math.max(1, Math.round(total * rate))
  // 아주 짧은 영상이라도 2장면은 있어야 '움직이는' 그림이 된다
  const frames = Math.max(Math.max(1, Math.round(Number(minFrames) || 1)), count)
  const step = total / frames
  return Array.from({ length: frames }, (_, i) => {
    const t = startAt + i * step
    return Math.round(t * 1000) / 1000
  })
}

/** 장면 하나를 그대로 두는 대신 한 칸씩 건너뛰는 목록 (용량을 절반으로) */
export function skipFrames(frames, skip = 1) {
  const step = Math.max(1, Math.round(Number(skip) || 1))
  if (step === 1) return frames
  const picked = frames.filter((_, i) => i % step === 0)
  return picked.length >= 2 ? picked : frames.slice(0, 2)
}

/** 화면 한 장면을 작게 줄인다 (가까운 픽셀을 골라 담는 단순 축소) */
export function downscaleFrame(frame, maxWidth) {
  const src = frame || {}
  const data = src.data
  const width = Math.max(1, Math.round(Number(src.width) || 0))
  const height = Math.max(1, Math.round(Number(src.height) || 0))
  if (!data || !width || !height) return { data: new Uint8ClampedArray(0), width: 0, height: 0 }
  const size = fitGifSize(width, height, maxWidth)
  if (size.width === width && size.height === height) {
    return { data: new Uint8ClampedArray(data), width, height }
  }
  const out = new Uint8ClampedArray(size.width * size.height * 4)
  for (let y = 0; y < size.height; y += 1) {
    const sy = Math.min(height - 1, Math.floor((y * height) / size.height))
    for (let x = 0; x < size.width; x += 1) {
      const sx = Math.min(width - 1, Math.floor((x * width) / size.width))
      const s = (sy * width + sx) * 4
      const d = (y * size.width + x) * 4
      out[d] = data[s]
      out[d + 1] = data[s + 1]
      out[d + 2] = data[s + 2]
      out[d + 3] = 255
    }
  }
  return { data: out, width: size.width, height: size.height }
}

/** Uint8Array → base64 (브라우저·노드 모두에서 돈다) */
export function toBase64(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || [])
  let raw = ''
  const chunk = 0x8000
  for (let i = 0; i < data.length; i += chunk) {
    raw += String.fromCharCode.apply(null, data.subarray(i, i + chunk))
  }
  if (typeof btoa === 'function') return btoa(raw)
  return Buffer.from(data).toString('base64')
}

/** GIF 바이트 → <img>에 바로 넣을 수 있는 주소 */
export const gifDataUrl = (bytes) => `data:image/gif;base64,${toBase64(bytes)}`

/** data URL이 실제로 담고 있는 바이트 수 (base64는 글자 4개가 3바이트) */
export function dataUrlBytes(url) {
  const text = String(url || '')
  const at = text.indexOf('base64,')
  if (at < 0) return 0
  const body = text.length - at - 7
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((body * 3) / 4) - pad)
}

export const isGifUrl = (url) => /^data:image\/gif;base64,[A-Za-z0-9+/=]{8,}/.test(String(url || ''))

/**
 * 장면들을 GIF 한 장으로 묶는다. (브라우저 없이도 도는 순수 함수)
 * @param {{data: Uint8ClampedArray|Uint8Array, width: number, height: number}[]} frames
 */
export function encodeGif(
  frames,
  { delay = 1000 / GIF_PRESET.fps, colors = GIF_PRESET.colors, format = GIF_PRESET.format, repeat = 0 } = {}
) {
  const list = (Array.isArray(frames) ? frames : []).filter(
    (f) => f && f.data && f.data.length && f.width > 0 && f.height > 0
  )
  if (!list.length) throw new Error('움짤로 만들 장면이 없어요.')
  const gif = GIFEncoder()
  list.forEach((frame, i) => {
    const palette = quantize(frame.data, colors, { format })
    const index = applyPalette(frame.data, palette, format)
    // 반복(repeat)은 첫 장면에만 적는다 — 0이면 끝없이 반복
    gif.writeFrame(index, frame.width, frame.height, {
      palette,
      delay,
      repeat: i === 0 ? repeat : 0,
    })
  })
  gif.finish()
  return gif.bytes()
}

/** 동영상 개수에 맞춰 움짤 한 개에 쓸 수 있는 저장 용량(글자 수)을 나눈다. */
export function gifStoreCap(videoCount) {
  const n = Math.max(1, Math.round(Number(videoCount) || 1))
  return Math.max(GIF_BUDGET.min, Math.min(GIF_BUDGET.perItem, Math.floor(GIF_BUDGET.total / n)))
}

/**
 * 여러 번 만든 움짤 중 보관함에 담을 수 있는 것을 고른다.
 * 담을 수 있는 게 없으면 '' — 그러면 화면에서만 저장(.gif)할 수 있다고 알린다.
 */
export function chooseStoredGif(attempts = [], cap = GIF_BUDGET.perItem) {
  const list = (Array.isArray(attempts) ? attempts : []).filter((a) => a && isGifUrl(a.dataUrl))
  const fits = list.find((a) => a.dataUrl.length <= cap)
  if (fits) return fits
  return { dataUrl: '', quality: '', width: 0, height: 0, frames: 0 }
}

/** 저장할 움짤 파일 이름 — '01-영상-움짤.gif' */
export function gifFileName(media, index = 0) {
  const base = String(media?.name || '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[\\/:*?"<>|\n]/g, ' ')
    .trim()
    .slice(0, 40)
  const seq = String((Number(index) || 0) + 1).padStart(2, '0')
  return `${seq}${base ? `-${base}` : ''}-움짤.gif`
}

export const gifSizeText = (media) => {
  const bytes = dataUrlBytes(media?.gif)
  if (!bytes) return ''
  const size =
    bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1)}MB`
      : `${Math.max(1, Math.round(bytes / 1024))}KB`
  return `가로 ${Number(media?.gifW) || GIF_PRESET.width}px · ${size}`
}

/* ------------------------------------------------------------------ */
/* 브라우저에서만 도는 부분 — 영상에서 장면을 뽑는다                        */
/* ------------------------------------------------------------------ */

const waitEvent = (el, name, ms) =>
  new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      try {
        el.removeEventListener(name, finish)
      } catch {
        /* 무시 */
      }
      clearTimeout(timer)
      resolve(true)
    }
    const timer = setTimeout(finish, ms)
    el.addEventListener(name, finish)
  })

const nextPaint = () =>
  new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve())
    else setTimeout(resolve, 40)
  })

/** 영상의 한 시각으로 보내고, 그 장면이 실제로 그려질 때까지 기다린다. */
async function seekTo(video, time) {
  const duration = Number(video.duration)
  const limit = Number.isFinite(duration) && duration > 0 ? Math.max(0, duration - 0.05) : Number.POSITIVE_INFINITY
  const target = Math.max(0, Math.min(Number(time) || 0, limit))
  const seeked = waitEvent(video, 'seeked', 1500)
  try {
    video.currentTime = target
  } catch {
    /* 이미 그 자리면 이벤트가 없다 — 아래 대기는 시간이 지나면 풀린다 */
  }
  await seeked
  await nextPaint()
}

/** MediaRecorder로 만든 webm처럼 길이가 Infinity로 오는 영상의 길이를 끝까지 보내 알아낸다. */
async function durationBySeek(video) {
  const before = Number(video.duration)
  if (Number.isFinite(before) && before > 0) return before
  const changed = waitEvent(video, 'durationchange', 2000)
  try {
    video.currentTime = 3600
  } catch {
    /* 무시 */
  }
  await changed
  const after = Number(video.duration)
  return Number.isFinite(after) && after > 0 ? after : 0
}

/** 첫 장면을 정사각형 미리보기 그림으로 담는다. (움짤을 담지 못해도 자리는 보이게) */
function posterFrom(video) {
  const vw = Math.max(1, Math.round(video.videoWidth || 0))
  const vh = Math.max(1, Math.round(video.videoHeight || 0))
  if (!vw || !vh) return ''
  const side = Math.min(vw, vh)
  const scale = Math.min(1, GIF_POSTER.max / Math.max(vw, vh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(side * scale))
  canvas.height = canvas.width
  const ctx = canvas.getContext('2d')
  ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', GIF_POSTER.quality)
}

/**
 * 동영상 파일 하나를 움짤로 바꾼다. (브라우저에서만)
 *
 * @returns {Promise<{
 *   gif: string, stored: string, quality: string, width: number, height: number,
 *   frames: number, duration: number, startSec: number, videoDuration: number,
 *   thumb: string, srcW: number, srcH: number,
 *   bytes: number, storedBytes: number, liveOnly: boolean
 * }>}
 */
export async function videoToGif(file, options = {}) {
  if (typeof document === 'undefined') throw new Error('브라우저에서만 동영상을 움짤로 만들 수 있어요.')
  const preset = { ...GIF_PRESET, ...(options.preset || {}) }
  const cap = Number(options.maxDataUrl) || GIF_BUDGET.perItem
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  const cleanup = () => {
    try {
      video.removeAttribute('src')
      video.load()
    } catch {
      /* 무시 */
    }
    URL.revokeObjectURL(url)
  }
  try {
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    const ready = waitEvent(video, 'loadeddata', 8000)
    video.src = url
    const loaded = await ready
    if (!loaded || !video.videoWidth) throw new Error('동영상을 읽지 못했어요.')

    const full = (await durationBySeek(video)) || clipSeconds(video.duration, preset.maxSeconds)
    // 슬라이더로 고른 시작 지점. 처음 올릴 땐 0초(앞 4초)다.
    const startSec = clampStart(options.startSec, full, preset.maxSeconds)
    const times = frameTimes(full, { fps: preset.fps, maxSeconds: preset.maxSeconds, start: startSec })
    const size = fitGifSize(video.videoWidth, video.videoHeight, preset.width)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('이 브라우저에서는 움짤을 만들 수 없어요.')

    const frames = []
    let thumb = ''
    for (let i = 0; i < times.length; i += 1) {
      await seekTo(video, times[i])
      if (i === 0) thumb = posterFrom(video)
      ctx.drawImage(video, 0, 0, size.width, size.height)
      const image = ctx.getImageData(0, 0, size.width, size.height)
      frames.push({ data: new Uint8ClampedArray(image.data), width: size.width, height: size.height })
    }
    if (!thumb) thumb = posterFrom(video)

    const delay = Math.round(1000 / preset.fps)
    // 1) 먼저 가장 좋은 화질로 한 장 만든다 (지금 바로 저장할 수 있게)
    const bestFrames = frames
    const bestBytes = encodeGif(bestFrames, { delay, colors: preset.colors, format: preset.format })
    const best = { dataUrl: gifDataUrl(bestBytes), quality: 'full', width: size.width, height: size.height, frames: bestFrames.length }

    // 2) 보관함에 담을 수 있는 크기가 될 때까지 한 단계씩 낮춰 본다
    let stored = best
    if (best.dataUrl.length > cap) {
      const attempts = [best]
      for (const step of GIF_LADDER) {
        const scaled = skipFrames(frames, step.skip).map((f) => downscaleFrame(f, step.width))
        if (!scaled.length) continue
        const bytes = encodeGif(scaled, { delay, colors: step.colors, format: preset.format })
        const attempt = {
          dataUrl: gifDataUrl(bytes),
          quality: step.quality,
          width: scaled[0].width,
          height: scaled[0].height,
          frames: scaled.length,
        }
        attempts.push(attempt)
        if (attempt.dataUrl.length <= cap) break
      }
      stored = chooseStoredGif(attempts, cap)
    }

    return {
      gif: best.dataUrl,
      stored: stored.dataUrl,
      quality: stored.dataUrl ? stored.quality || best.quality : best.quality,
      width: stored.dataUrl ? stored.width : best.width,
      height: stored.dataUrl ? stored.height : best.height,
      frames: stored.dataUrl ? stored.frames : best.frames,
      duration: clipSeconds(full - startSec, preset.maxSeconds),
      startSec,
      videoDuration: Math.round(full * 10) / 10,
      thumb,
      srcW: video.videoWidth || 0,
      srcH: video.videoHeight || 0,
      bytes: dataUrlBytes(best.dataUrl),
      storedBytes: dataUrlBytes(stored.dataUrl),
      liveOnly: !stored.dataUrl,
    }
  } finally {
    cleanup()
  }
}
