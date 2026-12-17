// '체험단 리뷰' 2단계에서 글 자리에 끼워 볼 사진·영상
//
// 왜 이 파일이 있나
//  1) 예전에는 올린 사진이 화면 메모리에만 있어서, 보관함에 저장하고 다시 열면
//     미리보기가 사라졌다. (blob: 주소는 새로고침하면 죽는다)
//  2) 이제 올린 순간 작은 미리보기(JPEG data URL)를 만들어 캠페인과 함께 저장한다.
//     → 다시 열어도, 다른 기기에서도 같은 자리에 같은 미리보기가 보인다.
//  3) 원본 사진·영상 파일은 서버로 보내지 않는다. 보관함에 남는 것은 미리보기뿐이다.
//  4) 저장 공간(localStorage)은 5MB뿐이라 미리보기를 작게(긴 쪽 320px) 줄여 둔다.
//     그래도 자리가 모자라면 조용히 넘어가지 않고 화면에 분명히 알린다. (store.js의 saveState)

import { BLOG_PHOTO } from './photoEdit.js'
import {
  GIF_BUDGET,
  clampStart,
  dataUrlBytes,
  gifStoreCap,
  isGifUrl,
  isVideoFile,
  videoToGif,
} from './gif.js'
import { rememberVideoFile } from './gifSources.js'

export const MAX_MEDIA = 20

// 글 미리보기용 작은 그림 — 폰 화면(320px 남짓)에서 보이는 크기면 충분하다.
export const MEDIA_THUMB = { max: 320, quality: 0.6 }

let seq = 0
export const mediaId = () =>
  `m${Date.now().toString(36)}${(seq += 1).toString(36)}${Math.random().toString(36).slice(2, 4)}`

export const newMedia = (patch = {}) => ({
  id: mediaId(),
  name: '',
  type: 'image', // image | video
  thumb: '', // 미리보기 data URL (영상은 첫 장면 그림)
  w: 0,
  h: 0,
  // 동영상은 움짤(GIF)로 바꿔 함께 담는다 — 새로고침해도 미리보기에서 실제로 움직인다.
  gif: '', // 보관함에 담은 움짤 data URL ('' 면 움직이지 않는 첫 장면만)
  gifW: 0,
  gifH: 0,
  gifFrames: 0,
  gifQuality: '', // full | light
  gifLiveOnly: false, // 보관함에 담기엔 커서 이 화면에서만 저장할 수 있는 움짤
  startSec: 0, // 움짤이 시작하는 자리(초) — 4초보다 긴 영상에서 슬라이더로 고른다
  duration: 0, // 원본 영상의 전체 길이(초) — 구간 슬라이더의 범위를 정한다
  ...patch,
})

/** 저장된 값(예전 글·백업 파일)을 안전한 모양으로 맞춘다. 모르는 값은 버린다. */
export function normalizeMedia(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter((m) => m && typeof m === 'object')
    .slice(0, MAX_MEDIA)
    .map((m, i) => {
      const gif = isGifUrl(m.gif) && String(m.gif).length <= GIF_BUDGET.perItem * 4 ? String(m.gif) : ''
      // 구간 정보는 동영상에만 쓴다. 숫자가 아니거나 너무 큰 값은 버린다.
      const rawDuration = m.type === 'video' ? Number(m.duration) : 0
      const duration =
        Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(Math.min(60 * 60, rawDuration) * 10) / 10 : 0
      const startSec = duration ? clampStart(m.startSec, duration) : 0
      return {
        id: String(m.id || `m${i}`),
        name: String(m.name || ''),
        type: m.type === 'video' ? 'video' : 'image',
        thumb: typeof m.thumb === 'string' ? m.thumb : '',
        w: Number(m.w) || 0,
        h: Number(m.h) || 0,
        gif,
        gifW: gif ? Number(m.gifW) || 0 : 0,
        gifH: gif ? Number(m.gifH) || 0 : 0,
        gifFrames: gif ? Number(m.gifFrames) || 0 : 0,
        gifQuality: gif && m.gifQuality === 'light' ? 'light' : gif ? 'full' : '',
        gifLiveOnly: gif ? false : Boolean(m.gifLiveOnly),
        startSec,
        duration,
      }
    })
}

/** 미리보기 그림이 차지하는 글자 수 — 저장 공간이 얼마나 남았는지 가늠할 때 쓴다. */
export const mediaBytes = (list = []) =>
  (Array.isArray(list) ? list : []).reduce((sum, m) => sum + String(m?.thumb || '').length, 0)

/** 담아 둔 움짤이 차지하는 글자 수 (보관함 용량을 가늠할 때) */
export const mediaGifBytes = (list = []) =>
  (Array.isArray(list) ? list : []).reduce((sum, m) => sum + String(m?.gif || '').length, 0)

/** 움짤을 담은 동영상 수 */
export const gifCount = (list = []) =>
  (Array.isArray(list) ? list : []).filter((m) => isGifUrl(m?.gif)).length

/** 움짤이 실제로 차지하는 용량 (바이트) */
export const gifBytes = (list = []) =>
  (Array.isArray(list) ? list : []).reduce((sum, m) => sum + dataUrlBytes(m?.gif), 0)

export const mediaCountText = (list = []) => {
  const items = Array.isArray(list) ? list : []
  const images = items.filter((m) => m.type !== 'video').length
  const videos = items.length - images
  if (!items.length) return '사진 0장'
  return videos ? `사진 ${images}장 · 동영상 ${videos}개` : `사진 ${images}장`
}

/* ------------------------------------------------------------------ */
/* 브라우저에서만 도는 부분 (시험은 이 함수들을 부르지 않는다)               */
/* ------------------------------------------------------------------ */

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('이미지를 읽지 못했어요.'))
    img.src = url
  })

function drawToDataUrl(source, width, height, { crop = false } = {}) {
  const sw = width || 1
  const sh = height || 1
  const scale = Math.min(1, MEDIA_THUMB.max / Math.max(sw, sh))
  const cw = Math.max(1, Math.round(sw * scale))
  const ch = Math.max(1, Math.round(sh * scale))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이 브라우저에서는 사진을 줄일 수 없어요.')
  if (crop) {
    // 영상 포스터는 가운데를 정사각형으로 잘라 미리보기 칸에 꽉 차게 한다.
    const side = Math.min(sw, sh)
    ctx.drawImage(source, (sw - side) / 2, (sh - side) / 2, side, side, 0, 0, cw, ch)
  } else {
    ctx.drawImage(source, 0, 0, cw, ch)
  }
  return canvas.toDataURL('image/jpeg', MEDIA_THUMB.quality)
}

async function imageThumb(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const w = img.naturalWidth || img.width || 0
    const h = img.naturalHeight || img.height || 0
    return { thumb: drawToDataUrl(img, w, h), w, h }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** 영상의 첫 장면을 그림으로 남긴다. (재생·용량 부담 없이 미리보기만) */
function videoPoster(file, waitMs = 4000) {
  // 브라우저 밖(시험)에서는 만들 수 없다 — 조용히 빈 값을 돌려준다.
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return Promise.resolve({ thumb: '', w: 0, h: 0 })
  }
  return new Promise((resolve) => {
    let url = ''
    try {
      url = URL.createObjectURL(file)
    } catch {
      resolve({ thumb: '', w: 0, h: 0 })
      return
    }
    const video = document.createElement('video')
    let done = false
    const finish = (value) => {
      if (done) return
      done = true
      try {
        video.removeAttribute('src')
        video.load()
      } catch {
        /* 무시 */
      }
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const grab = () => {
      try {
        const w = video.videoWidth || 0
        const h = video.videoHeight || 0
        if (!w || !h) return finish({ thumb: '', w, h })
        finish({ thumb: drawToDataUrl(video, w, h, { crop: true }), w, h })
      } catch {
        finish({ thumb: '', w: 0, h: 0 })
      }
    }
    const timer = setTimeout(() => finish({ thumb: '', w: 0, h: 0 }), waitMs)
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.addEventListener('loadeddata', () => {
      try {
        video.currentTime = Math.min(0.15, Math.max(0, (video.duration || 0) / 3))
      } catch {
        grab()
      }
    })
    video.addEventListener('seeked', () => {
      clearTimeout(timer)
      grab()
    })
    video.addEventListener('error', () => {
      clearTimeout(timer)
      finish({ thumb: '', w: 0, h: 0 })
    })
    video.src = url
  })
}

/**
 * 고른 파일들을 미리보기가 붙은 항목으로 읽는다.
 * 동영상은 브라우저에서 장면을 뽑아 움짤(GIF)로 바꿔 함께 담는다.
 *
 * @returns {{ media: object[], skipped: number, notImage: number, noPoster: number,
 *   gifMade: number, gifLiveOnly: number, gifFailed: number, liveGifs: Record<string,string> }}
 */
export async function readMediaFiles(fileList, { existing = 0, existingVideos = 0 } = {}) {
  const files = Array.from(fileList || [])
  const usable = files.filter((f) => /^(image|video)\//.test(f.type || ''))
  const room = Math.max(0, MAX_MEDIA - existing)
  const picked = usable.slice(0, room)
  // 동영상이 많을수록 움짤 한 개에 쓸 수 있는 보관함 몫이 줄어든다.
  const cap = gifStoreCap(existingVideos + picked.filter(isVideoFile).length)
  const media = []
  const liveGifs = {}
  let noPoster = 0
  let gifMade = 0
  let gifLiveOnly = 0
  let gifFailed = 0
  for (const file of picked) {
    if (isVideoFile(file)) {
      try {
        const out = await videoToGif(file, { maxDataUrl: cap })
        const item = newMedia({
          name: file.name || '동영상',
          type: 'video',
          thumb: out.thumb,
          w: out.srcW,
          h: out.srcH,
          gif: out.stored,
          gifW: out.width,
          gifH: out.height,
          gifFrames: out.frames,
          gifQuality: out.quality,
          gifLiveOnly: out.liveOnly,
          startSec: out.startSec,
          duration: out.videoDuration,
        })
        // 구간을 다시 고를 수 있게 원본은 이 화면 메모리에만 남긴다 (새로고침하면 사라진다)
        rememberVideoFile(item.id, file)
        if (!out.thumb) noPoster += 1
        if (out.stored) gifMade += 1
        if (out.liveOnly) gifLiveOnly += 1
        // 화질 좋은 움짤은 이 화면에서 바로 저장할 수 있게 따로 들고 있는다. (보관함에는 안 담김)
        if (out.gif && out.gif !== out.stored) liveGifs[item.id] = out.gif
        media.push(item)
      } catch (err) {
        gifFailed += 1
        const { thumb, w, h } = await videoPoster(file)
        if (!thumb) noPoster += 1
        media.push(newMedia({ name: file.name || '동영상', type: 'video', thumb, w, h }))
      }
    } else {
      try {
        const { thumb, w, h } = await imageThumb(file)
        media.push(newMedia({ name: file.name || '사진', type: 'image', thumb, w, h }))
      } catch {
        media.push(newMedia({ name: file.name || '사진', type: 'image', thumb: '', w: 0, h: 0 }))
      }
    }
  }
  return {
    media,
    skipped: usable.length - picked.length,
    notImage: files.length - usable.length,
    noPoster,
    gifMade,
    gifLiveOnly,
    gifFailed,
    liveGifs,
  }
}

/** 내보내기·복사용 큰 그림이 필요할 때 쓰는 기본값 */
export const MEDIA_EXPORT = BLOG_PHOTO.width
