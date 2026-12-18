// 사진 자동 보정 + 모자이크 + 블로그용 크기 맞춤
//
// 왜 필요한가
//  1) 폰에서 임시 저장한 글을 PC에서 열면 사진이 화면 폭만큼 커져 보인다.
//     → 내보내는 사진의 가로 폭을 블로그 안전 폭(860px)으로 맞추고,
//       서식 복사 HTML의 <img>에도 폭(740px)·max-width:100%를 박는다.
//  2) 포토샵·다른 앱을 켜지 않아도 되게, 밝기·대비·채도·따뜻함·선명도 보정과
//     모자이크(손가락으로 문지르기·끌어서 영역)를 이 브라우저 안에서 끝낸다.
//  3) 사진 원본은 서버로 보내지 않는다. 저장하는 것은 보정 값(숫자)과
//     모자이크 영역(0~1 비율)뿐이라, 다른 기기에서도 같은 자리에 같은 모자이크가 된다.
//
// 이 파일의 픽셀 함수는 브라우저 없이도 돌게 만들었다. (시험은 이 함수들을 부른다)

export const BLOG_PHOTO = {
  width: 860, // 블로그 사진 가로 폭 (네이버 PC·모바일 겸용 안전 폭)
  quality: 0.86, // 내보낼 JPEG 품질
  htmlWidth: 740, // 서식 복사 HTML의 <img> 폭
  thumb: { max: 420, quality: 0.62 }, // 기기에 저장하는 미리보기 (localStorage 절약)
}

// '포토샵으로 살짝 만진' 느낌의 기본값 — 세게 걸면 AI 티가 나서 약하게 잡는다.
export const ENHANCE = {
  brightness: 7,
  contrast: 9,
  saturation: 6,
  warmth: 9,
  sharpen: 22,
}

export const LIMITS = {
  brightness: [-40, 40],
  contrast: [-30, 30],
  saturation: [-40, 40],
  warmth: [-30, 30],
  sharpen: [0, 60],
}

export const MAX_MOSAIC = 30
export const MOSAIC_MIN = 0.012 // 영역 최소 크기 (가로·세로 비율)

// 사진 위 꾸미기 — 말풍선·도장·화살표·밑줄 (선택 기능, 과하지 않게)
export const MAX_STICKERS = 20
export const STICKER_TYPES = ['bubble', 'stamp', 'best', 'first', 'arrow', 'underline']
export const STICKER_PRESETS = [
  { id: 'bubble1', type: 'bubble', label: '이거 진짜 맛있어요', text: '이거 진짜 맛있어요', s: 0.46, rot: 0 },
  { id: 'bubble2', type: 'bubble', label: '웨이팅 있음!', text: '웨이팅 있음!', s: 0.4, rot: 0 },
  { id: 'bubble3', type: 'bubble', label: '주차 편해요', text: '주차 편해요', s: 0.4, rot: 0 },
  { id: 'bubble4', type: 'bubble', label: '가성비 굿', text: '가성비 굿', s: 0.34, rot: 0 },
  { id: 'stamp', type: 'stamp', label: '인증 도장', text: '인증', s: 0.24, rot: -12 },
  { id: 'best', type: 'best', label: 'BEST 별', text: 'BEST', s: 0.26, rot: -8 },
  { id: 'first', type: 'first', label: '첫 방문', text: '첫 방문', s: 0.34, rot: 0 },
  { id: 'arrow', type: 'arrow', label: '화살표', text: '', s: 0.3, rot: 0 },
  { id: 'underline', type: 'underline', label: '밑줄', text: '', s: 0.34, rot: 0 },
]

const num = (value, fallback = 0) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value))
const round3 = (value) => Math.round(value * 1000) / 1000

/** 보정 없이 원본 그대로 */
export const emptyEdit = () => ({
  on: false,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  sharpen: 0,
  mosaic: [],
  stickers: [],
})

/** 자동 보정이 켜진 상태 (새로 올린 사진의 기본값) */
export const autoEdit = (patch = {}) => ({ ...emptyEdit(), on: true, ...ENHANCE, ...patch })

/** 모자이크 영역 하나 — 0~1 비율로 잘라 담는다. */
export function normalizeRectOf(rect) {
  if (!rect || typeof rect !== 'object') return null
  const x = clamp(num(rect.x), 0, 1)
  const y = clamp(num(rect.y), 0, 1)
  const w = clamp(num(rect.w), 0, 1 - x)
  const h = clamp(num(rect.h), 0, 1 - y)
  if (w < MOSAIC_MIN || h < MOSAIC_MIN) return null
  return { x: round3(x), y: round3(y), w: round3(w), h: round3(h) }
}

/** 꾸미기 스티커 하나 — 0~1 비율 좌표(가운데), s는 짧은 변 대비 크기, rot는 도(degree) */
export function normalizeSticker(input) {
  if (!input || typeof input !== 'object') return null
  const type = STICKER_TYPES.includes(input.type) ? input.type : 'bubble'
  const x = clamp(num(input.x, 0.5), 0, 1)
  const y = clamp(num(input.y, 0.5), 0, 1)
  const s = clamp(num(input.s, 0.3), 0.08, 0.9)
  const rot = clamp(num(input.rot, 0), -180, 180)
  const text = String(input.text || '').replace(/\s+/g, ' ').trim().slice(0, 30)
  return {
    id: String(input.id || ''),
    type,
    text,
    x: round3(x),
    y: round3(y),
    s: round3(s),
    rot: Math.round(rot),
  }
}

/** 어디서 읽어 왔든(예전 저장값·화면 입력) 안전한 모양으로 바꾼다. */
export function normalizeEdit(input) {
  if (!input || typeof input !== 'object') return emptyEdit()
  const pick = (key) => clamp(Math.round(num(input[key])), LIMITS[key][0], LIMITS[key][1])
  return {
    on: Boolean(input.on),
    brightness: pick('brightness'),
    contrast: pick('contrast'),
    saturation: pick('saturation'),
    warmth: pick('warmth'),
    sharpen: pick('sharpen'),
    mosaic: (Array.isArray(input.mosaic) ? input.mosaic : [])
      .map(normalizeRectOf)
      .filter(Boolean)
      .slice(0, MAX_MOSAIC),
    stickers: (Array.isArray(input.stickers) ? input.stickers : [])
      .map(normalizeSticker)
      .filter(Boolean)
      .slice(0, MAX_STICKERS),
  }
}

export function normalizeStickers(list) {
  return (Array.isArray(list) ? list : [])
    .map(normalizeSticker)
    .filter(Boolean)
    .slice(0, MAX_STICKERS)
}

/** 꾸미기 팔레트에서 스티커 하나를 만든다 (가운데에 놓고 선택한다) */
export function makeSticker(presetId, { x = 0.5, y = 0.5 } = {}) {
  const preset = STICKER_PRESETS.find((p) => p.id === presetId) || STICKER_PRESETS[0]
  return normalizeSticker({
    id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    type: preset.type,
    text: preset.text,
    x,
    y,
    s: preset.s,
    rot: preset.rot || 0,
  })
}

/** 보정·모자이크·꾸미기가 하나라도 걸려 있는지 (화면 배지·복사 안내에 쓴다) */
export function hasEdit(edit) {
  const e = normalizeEdit(edit)
  if (e.mosaic.length || e.stickers.length) return true
  if (!e.on) return false
  return ['brightness', 'contrast', 'saturation', 'warmth', 'sharpen'].some((k) => e[k] !== 0)
}

/** 배지에 짧게 — "보정", "모자이크 2곳", "보정 · 모자이크 1곳 · 스티커 2개" */
export function editLabel(edit) {
  const e = normalizeEdit(edit)
  const parts = []
  if (e.on) parts.push('보정')
  if (e.mosaic.length) parts.push(`모자이크 ${e.mosaic.length}곳`)
  if (e.stickers.length) parts.push(`스티커 ${e.stickers.length}개`)
  return parts.join(' · ')
}

/** 손가락으로 그은 두 점 → 모자이크 영역 (작게 그으면 버린다) */
export function normalizeDrag(from, to, min = MOSAIC_MIN) {
  if (!from || !to) return null
  const ax = clamp(num(from.x), 0, 1)
  const ay = clamp(num(from.y), 0, 1)
  const bx = clamp(num(to.x), 0, 1)
  const by = clamp(num(to.y), 0, 1)
  const rect = {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    w: Math.abs(bx - ax),
    h: Math.abs(by - ay),
  }
  if (rect.w < min || rect.h < min) return null
  return normalizeRectOf(rect)
}

/** 영역 목록에 하나 더 (너무 많으면 가장 오래된 것부터 버린다) */
export function pushRect(rects = [], rect) {
  const next = [...(Array.isArray(rects) ? rects : []), rect].filter(Boolean)
  return next.slice(Math.max(0, next.length - MAX_MOSAIC))
}

/** 사진 원본 크기 → 내보낼 크기 (가로 폭만 제한) */
export function scaledSize(width, height, maxWidth = BLOG_PHOTO.width) {
  const w = Math.max(1, Math.round(num(width, 1)))
  const h = Math.max(1, Math.round(num(height, 1)))
  const limit = Math.max(1, num(maxWidth, BLOG_PHOTO.width))
  if (w <= limit) return { width: w, height: h }
  const ratio = limit / w
  return { width: limit, height: Math.max(1, Math.round(h * ratio)) }
}

/**
 * 밝기·대비·채도·따뜻함을 픽셀에 적용한다.
 * (ctx.filter는 사파리에서 비는 경우가 있어 직접 계산한다 — 어느 기기에서도 같은 결과)
 */
export function applyTone(pixels, edit = {}) {
  const e = edit || {}
  const add = clamp(num(e.brightness), -40, 40) * 1.8
  const contrast = clamp(num(e.contrast), -30, 30)
  const factor = 1 + contrast / 60
  const sat = 1 + clamp(num(e.saturation), -40, 40) / 50
  const warm = clamp(num(e.warmth), -30, 30) * 1.5
  const noop = !add && contrast === 0 && sat === 1 && !warm
  if (noop) return pixels
  const data = pixels.data
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] + add + warm
    let g = data[i + 1] + add
    let b = data[i + 2] + add - warm
    r = (r - 128) * factor + 128
    g = (g - 128) * factor + 128
    b = (b - 128) * factor + 128
    if (sat !== 1) {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b
      r = luma + (r - luma) * sat
      g = luma + (g - luma) * sat
      b = luma + (b - luma) * sat
    }
    data[i] = clamp(Math.round(r), 0, 255)
    data[i + 1] = clamp(Math.round(g), 0, 255)
    data[i + 2] = clamp(Math.round(b), 0, 255)
  }
  return pixels
}

/** 선명도 — 가장자리에만 힘을 주는 언샤프 마스크 */
export function sharpenPixels(pixels, strength = 0) {
  const amount = clamp(num(strength), 0, 60) / 100
  if (amount <= 0) return pixels
  const { data, width, height } = pixels
  if (!width || !height) return pixels
  const src = new Uint8ClampedArray(data)
  const at = (x, y) => (y * width + x) * 4
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = at(x, y)
      for (let c = 0; c < 3; c += 1) {
        const center = src[i + c]
        const up = y > 0 ? src[at(x, y - 1) + c] : center
        const down = y < height - 1 ? src[at(x, y + 1) + c] : center
        const left = x > 0 ? src[at(x - 1, y) + c] : center
        const right = x < width - 1 ? src[at(x + 1, y) + c] : center
        data[i + c] = clamp(Math.round(center + amount * (4 * center - up - down - left - right)), 0, 255)
      }
    }
  }
  return pixels
}

/** 영역 하나를 픽셀 단위로 뭉개 모자이크로 만든다. */
export function pixelateRect(pixels, rect, { cell = 0 } = {}) {
  const r = normalizeRectOf(rect)
  if (!r) return pixels
  const { data, width, height } = pixels
  const x0 = clamp(Math.floor(r.x * width), 0, width - 1)
  const y0 = clamp(Math.floor(r.y * height), 0, height - 1)
  const x1 = clamp(Math.ceil((r.x + r.w) * width), x0 + 1, width)
  const y1 = clamp(Math.ceil((r.y + r.h) * height), y0 + 1, height)
  const shorter = Math.min(x1 - x0, y1 - y0)
  const step = Math.max(4, Math.round(cell || shorter / 9))
  for (let by = y0; by < y1; by += step) {
    for (let bx = x0; bx < x1; bx += step) {
      const ex = Math.min(bx + step, x1)
      const ey = Math.min(by + step, y1)
      let sumR = 0
      let sumG = 0
      let sumB = 0
      let count = 0
      for (let y = by; y < ey; y += 1) {
        for (let x = bx; x < ex; x += 1) {
          const i = (y * width + x) * 4
          sumR += data[i]
          sumG += data[i + 1]
          sumB += data[i + 2]
          count += 1
        }
      }
      if (!count) continue
      const avgR = Math.round(sumR / count)
      const avgG = Math.round(sumG / count)
      const avgB = Math.round(sumB / count)
      for (let y = by; y < ey; y += 1) {
        for (let x = bx; x < ex; x += 1) {
          const i = (y * width + x) * 4
          data[i] = avgR
          data[i + 1] = avgG
          data[i + 2] = avgB
        }
      }
    }
  }
  return pixels
}

/** 모자이크 영역 전부 */
export function applyMosaic(pixels, rects = []) {
  ;(Array.isArray(rects) ? rects : []).forEach((rect) => pixelateRect(pixels, rect))
  return pixels
}

/** 보정 + 모자이크를 한 번에 (보정이 꺼져 있어도 모자이크는 남는다) */
export function editPixels(pixels, edit) {
  const e = normalizeEdit(edit)
  if (e.on) {
    applyTone(pixels, e)
    sharpenPixels(pixels, e.sharpen)
  }
  if (e.mosaic.length) applyMosaic(pixels, e.mosaic)
  return pixels
}

/* ------------------------------------------------------------------ */
/* 브라우저에서만 — 원본 파일을 기억해 두고, 보정한 사진을 다시 그린다        */
/* ------------------------------------------------------------------ */

// 올린 사진의 원본(File)은 메모리에만 둔다. 새로 고치면 사라지고,
// 그때는 저장해 둔 미리보기(420px)로 화면에만 보여 준다.
const SOURCES = new Map()

export function rememberSource(id, file) {
  if (!id || !file) return
  SOURCES.set(id, file)
}

export const sourceOf = (id) => (id ? SOURCES.get(id) || null : null)

export function forgetSource(id) {
  if (id) SOURCES.delete(id)
}

export function clearSources() {
  SOURCES.clear()
}


/* ------------------------------------------------------------------ */
/* 꾸미기 스티커 그리기 — 미리보기 오버레이와 860px 내보내기에 같이 쓴다        */
/* ------------------------------------------------------------------ */

/** 스티커가 차지하는 칸 (가운데 좌표 + 가로·세로 픽셀 크기) — 선택·끌기·크기 조절에 같이 쓴다 */
export function stickerBox(sticker, width, height) {
  const st = normalizeSticker(sticker)
  if (!st) return null
  const base = Math.min(width, height)
  const size = base * st.s
  const aspect =
    st.type === 'bubble' ? 0.5 : st.type === 'first' ? 0.34 : st.type === 'arrow' ? 0.55 : st.type === 'underline' ? 0.18 : 1
  return {
    cx: st.x * width,
    cy: st.y * height,
    w: size,
    h: size * aspect,
    size,
    aspect,
    x: st.x * width - size / 2,
    y: st.y * height - (size * aspect) / 2,
  }
}

function wrapStickerText(ctx, text, maxWidth, maxLines = 2) {
  const chars = Array.from(String(text || '').trim())
  const lines = []
  let cur = ''
  for (const ch of chars) {
    if (ctx.measureText(cur + ch).width <= maxWidth) {
      cur += ch
    } else {
      if (cur) lines.push(cur)
      cur = ch
      if (lines.length === maxLines) break
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur)
  if (lines.length === maxLines && chars.join('').length > lines.join('').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(1, lines[maxLines - 1].length - 1))}…`
  }
  return lines
}

const roundRectPath = (ctx, x, y, w, h, r) => {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

const STICKER_FONT =
  '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans CJK KR", "Malgun Gothic", system-ui, sans-serif'

function drawBubbleSticker(ctx, w, h, text) {
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#191f28'
  ctx.lineWidth = Math.max(2, w * 0.022)
  ctx.lineJoin = 'round'
  roundRectPath(ctx, -w / 2, -h / 2, w, h, h * 0.28)
  ctx.fill()
  ctx.stroke()
  // 꼬리 (아래 왼쪽)
  ctx.beginPath()
  ctx.moveTo(-w * 0.16, h / 2 - 1)
  ctx.lineTo(-w * 0.05, h / 2 + h * 0.28)
  ctx.lineTo(w * 0.04, h / 2 - 1)
  ctx.closePath()
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-w * 0.16, h / 2)
  ctx.lineTo(-w * 0.05, h / 2 + h * 0.28)
  ctx.lineTo(w * 0.04, h / 2)
  ctx.stroke()
  // 글자
  let fs = Math.max(12, h * 0.34)
  const maxW = w * 0.84
  ctx.fillStyle = '#191f28'
  for (let i = 0; i < 8; i += 1) {
    ctx.font = `800 ${fs}px ${STICKER_FONT}`
    const lines = wrapStickerText(ctx, text || ' ', maxW, 2)
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 1)
    if (widest <= maxW || fs <= 12) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const lh = fs * 1.12
      const startY = -((lines.length - 1) * lh) / 2
      lines.forEach((l, i) => ctx.fillText(l, 0, startY + i * lh + 1))
      return
    }
    fs -= Math.max(1, fs * 0.1)
  }
}

function drawStampSticker(ctx, size, text) {
  const r = size * 0.42
  ctx.save()
  ctx.strokeStyle = '#d9372b'
  ctx.lineWidth = Math.max(3, size * 0.055)
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = Math.max(1.5, size * 0.02)
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#d9372b'
  const fs = Math.max(12, size * 0.27)
  ctx.font = `900 ${fs}px ${STICKER_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text || '인증', 0, 1)
  ctx.restore()
}

function drawBestSticker(ctx, size, text) {
  const r = size * 0.46
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.46
    const ang = (Math.PI / 5) * i - Math.PI / 2
    const x = Math.cos(ang) * rad
    const y = Math.sin(ang) * rad
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = '#ffd43b'
  ctx.fill()
  ctx.strokeStyle = '#191f28'
  ctx.lineWidth = Math.max(2, size * 0.035)
  ctx.stroke()
  ctx.fillStyle = '#191f28'
  const fs = Math.max(10, size * 0.2)
  ctx.font = `900 ${fs}px ${STICKER_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text || 'BEST', 0, 1)
  ctx.restore()
}

function drawFirstSticker(ctx, w, h, text) {
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#d9372b'
  ctx.lineWidth = Math.max(2, h * 0.09)
  roundRectPath(ctx, -w / 2, -h / 2, w, h, h / 2)
  ctx.fill()
  ctx.stroke()
  let fs = Math.max(12, h * 0.5)
  const maxW = w * 0.82
  ctx.font = `900 ${fs}px ${STICKER_FONT}`
  while (fs > 10 && ctx.measureText(text || '첫 방문').width > maxW) {
    fs -= 1
    ctx.font = `900 ${fs}px ${STICKER_FONT}`
  }
  ctx.fillStyle = '#d9372b'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text || '첫 방문', 0, 1)
  ctx.restore()
}

function drawArrowSticker(ctx, w, h) {
  ctx.save()
  ctx.strokeStyle = '#ffd43b'
  ctx.fillStyle = '#ffd43b'
  ctx.lineWidth = Math.max(4, Math.min(w, h) * 0.12)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-w * 0.42, h * 0.34)
  ctx.quadraticCurveTo(w * 0.05, -h * 0.42, w * 0.4, -h * 0.12)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(w * 0.46, -h * 0.08)
  ctx.lineTo(w * 0.3, -h * 0.34)
  ctx.lineTo(w * 0.2, -h * 0.04)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawUnderlineSticker(ctx, w, h) {
  ctx.save()
  ctx.strokeStyle = '#ffd43b'
  ctx.lineWidth = Math.max(4, h * 0.7)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-w / 2, 0)
  ctx.lineTo(w / 2, 0)
  ctx.stroke()
  ctx.restore()
}

/** 스티커 전부를 그린다 — 미리보기(오버레이)와 860px 내보내기가 같은 함수를 쓴다. */
export function drawStickers(ctx, stickers, width, height, { selectedId = '' } = {}) {
  if (!ctx) return
  const list = normalizeStickers(stickers)
  list.forEach((st) => {
    const box = stickerBox(st, width, height)
    if (!box) return
    ctx.save()
    ctx.translate(box.cx, box.cy)
    ctx.rotate((st.rot * Math.PI) / 180)
    if (st.type === 'bubble') drawBubbleSticker(ctx, box.w, box.h, st.text)
    else if (st.type === 'stamp') drawStampSticker(ctx, box.w, st.text)
    else if (st.type === 'best') drawBestSticker(ctx, box.w, st.text)
    else if (st.type === 'first') drawFirstSticker(ctx, box.w, box.h, st.text)
    else if (st.type === 'arrow') drawArrowSticker(ctx, box.w, box.h)
    else if (st.type === 'underline') drawUnderlineSticker(ctx, box.w, box.h)
    ctx.restore()
    if (selectedId && st.id === selectedId) {
      ctx.save()
      ctx.translate(box.cx, box.cy)
      ctx.rotate((st.rot * Math.PI) / 180)
      ctx.strokeStyle = '#3182f6'
      ctx.lineWidth = Math.max(2, width / 300)
      ctx.setLineDash([Math.max(4, width / 120), Math.max(3, width / 200)])
      ctx.strokeRect(-box.w / 2, -box.h / 2, box.w, box.h)
      ctx.setLineDash([])
      // 오른쪽 아래 크기 조절 손잡이
      const hr = Math.max(6, width / 70)
      ctx.fillStyle = '#3182f6'
      ctx.beginPath()
      ctx.arc(box.w / 2, box.h / 2, hr, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  })
}

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    if (!src) {
      reject(new Error('사진 원본을 찾지 못했어요.'))
      return
    }
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('사진을 읽지 못했어요.'))
    if (typeof src === 'string') {
      img.src = src
      return
    }
    const url = URL.createObjectURL(src)
    img.onload = () => {
      resolve(img)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    img.src = url
  })

/**
 * 사진 하나를 보정·모자이크해서 다시 그린다.
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function drawEditedPhoto(photo, { maxWidth = BLOG_PHOTO.width } = {}) {
  const source = sourceOf(photo?.id) || photo?.src || photo?.thumb
  const image = await loadImage(source)
  const iw = image.naturalWidth || image.width || 1
  const ih = image.naturalHeight || image.height || 1
  const size = scaledSize(iw, ih, maxWidth)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이 브라우저에서는 사진을 고칠 수 없어요.')
  ctx.drawImage(image, 0, 0, size.width, size.height)
  const edit = normalizeEdit(photo?.edit)
  if (hasEdit(edit)) {
    if (edit.on || edit.mosaic.length) {
      const pixels = ctx.getImageData(0, 0, size.width, size.height)
      editPixels(pixels, edit)
      ctx.putImageData(pixels, 0, 0)
    }
    // 꾸미기 스티커는 보정·모자이크 위에 얹는다 (860px 내보내기에도 그대로 포함)
    if (edit.stickers.length) drawStickers(ctx, edit.stickers, size.width, size.height)
  }
  return canvas
}

/** 보정한 사진을 data URL로 (복사·저장·썸네일 갱신에 쓴다) */
export async function photoDataUrl(photo, { maxWidth = BLOG_PHOTO.width, quality = BLOG_PHOTO.quality } = {}) {
  const canvas = await drawEditedPhoto(photo, { maxWidth })
  return canvas.toDataURL('image/jpeg', quality)
}

/** 내려받을 파일 이름 — 순서 번호 + 설명 */
export function photoFileName(photo, index = 0) {
  const base = String(photo?.name || '사진')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .slice(0, 40)
  const caption = String(photo?.caption || '')
    .replace(/[\\/:*?"<>|\n]/g, ' ')
    .trim()
    .slice(0, 30)
  const seq = String(index + 1).padStart(2, '0')
  return `${seq}_${caption || base || '사진'}.jpg`
}

/** 대표사진(★)을 맨 앞 번호로 — 저장 파일명 목록 ('01_상호_썸네일.jpg', '02_…'). */
export function orderedPhotoNames(photos = [], { store = '' } = {}) {
  const list = Array.isArray(photos) ? photos.slice() : []
  const at = list.findIndex((p) => p && p.starred)
  if (at > 0) {
    const [star] = list.splice(at, 1)
    list.unshift(star)
  }
  const cleanStore = String(store || '')
    .replace(/[\\/:*?"<>|\s]/g, '')
    .slice(0, 14)
  return list.map((photo, i) => {
    if (i === 0 && cleanStore) return `01_${cleanStore}_썸네일.jpg`
    return photoFileName({ ...photo, caption: i === 0 && cleanStore ? cleanStore : photo?.caption }, i)
  })
}

/** 서식 복사 HTML에 넣는 사진 스타일 — PC에서 사진이 거대하게 터지지 않게 */
export const photoImgStyle = () =>
  `display:block;max-width:100%;width:${BLOG_PHOTO.htmlWidth}px;height:auto;margin:12px auto;border-radius:6px;`
