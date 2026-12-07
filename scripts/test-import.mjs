// 리뷰노트 확장 → 0단계 가져오기 검증 (해시 디코딩·안내문 조립·조건 병합)
// 실행: node scripts/test-import.mjs
import assert from 'node:assert/strict'
import {
  encodeImportPayload,
  decodeImportToken,
  readImportToken,
  normalizeImportPayload,
  composeNoticeText,
  importPayloadToPatch,
  importSummaryText,
  readImportMessage,
  findSameCampaign,
} from '../src/lib/importBridge.js'
import { newCampaign, normalizeState, defaultState } from '../src/lib/store.js'

let pass = 0
const results = []
function check(name, fn) {
  try {
    fn()
    pass += 1
    results.push(`✅ ${name}`)
  } catch (err) {
    results.push(`❌ ${name}\n   ${err.message}`)
    process.exitCode = 1
  }
}

const PAYLOAD = {
  v: 1,
  source: 'reviewnote',
  sourceLabel: '리뷰노트',
  sourceUrl: 'https://www.reviewnote.co.kr/campaigns/1590441',
  campaignId: '1590441',
  title: '[포항] 퐝물회 2인 물회 세트 체험단',
  businessName: '퐝물회',
  offer: '물회 2인 세트\n오징어통숙회 (35,000원 상당)',
  keywords: ['포항 물회 맛집', '퐝물회', '포항 물회'],
  hashtags: ['포항물회', '퐝물회'],
  placeLink: 'https://naver.me/GabcdEFG',
  productLink: 'https://smartstore.naver.com/pung/123',
  address: '경북 포항시 북구 해안로 12',
  region: '포항',
  type: '방문형',
  channel: '블로그',
  applyEnd: '2026-12-20T14:59:59.999Z',
  deadline: '2026-12-31T14:59:59.999Z',
  visitWindow: '2026-12-10 ~ 2026-12-24',
  missionText:
    '블로그 리뷰 1,500자 이상 작성해 주세요.\n사진 15장 이상 첨부, 네이버 지도 첨부, 동영상 1개 이상, 공정위 문구 필수입니다.',
  capturedAt: '2026-12-07T13:40:00.000Z',
}

check('해시 토큰을 만들고 그대로 읽는다 (한글 포함)', () => {
  const token = encodeImportPayload(PAYLOAD)
  assert.ok(token.length > 100)
  assert.match(token, /^[A-Za-z0-9_-]+$/)
  const back = decodeImportToken(token)
  assert.equal(back.title, PAYLOAD.title)
  assert.deepEqual(back.keywords, PAYLOAD.keywords)
})

check('주소 해시에서 import 토큰만 뽑는다', () => {
  const token = encodeImportPayload({ title: '테스트' })
  assert.equal(readImportToken(`#import=${token}`), token)
  assert.equal(readImportToken(`#/studio`), '')
  assert.equal(readImportToken(''), '')
})

check('깨진 토큰은 null 로 돌려준다', () => {
  assert.equal(decodeImportToken('@@@not-base64@@@'), null)
  assert.equal(decodeImportToken(''), null)
  assert.equal(decodeImportToken('a'.repeat(500000)), null)
})

check('받은 값을 화이트리스트로 정리한다', () => {
  const p = normalizeImportPayload({
    ...PAYLOAD,
    keywords: ['  포항 물회 맛집 ', '포항 물회 맛집', '', '포항 물회'],
    applyEnd: '2026-12-20T14:59:59.999Z',
    hashtags: ['#포항물회', '포항물회', '퐝물회'],
    evil: '<script>',
  })
  assert.deepEqual(p.keywords, ['포항 물회 맛집', '포항 물회'])
  assert.deepEqual(p.hashtags, ['#포항물회', '#퐝물회'])
  assert.equal(p.applyEnd, '2026-12-20')
  assert.equal(p.evil, undefined)
})

check('빈 값은 받지 않는다', () => {
  assert.equal(normalizeImportPayload(null), null)
  assert.equal(normalizeImportPayload({}), null)
  assert.equal(normalizeImportPayload({ unrelated: 1 }), null)
})

check('안내문 글을 파서가 읽는 모양으로 조립한다', () => {
  const text = composeNoticeText(normalizeImportPayload(PAYLOAD))
  assert.match(text, /업체명: 퐝물회/)
  assert.match(text, /제공 내역: 물회 2인 세트 \/ 오징어통숙회/)
  assert.match(text, /필수 키워드: 포항 물회 맛집, 퐝물회, 포항 물회/)
  assert.match(text, /리뷰 마감: 2026-12-31/)
  assert.match(text, /방문 주소: 경북 포항시 북구 해안로 12/)
  assert.match(text, /1,500자 이상/)
})

check('가져온 값이 0단계 조건으로 들어간다', () => {
  const patch = importPayloadToPatch(newCampaign(), PAYLOAD)
  assert.equal(patch.name, PAYLOAD.title)
  assert.equal(patch.step, 0)
  assert.equal(patch.campaignLink, PAYLOAD.sourceUrl)
  assert.equal(patch.placeLink, PAYLOAD.placeLink)
  assert.deepEqual(patch.conditions.keywords, PAYLOAD.keywords)
  assert.equal(patch.conditions.minChars, 1500)
  assert.equal(patch.conditions.photoMin, 15)
  assert.equal(patch.conditions.needVideo, true)
  assert.equal(patch.conditions.needMap, true)
  assert.equal(patch.conditions.needFairTrade, true)
  assert.equal(patch.conditions.deadline, '2026-12-31')
  assert.match(patch.conditions.provide, /물회 2인 세트/)
  assert.equal(patch.business.name, '퐝물회')
  assert.equal(patch.business.address, '경북 포항시 북구 해안로 12')
  assert.equal(patch.conditions.platform, '리뷰노트')
})

check('체험 기간은 시작과 끝을 다 남긴다', () => {
  const patch = importPayloadToPatch(newCampaign(), PAYLOAD)
  assert.deepEqual(patch.campaignInfo.reviewWindow, { start: '2026-12-10', end: '2026-12-24' })
  assert.equal(patch.conditions.visitWindow, '2026-12-10 ~ 2026-12-24')
})

check('요약 카드에 쓸 캠페인 정보를 남긴다', () => {
  const patch = importPayloadToPatch(newCampaign(), PAYLOAD)
  const info = patch.campaignInfo
  assert.equal(info.platformLabel, '리뷰노트')
  assert.equal(info.imported, true)
  assert.equal(info.needsPaste, false)
  assert.equal(info.keywords.length, 3)
  assert.equal(info.photoMin, 15)
  assert.equal(info.applyEnd, '2026-12-20')
  assert.equal(info.sourceUrl, PAYLOAD.sourceUrl)
  assert.ok(info.recognized >= 8, `인식 항목 ${info.recognized}`)
  assert.match(importSummaryText(patch), new RegExp(`리뷰노트에서 ${info.total}개 중`))
})

check('이미 넣은 업체 링크는 그대로 두고 새 캠페인으로 만든다', () => {
  const patch = importPayloadToPatch(newCampaign(), PAYLOAD)
  assert.equal(patch.name, PAYLOAD.title)
  const mine = newCampaign({ name: '내 캠페인', placeLink: 'https://naver.me/mine' })
  const kept = importPayloadToPatch(mine, PAYLOAD)
  assert.equal(kept.placeLink, 'https://naver.me/mine')
  assert.equal(kept.campaignInfo.imported, true)
})

check('같은 캠페인을 다시 가져오면 그 카드를 갱신한다 (쓰던 글은 건드리지 않음)', () => {
  const first = newCampaign({ ...importPayloadToPatch(newCampaign(), PAYLOAD), name: '바다원해' })
  assert.equal(findSameCampaign([first], PAYLOAD.sourceUrl)?.id, first.id)
  const written = { ...first, draft: { ...first.draft, body: '이미 쓴 글' } }
  assert.equal(findSameCampaign([written], PAYLOAD.sourceUrl), null)
  assert.equal(findSameCampaign([], PAYLOAD.sourceUrl), null)
  assert.equal(findSameCampaign([first], ''), null)
})

check('구조화 값이 없으면 페이지 글에서 읽는다', () => {
  const pageText = `■ 업체명 : 오션뷰 파티룸
제공 내역 : 파티룸 3시간 이용
필수 키워드 : 포항 파티룸, 오션뷰
리뷰 마감 : 2026-12-24
사진 10장 이상 / 1,200자 이상`
  const patch = importPayloadToPatch(newCampaign(), {
    title: '오션뷰 파티룸 체험단',
    pageText,
  })
  assert.equal(patch.business.name, '오션뷰 파티룸')
  assert.deepEqual(patch.conditions.keywords, ['포항 파티룸', '오션뷰'])
  assert.equal(patch.conditions.deadline, '2026-12-24')
  assert.equal(patch.conditions.photoMin, 10)
  assert.equal(patch.conditions.minChars, 1200)
})

check('가져온 캠페인은 저장·복원해도 그대로다', () => {
  const patch = importPayloadToPatch(newCampaign(), PAYLOAD)
  const state = {
    ...defaultState(),
    campaigns: [newCampaign(patch)],
    activeId: undefined,
  }
  state.activeId = state.campaigns[0].id
  const back = normalizeState(JSON.parse(JSON.stringify(state)))
  assert.equal(back.campaigns[0].campaignInfo.imported, true)
  assert.equal(back.campaigns[0].step, 0)
  assert.equal(back.campaigns[0].placeLink, PAYLOAD.placeLink)
})

check('postMessage 는 리뷰노트·확장에서 온 것만 받는다', () => {
  const msg = { type: 'REVIEWSTUDIO_IMPORT', payload: PAYLOAD }
  assert.ok(readImportMessage({ data: msg, origin: 'https://www.reviewnote.co.kr' }))
  assert.ok(readImportMessage({ data: msg, origin: 'chrome-extension://abcdefghijklmnop' }))
  assert.equal(readImportMessage({ data: msg, origin: 'https://evil.example.com' }), null)
  assert.equal(readImportMessage({ data: { type: '다른것' }, origin: 'https://www.reviewnote.co.kr' }), null)
})

results.forEach((r) => console.log(r))
console.log(`\n${pass}건 통과`)
