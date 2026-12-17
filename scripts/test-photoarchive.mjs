// 체험단 리뷰 사진 저장·복원 시험
// 실행: node scripts/test-photoarchive.mjs
//
// 확인하는 것
//  1) 2단계에서 올린 사진 미리보기가 캠페인에 저장되고, 다시 열어도 남는다
//  2) 사진이 없는 예전 글도 그대로 열린다 (하위 호환)
//  3) 저장 공간이 모자라면 조용히 성공한 척하지 않고 실패를 알린다
//  4) 보관함 저장본에 사진이 함께 담기고, 불러오면 되살아난다
import assert from 'node:assert/strict'
import {
  defaultState,
  newCampaign,
  normalizeState,
  saveState,
  stateBytes,
  withCampaignPatch,
  isQuotaError,
  byteSize,
  STORAGE_KEY,
  STORAGE_BUDGET,
} from '../src/lib/store.js'
import { MAX_MEDIA, mediaCountText, mediaBytes, normalizeMedia, readMediaFiles } from '../src/lib/media.js'
import { applyVersion, makeVersion, snapshotPhotos, versionPhotoText, withoutPhotos } from '../src/lib/archive.js'

let pass = 0
const results = []
async function check(name, fn) {
  try {
    await fn()
    pass += 1
    results.push(`✅ ${name}`)
  } catch (err) {
    results.push(`❌ ${name}\n   ${err.message}`)
    process.exitCode = 1
  }
}

// 브라우저 localStorage 대신 쓰는 가짜 저장소
function fakeStorage({ throwOn = null } = {}) {
  const map = new Map()
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (throwOn) throw throwOn
      map.set(k, String(v))
    },
    removeItem: (k) => map.delete(k),
  }
}
const quotaError = () => {
  const err = new Error('quota')
  err.name = 'QuotaExceededError'
  err.code = 22
  return err
}

const THUMB_A = 'data:image/jpeg;base64,' + 'A'.repeat(1200)
const THUMB_B = 'data:image/jpeg;base64,' + 'B'.repeat(800)
const mediaA = { id: 'm1', name: '메뉴.jpg', type: 'image', thumb: THUMB_A, w: 1200, h: 800 }
const mediaB = { id: 'm2', name: '영상.webm', type: 'video', thumb: THUMB_B, w: 640, h: 360 }

const campaignWith = (patch = {}) =>
  newCampaign({ id: 'c1', name: '시험 캠페인', mode: 'review', ...patch })

/* ---------------------------------------------------------------- */
/* 1. 저장 모양                                                       */
/* ---------------------------------------------------------------- */
await check('새 캠페인은 사진 목록(media)이 비어 있다', () => {
  const c = newCampaign()
  assert.deepEqual(c.media, [])
})

await check('예전에 저장한 글(media 칸 없음)도 그대로 열린다', () => {
  const old = {
    version: 2,
    campaigns: [
      {
        id: 'old1',
        name: '예전 글',
        mode: 'review',
        draft: { title: '제목', body: '본문 [사진] 자리', hashtags: '#태그' },
        conditions: { keywords: ['포항 맛집'] },
        step: 2,
      },
    ],
    activeId: 'old1',
  }
  const st = normalizeState(old)
  const c = st.campaigns[0]
  assert.equal(c.draft.title, '제목')
  assert.equal(c.conditions.keywords[0], '포항 맛집')
  assert.deepEqual(c.media, [])
  assert.deepEqual(c.photos, [])
})

await check('사진 항목은 정해진 모양으로 다듬어진다', () => {
  const list = normalizeMedia([mediaA, { name: '이름만' }, null, '글자'])
  assert.equal(list.length, 2)
  assert.deepEqual(list[1].type, 'image')
  assert.equal(list[1].thumb, '')
  assert.equal(list[0].w, 1200)
})

await check('사진은 최대 20개까지만 남는다', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, thumb: THUMB_B }))
  assert.equal(normalizeMedia(many).length, MAX_MEDIA)
  assert.equal(MAX_MEDIA, 20)
})

await check('올린 순서가 그대로 저장된다', () => {
  const list = normalizeMedia([mediaA, mediaB])
  assert.deepEqual(list.map((m) => m.id), ['m1', 'm2'])
})

await check('저장된 글을 다시 읽어도 사진 미리보기가 남아 있다', () => {
  const st = defaultState()
  st.campaigns.push(campaignWith({ media: [mediaA, mediaB] }))
  const back = normalizeState(JSON.parse(JSON.stringify(st)))
  const c = back.campaigns.find((x) => x.id === 'c1')
  assert.equal(c.media.length, 2)
  assert.equal(c.media[0].thumb, THUMB_A)
  assert.equal(c.media[1].type, 'video')
})

await check('사진이 늘면 저장 크기도 는다', () => {
  const a = stateBytes(withCampaignPatch(defaultState(), () => ({ media: [] })))
  const b = stateBytes(withCampaignPatch(defaultState(), () => ({ media: [mediaA, mediaB] })))
  assert.ok(b > a)
  assert.ok(mediaBytes([mediaA, mediaB]) === THUMB_A.length + THUMB_B.length)
})

await check('사진 개수 안내 문구', () => {
  assert.equal(mediaCountText([]), '사진 0장')
  assert.equal(mediaCountText([mediaA]), '사진 1장')
  assert.equal(mediaCountText([mediaA, mediaB]), '사진 1장 · 동영상 1개')
})

/* ---------------------------------------------------------------- */
/* 2. 캠페인에 반영하기                                                */
/* ---------------------------------------------------------------- */
await check('사진을 캠페인에 넣으면 저장 시각·수정 시각이 함께 바뀐다', () => {
  const before = defaultState()
  const c0 = before.campaigns[0]
  const next = withCampaignPatch(before, () => ({ media: [mediaA] }))
  const c1 = next.campaigns.find((c) => c.id === before.activeId)
  assert.equal(c1.media.length, 1)
  assert.notEqual(c1.updatedAt, c0.updatedAt)
  assert.equal(c1.sample, false)
})

await check('사진을 넣어도 다른 캠페인은 건드리지 않는다', () => {
  const st = defaultState()
  st.campaigns.push(campaignWith())
  const next = withCampaignPatch({ ...st, activeId: 'c1' }, () => ({ media: [mediaA] }))
  assert.equal(next.campaigns.find((c) => c.id !== 'c1').media?.length || 0, 0)
  assert.equal(next.campaigns.find((c) => c.id === st.campaigns[0].id), st.campaigns[0])
})

/* ---------------------------------------------------------------- */
/* 3. 저장 실패 — 성공한 척하지 않는다                                  */
/* ---------------------------------------------------------------- */
await check('저장 공간이 모자라면 quota로 알린다', () => {
  globalThis.localStorage = fakeStorage({ throwOn: quotaError() })
  const res = saveState(defaultState())
  assert.equal(res.ok, false)
  assert.equal(res.reason, 'quota')
  delete globalThis.localStorage
})

await check('다른 저장 오류는 unknown으로 알린다', () => {
  globalThis.localStorage = fakeStorage({ throwOn: new Error('막힘') })
  const res = saveState(defaultState())
  assert.equal(res.ok, false)
  assert.equal(res.reason, 'unknown')
  delete globalThis.localStorage
})

await check('저장에 실패하면 예전 저장본이 그대로 남는다', () => {
  const store = fakeStorage()
  globalThis.localStorage = store
  const first = saveState(defaultState())
  assert.equal(first.ok, true)
  const old = store.getItem(STORAGE_KEY)
  globalThis.localStorage = fakeStorage({ throwOn: quotaError() })
  globalThis.localStorage.map.set(STORAGE_KEY, old) // 같은 저장소를 흉내
  const second = saveState(withCampaignPatch(defaultState(), () => ({ media: [mediaA] })))
  assert.equal(second.ok, false)
  assert.equal(store.getItem(STORAGE_KEY), old)
  delete globalThis.localStorage
})

await check('저장에 성공하면 이 기기에 실제로 들어간다', () => {
  const store = fakeStorage()
  globalThis.localStorage = store
  const st = withCampaignPatch(defaultState(), () => ({ media: [mediaA] }))
  const res = saveState(st)
  assert.equal(res.ok, true)
  const saved = JSON.parse(store.getItem(STORAGE_KEY))
  const c = saved.campaigns.find((x) => x.id === saved.activeId)
  assert.equal(c.media.length, 1)
  delete globalThis.localStorage
})

await check('브라우저 밖(저장소 없음)에서는 no-storage로 알린다', () => {
  const res = saveState(defaultState())
  assert.equal(res.ok, false)
  assert.equal(res.reason, 'no-storage')
})

await check('용량 오류 종류를 알아본다', () => {
  assert.equal(isQuotaError(quotaError()), true)
  const e2 = new Error('x')
  e2.name = 'NS_ERROR_DOM_QUOTA_REACHED'
  assert.equal(isQuotaError(e2), true)
  assert.equal(isQuotaError(new Error('그냥 오류')), false)
  assert.equal(isQuotaError(null), false)
})

await check('저장 한도는 5MB보다 여유 있게 잡혀 있다', () => {
  assert.ok(STORAGE_BUDGET < 5_000_000)
  assert.ok(STORAGE_BUDGET > 3_000_000)
})

await check('byteSize는 한글도 바이트로 센다', () => {
  assert.equal(byteSize('ab'), 2)
  assert.ok(byteSize('가나다') >= 6)
})

/* ---------------------------------------------------------------- */
/* 4. 보관함 저장본에 사진 담기                                        */
/* ---------------------------------------------------------------- */
const sampleCampaign = () =>
  campaignWith({
    media: [mediaA, mediaB],
    draft: { title: '제목', body: '본문 [사진] 자리', hashtags: '#태그', titleCandidates: [] },
  })

await check('저장본에 사진 미리보기가 함께 담긴다', () => {
  const v = makeVersion(sampleCampaign(), { id: 'v1', savedAt: '2026-12-17T10:00:00.000Z' })
  assert.equal(v.id, 'v1')
  assert.equal(v.media.length, 2)
  assert.equal(v.media[0].thumb, THUMB_A)
  assert.equal(v.photoCount, 2)
  assert.equal(v.body, '본문 [사진] 자리')
})

await check('사진 넣고 쓰기(photos)도 저장본에 담긴다', () => {
  const c = campaignWith({ mode: 'photo', photos: [{ id: 'p1', name: 'a.jpg', thumb: THUMB_A, caption: '메뉴' }] })
  const v = makeVersion(c, { id: 'v2' })
  assert.equal(v.photos.length, 1)
  assert.equal(v.photoCount, 1)
})

await check('사진만 빼고 글은 남기는 저장본', () => {
  const v = makeVersion(sampleCampaign(), { id: 'v3' })
  const lean = withoutPhotos(v)
  assert.deepEqual(lean.media, [])
  assert.deepEqual(lean.photos, [])
  assert.equal(lean.photoCount, 0)
  assert.equal(lean.photosDropped, true)
  assert.equal(lean.body, v.body)
})

await check('저장본 설명 문구', () => {
  const v = makeVersion(sampleCampaign(), { id: 'v4' })
  assert.equal(versionPhotoText(v), '사진 2장 함께')
  assert.equal(versionPhotoText(withoutPhotos(v)), '사진은 용량 때문에 빠짐')
  assert.equal(versionPhotoText({}), '')
})

await check('저장본을 불러오면 사진도 되살아난다', () => {
  const c = campaignWith({ media: [] })
  const v = makeVersion(sampleCampaign(), { id: 'v5' })
  const restored = applyVersion(c, v)
  assert.equal(restored.media.length, 2)
  assert.equal(restored.media[1].thumb, THUMB_B)
  assert.equal(restored.draft.body, '본문 [사진] 자리')
})

await check('사진이 없는 예전 저장본을 불러와도 지금 사진은 지워지지 않는다', () => {
  const c = campaignWith({ media: [mediaB] })
  const oldVersion = { campaignId: 'c1', title: '옛 제목', body: '옛 본문', hashtags: '' }
  const restored = applyVersion(c, oldVersion)
  assert.equal(restored.draft.title, '옛 제목')
  assert.equal(restored.media.length, 1)
  assert.equal(restored.media[0].id, 'm2')
})

await check('불러오기는 원래 캠페인 객체를 바꾸지 않는다', () => {
  const c = campaignWith({ media: [mediaA] })
  const snapshot = JSON.stringify(c)
  applyVersion(c, makeVersion(campaignWith({ media: [] }), { id: 'v6' }))
  assert.equal(JSON.stringify(c), snapshot)
})

await check('사진 목록을 스냅샷으로 만들 때 원본을 건드리지 않는다', () => {
  const c = campaignWith({ photos: [{ id: 'p1', name: 'a.jpg', thumb: THUMB_A }] })
  const snap = snapshotPhotos(c)
  snap[0].thumb = 'x'
  assert.equal(c.photos[0].thumb, THUMB_A)
})

/* ---------------------------------------------------------------- */
/* 5. 화면 없이 확인하는 부분                                           */
/* ---------------------------------------------------------------- */
await check('브라우저 밖에서는 사진을 읽지 않고 넘어간다 (오류 없음)', async () => {
  const res = await readMediaFiles([])
  assert.deepEqual(res.media, [])
  assert.equal(res.skipped, 0)
  assert.equal(res.notImage, 0)
})

await check('사진 파일이 아니면 notImage로 센다', async () => {
  const res = await readMediaFiles([{ type: 'text/plain', name: 'a.txt' }], { existing: 0 })
  assert.equal(res.media.length, 0)
  assert.equal(res.notImage, 1)
})

await check('이미 20개면 더 읽지 않고 skipped로 센다', async () => {
  const res = await readMediaFiles([{ type: 'image/jpeg', name: 'a.jpg' }], { existing: MAX_MEDIA })
  assert.equal(res.media.length, 0)
  assert.equal(res.skipped, 1)
})

/* ---------------------------------------------------------------- */
const failed = results.filter((r) => r.startsWith('❌'))
console.log(results.join('\n'))
console.log(`\n사진 저장·복원 시험 ${pass}건 통과${failed.length ? ` · ${failed.length}건 실패` : ''}`)
