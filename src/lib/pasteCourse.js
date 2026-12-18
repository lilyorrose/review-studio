// '붙여넣기 5분 코스' — 네이버 원격 저장·자동 발행이 안 되니, 붙여넣기 전 준비를 순서로 묶는다.
//
//  1. 제목 복사
//  2. 본문 서식 복사 (인용구·사진 자리)
//  3. 사진 저장 — ★대표사진을 맨 앞(01_…)으로, 올린 순서대로 02_… 파일명
//  4. 대표 썸네일 저장 → 네이버 글쓰기에서 '대표사진'으로 지정
//  5. 해시태그 복사 → 글쓰기 창 열기
import { orderPhotosForSave } from './photo.js'
import { BLOG_PHOTO, orderedPhotoNames, photoDataUrl } from './photoEdit.js'
import { titleInfo } from './checks.js'
import { downloadDataUrl } from './clipboard.js'

/** 사진 저장 순서와 파일명 — ★대표사진이 01번 */
export function pasteCoursePhotoFiles(campaign) {
  const ordered = orderPhotosForSave(campaign?.photos || [])
  const store = campaign?.business?.name || ''
  const names = orderedPhotoNames(ordered, { store })
  return ordered.map((photo, i) => ({ photo, name: names[i], index: i }))
}

/** 5단계 안내 데이터 — 화면과 시험이 같이 쓴다 */
export function pasteCourseSteps(campaign) {
  const draft = campaign?.draft || {}
  const photos = (campaign?.photos || []).length
  const files = pasteCoursePhotoFiles(campaign)
  const title = String(draft.title || '').trim()
  const info = titleInfo(title)
  const hasBody = Boolean(String(draft.body || '').trim())
  const hasTags = Boolean(String(draft.hashtags || '').trim())
  const thumbSaved = Boolean(campaign?.thumb?.saved)
  const store = String(campaign?.business?.name || '상호').trim() || '상호'
  const titleDesc = !title
    ? '제목 없음'
    : info.length > info.max
    ? `${info.length}/25자 · 25자 넘음`
    : `${info.length}/25자${info.ok ? ' · 규칙 통과' : ''}`
  return [
    {
      n: 1,
      key: 'title',
      label: '제목 복사',
      desc: titleDesc,
      done: Boolean(title) && info.ok,
    },
    {
      n: 2,
      key: 'body',
      label: '본문 서식 복사',
      desc: hasBody ? '인용구·사진 자리·정리 카드 자리까지 서식 그대로' : '본문 없음',
      done: hasBody,
    },
    {
      n: 3,
      key: 'photos',
      label: '사진 저장 (01_… 순서)',
      desc: photos
        ? `${photos}장 · ${files[0]?.name || ''}${files.length > 1 ? ` … ${files[files.length - 1].name}` : ''}`
        : '올린 사진 없음 (Step1 사진 먼저에서 올려 주세요)',
      done: photos > 0,
    },
    {
      n: 4,
      key: 'thumb',
      label: '대표 썸네일 저장 → 네이버 대표사진 지정',
      desc: thumbSaved
        ? `${store}_썸네일.jpg 저장함 ✓`
        : `${store}_썸네일.jpg — 저장한 뒤 글쓰기에서 '대표사진'으로 지정`,
      done: thumbSaved,
    },
    {
      n: 5,
      key: 'hashtags',
      label: '해시태그 복사 → 글쓰기 창 열기',
      desc: hasTags ? '해시태그를 복사하고 글쓰기 창으로' : '해시태그 없음',
      done: hasTags,
    },
  ]
}

/**
 * 사진을 순서대로 저장한다 (가로 860px).
 * ★대표사진이 01번 — 파일명은 '01_상호_썸네일.jpg', '02_…' 순서.
 */
export async function saveOrderedPhotos(campaign, { delayMs = 220, onProgress } = {}) {
  const files = pasteCoursePhotoFiles(campaign)
  let saved = 0
  for (let i = 0; i < files.length; i += 1) {
    const { photo, name } = files[i]
    try {
      const dataUrl = await photoDataUrl(photo, { maxWidth: BLOG_PHOTO.width, quality: BLOG_PHOTO.quality })
      if (downloadDataUrl(name, dataUrl)) saved += 1
      if (typeof onProgress === 'function') onProgress(i + 1, files.length)
    } catch (err) {
      // 이 사진은 건너뛴다
    }
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
  return saved
}
