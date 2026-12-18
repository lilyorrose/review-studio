// 보관함(저장본)에 사진을 함께 담는 규칙
//
// 예전 저장본은 글자만 담아서, 보관함에서 불러오면 사진이 사라졌다.
// 이제 저장본에 사진 미리보기(thumb)를 같이 담고, 불러올 때 그대로 되살린다.
//
// 지켜야 할 것
//  1) 사진이 없는 예전 저장본을 불러와도 지금 캠페인의 사진을 지우지 않는다. (하위 호환)
//  2) 저장 공간이 모자라면 사진을 뺀 저장본이라도 글은 남기고, 사진을 못 담았다고 알린다.
//  3) 원본 사진 파일은 담지 않는다 — 미리보기(작은 data URL)만.

import { normalizeMedia } from './media.js'

/** 저장본에 담을 사진(미리보기) 목록 — photo 모드의 photos도 같은 모양으로 맞춘다. */
export function snapshotPhotos(campaign) {
  const photos = Array.isArray(campaign?.photos) ? campaign.photos : []
  return photos
    .filter((p) => p && typeof p === 'object')
    .slice(0, 30)
    .map((p, i) => ({
      id: String(p.id || `p${i}`),
      name: String(p.name || ''),
      caption: String(p.caption || ''),
      note: String(p.note || ''),
      starred: Boolean(p.starred),
      thumb: String(p.thumb || ''),
      w: Number(p.w) || 0,
      h: Number(p.h) || 0,
      edit: p.edit || null,
    }))
}

/** 캠페인 → 보관함 저장본 한 벌 */
export function makeVersion(campaign, { id = '', savedAt = new Date().toISOString() } = {}) {
  const media = normalizeMedia(campaign?.media)
  const photos = snapshotPhotos(campaign)
  return {
    id,
    campaignId: campaign?.id || '',
    campaignName: campaign?.name || '',
    mode: campaign?.mode || 'review',
    title: campaign?.draft?.title || '',
    body: campaign?.draft?.body || '',
    hashtags: campaign?.draft?.hashtags || '',
    extras: campaign?.extras,
    checklist: campaign?.checklist,
    media,
    photos,
    photoCount: media.length + photos.length,
    savedAt,
  }
}

/** 사진만 뺀 저장본 — 저장 공간이 모자랄 때 글은 살린다. */
export const withoutPhotos = (version) => ({
  ...version,
  media: [],
  photos: [],
  photoCount: 0,
  photosDropped: true,
})

/** 불러온 저장본을 지금 캠페인에 얹는다. 저장본에 사진이 없으면 지금 사진을 그대로 둔다. */
export function applyVersion(campaign, version) {
  const next = {
    ...campaign,
    draft: {
      ...campaign.draft,
      title: version.title || '',
      body: version.body || '',
      hashtags: version.hashtags || '',
    },
    extras: version.extras || campaign.extras,
    checklist: version.checklist || campaign.checklist,
    savedAt: new Date().toISOString(),
  }
  if (Array.isArray(version.media)) next.media = normalizeMedia(version.media)
  if (Array.isArray(version.photos)) next.photos = snapshotPhotos({ photos: version.photos })
  return next
}

export const versionPhotoText = (version) => {
  const count = Number(version?.photoCount) || 0
  if (count > 0) return `사진 ${count}장 함께`
  return version?.photosDropped ? '사진은 용량 때문에 빠짐' : ''
}
