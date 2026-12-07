// 0단계 체험단 링크 자동 채움 검증 — 링크 인식·조건 병합·안내문 병합
// 실행: node scripts/test-campaign.mjs
import assert from 'node:assert/strict'
import {
  isCampaignLink,
  campaignInfoToPatch,
  campaignSummaryRows,
  markNoticeParsed,
} from '../src/lib/campaignInfo.js'
import { parseNotice } from '../src/lib/parse.js'
import { noticeToPatch, BIZ_FIELDS } from '../src/lib/noticeMerge.js'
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

const INFO = {
  ok: true,
  platform: 'dinnerqueen',
  platformLabel: '디너의여왕',
  sourceUrl: 'https://dinnerqueen.net/taste/1684983',
  needsPaste: false,
  recognized: 16,
  total: 21,
  missing: ['정기휴무'],
  fields: [{ key: 'businessName', label: '업체명', ok: true }],
  noticeText: '■ 업체명 : 블루샥커피',
  campaign: {
    businessName: '블루샥커피',
    title: '[서울/부산][프리미엄] 블루샥커피 6차',
    region: '서울/부산',
    type: '방문형',
    channel: '블로그',
    provide: '모바일 상품권 2만원',
    keywords: ['블루샥', '찹쌀떡'],
    hashtags: ['#블루샥', '#찹쌀떡'],
    minChars: 1500,
    photoMin: 20,
    needVideo: true,
    needMap: true,
    needBanner: true,
    needFairTrade: true,
    deadline: '2026-12-29',
    applyWindow: { start: '2026-12-07', end: '2026-12-13' },
    reviewWindow: { start: '2026-12-15', end: '2026-12-29' },
    visitTime: '무관',
    holiday: '',
    address: '서울/부산',
    placeLink: 'https://naver.me/5GGaJI90',
    cautions: '배너 필수',
  },
}

check('체험단 링크만 인식한다', () => {
  assert.equal(isCampaignLink('https://www.reviewnote.co.kr/campaigns/1580521'), true)
  assert.equal(isCampaignLink('https://dinnerqueen.net/taste/1684983'), true)
  assert.equal(isCampaignLink('https://naver.me/5GGaJI90'), false)
  assert.equal(isCampaignLink(''), false)
})

check('링크에서 읽은 조건이 빈 칸에 채워진다', () => {
  const c = newCampaign()
  const next = campaignInfoToPatch(c, INFO)
  assert.deepEqual(next.conditions.keywords, ['블루샥', '찹쌀떡'])
  assert.equal(next.conditions.minChars, 1500)
  assert.equal(next.conditions.photoMin, 20)
  assert.equal(next.conditions.needBanner, true)
  assert.equal(next.conditions.deadline, '2026-12-29')
  assert.equal(next.conditions.platform, '디너의여왕')
  assert.equal(next.conditions.visitWindow, '2026-12-15 ~ 2026-12-29')
  assert.equal(next.business.name, '블루샥커피')
  assert.equal(next.placeLink, 'https://naver.me/5GGaJI90')
  assert.equal(next.name, '블루샥커피')
  assert.equal(next.parsed.total, 21)
  assert.equal(next.campaignInfo.needsPaste, false)
  assert.equal(next.campaignInfo.applyEnd, '2026-12-13')
})

check('내가 적은 값은 덮지 않는다', () => {
  const c = newCampaign({
    name: '내 캠페인',
    placeLink: 'https://naver.me/mine',
    conditions: { ...newCampaign().conditions, keywords: ['직접 쓴 키워드'], minChars: 2000 },
    business: { ...newCampaign().business, name: '내 가게' },
  })
  const next = campaignInfoToPatch(c, INFO)
  assert.deepEqual(next.conditions.keywords, ['직접 쓴 키워드'])
  assert.equal(next.conditions.minChars, 2000)
  assert.equal(next.business.name, '내 가게')
  assert.equal(next.placeLink, 'https://naver.me/mine')
  assert.equal(next.name, '내 캠페인')
})

check('지역 이름은 주소 칸에 넣지 않는다', () => {
  const c = newCampaign()
  const next = campaignInfoToPatch(c, INFO)
  assert.equal(next.business.address, '')
  const real = campaignInfoToPatch(
    c,
    { ...INFO, campaign: { ...INFO.campaign, address: '서울 강남구 신사동 664-5' } }
  )
  assert.equal(real.business.address, '서울 강남구 신사동 664-5')
})

check('요약 카드 줄 — 읽은 항목만 보여 준다', () => {
  const rows = campaignSummaryRows(INFO)
  const labels = rows.map((r) => r.label)
  assert.equal(labels.includes('제공 내역'), true)
  assert.equal(labels.includes('필수 키워드'), true)
  assert.equal(labels.includes('업체 링크'), true)
  assert.equal(labels.includes('휴무'), false)
  assert.match(rows.find((r) => r.label === '미션').value, /1,500자 이상 · 사진 20장 이상/)
})

check('저장해 둔 요약으로도 카드 줄이 나온다', () => {
  const c = newCampaign()
  const next = campaignInfoToPatch(c, INFO)
  const rows = campaignSummaryRows(next.campaignInfo)
  const labels = rows.map((r) => r.label)
  assert.equal(labels.includes('업체'), true)
  assert.equal(labels.includes('제공 내역'), true)
  assert.equal(labels.includes('신청 마감'), true)
  assert.equal(labels.includes('리뷰 마감'), true)
  assert.equal(rows.find((r) => r.label === '업체').value, '블루샥커피')
})

check('안내문 병합 — 조건은 찾은 값만, 매장 정보는 빈 칸만', () => {
  const c = newCampaign()
  const text = `[리뷰노트] 영일대 횟집 체험단
■ 제공 내역 : 2인 세트 (5만원 상당)
■ 필수 키워드 : 포항 횟집, 영일대 맛집
■ 사진 15장 이상, 1,000자 이상
■ 네이버 지도 첨부, 공정위 문구
■ 주소 : 경북 포항시 북구 해안로 12
■ 영업시간 : 매일 11:00~21:00`
  const result = parseNotice(text)
  const next = noticeToPatch(c, result, text)
  assert.deepEqual(next.conditions.keywords, ['포항 횟집', '영일대 맛집'])
  assert.equal(next.conditions.photoMin, 15)
  assert.equal(next.conditions.minChars, 1000)
  assert.equal(next.conditions.needMap, true)
  assert.equal(next.business.address, '경북 포항시 북구 해안로 12')
  assert.equal(next.business.hours, '매일 11:00~21:00')
  assert.equal(next.noticeText, text)
  assert.equal(next.parsed.total, result.total)
})

check('안내문 병합 — 플레이스에서 받은 실제 정보를 애매한 값으로 덮지 않는다', () => {
  const c = newCampaign({ business: { ...newCampaign().business, hours: '매일 10:00~22:00' } })
  const result = parseNotice('■ 영업시간 : 매일 11:00~21:00\n■ 필수 키워드 : 포항 맛집')
  const next = noticeToPatch(c, result, 'x')
  assert.equal(next.business.hours, '매일 10:00~22:00')
  assert.equal(BIZ_FIELDS.length, 7)
})

check('저장 상태에 체험단 링크·요약이 남는다', () => {
  const c = newCampaign({ campaignLink: 'https://dinnerqueen.net/taste/1', campaignInfo: { platform: 'dinnerqueen' } })
  assert.equal(c.campaignLink, 'https://dinnerqueen.net/taste/1')
  assert.equal(c.campaignInfo.platform, 'dinnerqueen')
  const state = normalizeState({ ...defaultState(), campaigns: [c] })
  assert.equal(state.campaigns[0].campaignLink, 'https://dinnerqueen.net/taste/1')
  assert.equal(state.campaigns[0].campaignInfo.platform, 'dinnerqueen')
  const old = normalizeState({ ...defaultState(), campaigns: [{ ...c, campaignLink: undefined, campaignInfo: undefined }] })
  assert.equal(old.campaigns[0].campaignLink, '')
  assert.equal(old.campaigns[0].campaignInfo, null)
})

check('안내문을 붙여넣으면 카드의 안내가 내려간다', () => {
  const next = campaignInfoToPatch(newCampaign(), { ...INFO, needsPaste: true, message: '안내문을 붙여넣어 주세요' })
  assert.equal(next.campaignInfo.needsPaste, true)
  const result = parseNotice('■ 필수 키워드 : 판교 미나리삼겹\n■ 사진 15장 이상')
  const after = markNoticeParsed(next.campaignInfo, result)
  assert.equal(after.needsPaste, false)
  assert.equal(after.message, '')
  assert.equal(after.fromNotice, true)
  assert.equal(after.recognized, result.recognized)
  assert.equal(after.provide, '모바일 상품권 2만원')
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과${process.exitCode ? ' · 실패 있음' : ''}`)
