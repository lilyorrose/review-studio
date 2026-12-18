// '사진 넣고 쓰기' 모드의 사진 도구
//
// 원칙
// 1) 사진은 이 브라우저 안에서만 쓴다. 서버로 올리지 않고, 미리보기용 작은 썸네일만 남긴다.
// 2) 올린 순서가 글의 순서다 — [사진] 자리도 같은 순서로 나간다.
// 3) 캡션은 내가 적은 말만 쓴다. 캡션이 없으면 사진을 본 것처럼 묘사하지 않는다.
//    (내장 생성기는 캡션·소감·업체 정보만 사실로 쓴다)
// 4) 보정·모자이크(edit)는 값만 저장한다. 화면 미리보기는 보정을 걸어 다시 그려서 보여 준다.
import {
  BLOG_PHOTO,
  autoEdit,
  editPixels,
  hasEdit,
  normalizeEdit,
  photoDataUrl,
  photoFileName,
  rememberSource,
  sourceOf,
} from './photoEdit.js'

export const MAX_PHOTOS = 30

// 저장 공간(localStorage 5MB)을 아끼려고 긴 쪽 420px · JPEG 62%로 줄여 둔다.
export const THUMB = { max: BLOG_PHOTO.thumb.max, quality: BLOG_PHOTO.thumb.quality }

let seq = 0
const photoId = () =>
  `p${Date.now().toString(36)}${(seq += 1).toString(36)}${Math.random().toString(36).slice(2, 4)}`

export const newPhoto = (patch = {}) => ({
  id: photoId(),
  name: '',
  caption: '', // 내가 적은 한 줄 설명 (예: 대표 메뉴 클로즈업)
  note: '', // 사진별 소감 — 이 사진에서 하고 싶은 말 (1~3문장, 말하기로도 붙는다)
  starred: false, // 대표사진(★) — 썸네일 배경으로 쓰인다 (한 장만)
  thumb: '', // 미리보기용 data URL (작은 크기)
  w: 0,
  h: 0,
  edit: autoEdit(), // 새 사진은 자동 보정이 켜진 채로 온다 (한 번에 끌 수 있다)
  ...patch,
})

// 캡션·파일명에서 사진이 어느 자리인지 가늠한다. (맞히지 못하면 '' — 지어내지 않는다)
const GROUP_RULES = [
  [
    'interior',
    /내부|실내|홀|자리|좌석|테이블|룸|인테리어|조명|분위기|창가|카운터|대기|소품|교실|경기장|매장\s*안/,
  ],
  [
    'menu',
    /메뉴|가격|음식|요리|커피|음료|디저트|빵|케이크|접시|한\s*상|반찬|소스|국물|고기|회|술|시술|제품|상품|교재|학습지|시간표|안내문|영수증/,
  ],
  ['experience', /먹는|마시는|시술\s*중|게임(을|하는| 중)|체험|사용|착용|모습|플레이|수업|상담|데코|세팅/],
  ['exterior', /외관|간판|입구|정문|건물|주차|골목|엘리베이터|복도|테라스|야외|풍경|층/],
]

export function classifyPhoto(photo) {
  const text = `${photo?.caption || ''} ${photo?.name || ''}`
  if (!text.trim()) return ''
  const hit = GROUP_RULES.find(([, re]) => re.test(text))
  return hit ? hit[0] : ''
}

/**
 * 사진을 글의 자리(외관·내부·메뉴·직접 경험)로 나눈다.
 * 올린 순서를 절대 거스르지 않는다 — 앞 사진이 뒤 자리로 가면, 뒤 사진도 그 자리에 머문다.
 * (본문의 [사진 1]·[사진 2]가 뒤죽박죽 섞이지 않게)
 */
export function groupPhotos(photos = []) {
  const groups = { exterior: [], interior: [], menu: [], experience: [], extra: [] }
  const order = ['exterior', 'interior', 'menu', 'experience']
  let cursor = 0
  photos.forEach((photo, index) => {
    const ideal = order.indexOf(classifyPhoto(photo))
    if (ideal >= 0) cursor = Math.max(cursor, ideal)
    groups[order[cursor]].push({ photo, index })
  })
  order.forEach((key) => groups[key].sort((a, b) => a.index - b.index))
  return groups
}

/** 사진 목록을 프롬프트·화면에 그대로 옮길 수 있는 줄로 만든다. */
export function photoListText(photos = []) {
  if (!photos.length) return '(올린 사진 없음)'
  return photos
    .map((p, i) => {
      const note = String(p.note || '').trim()
      return `${i + 1}. ${p.name || '사진'}${p.caption ? ` — ${p.caption}` : ' — 캡션 없음'}${
        note ? ` / 소감: ${note}` : ''
      }`
    })
    .join('\n')
}

/** 사진별 소감을 메모에 붙일 줄로 만든다. — '- 사진 1(대표 메뉴): 국물이 진해요' */
export function photoNoteLines(photos = []) {
  return (Array.isArray(photos) ? photos : [])
    .map((p, i) => {
      const note = String(p?.note || '').trim()
      if (!note) return ''
      const cap = captionOf(p)
      return `- 사진 ${i + 1}${cap ? `(${cap})` : ''}: ${note}`
    })
    .filter(Boolean)
}

/** 기존 방문 메모 뒤에 사진별 소감을 안 겹치게 이어 붙인다. */
export function mergePhotoNotes(memo, photos = []) {
  const base = String(memo || '').trim()
  const lines = photoNoteLines(photos).filter((line) => !base.includes(line))
  return [base, ...lines].filter(Boolean).join('\n')
}

/** 대표사진(★)을 맨 앞으로 — 내보낼 때 01번이 대표가 된다. */
export function orderPhotosForSave(photos = []) {
  const list = Array.isArray(photos) ? photos.slice() : []
  const at = list.findIndex((p) => p && p.starred)
  if (at > 0) {
    const [star] = list.splice(at, 1)
    list.unshift(star)
  }
  return list
}

export const captionOf = (photo) => String(photo?.caption || '').trim()

/** 사진을 한 칸 앞·뒤로 옮긴다. (0보다 작거나 끝을 넘으면 그대로) */
export function movePhoto(photos, index, delta) {
  const to = index + delta
  if (to < 0 || to >= photos.length) return photos
  const next = photos.slice()
  const [item] = next.splice(index, 1)
  next.splice(to, 0, item)
  return next
}

/* ------------------------------------------------------------------ */
/* 파일 읽기 — 브라우저에서만 동작 (테스트는 이 함수를 부르지 않는다)          */
/* ------------------------------------------------------------------ */

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('이미지를 읽지 못했어요.'))
    img.src = url
  })
}

async function readOne(file) {
  const base = newPhoto({ name: file.name || '사진' })
  if (typeof document === 'undefined') return base
  // 원본은 메모리에만 남겨 둔다 — 내보낼 때(가로 860px) 다시 그려야 해서.
  rememberSource(base.id, file)
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const w = img.naturalWidth || img.width || 0
    const h = img.naturalHeight || img.height || 0
    const scale = Math.min(1, THUMB.max / Math.max(w || 1, h || 1))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    // 미리보기도 보정·모자이크를 걸어 둔다 — 저장할 결과와 같은 모습으로 보이게.
    if (hasEdit(base.edit)) {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
      editPixels(pixels, base.edit)
      ctx.putImageData(pixels, 0, 0)
    }
    const thumb = canvas.toDataURL('image/jpeg', THUMB.quality)
    return { ...base, thumb, w, h }
  } catch (err) {
    return base
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * 보정·모자이크를 바꾼 뒤 미리보기를 다시 그린다.
 * 원본이 메모리에 있으면 원본에서(깨끗하게), 없으면 지금 미리보기에서 다시 그린다.
 */
export async function refreshThumb(photo) {
  const next = { ...photo, edit: normalizeEdit(photo?.edit) }
  const source = sourceOf(next.id)
  if (!source || typeof document === 'undefined') return next
  try {
    const url = await photoDataUrl(next, { maxWidth: THUMB.max, quality: THUMB.quality })
    return { ...next, thumb: url }
  } catch (err) {
    return next
  }
}

/** 사진 한 장을 블로그 크기(가로 860px)로 내보낸다. */
export async function exportPhoto(photo, index = 0) {
  const dataUrl = await photoDataUrl(photo, { maxWidth: BLOG_PHOTO.width, quality: BLOG_PHOTO.quality })
  return { name: photoFileName(photo, index), dataUrl, width: BLOG_PHOTO.width }
}

/**
 * 사진 파일을 읽어 썸네일과 원본 기억을 만든다.
 * @returns {{ photos: object[], skipped: number, notImage: number }}
 */
export async function readPhotoFiles(fileList, { existing = 0 } = {}) {
  const files = Array.from(fileList || [])
  const images = files.filter((f) => /^image\//.test(f.type || ''))
  const room = Math.max(0, MAX_PHOTOS - existing)
  const picked = images.slice(0, room)
  const photos = []
  for (const file of picked) {
    photos.push(await readOne(file)) // 순서를 지키려고 한 장씩 읽는다
  }
  return {
    photos,
    skipped: images.length - picked.length,
    notImage: files.length - images.length,
  }
}
