// 2026-12-11 오류 수정 검증 — AI 공모전 제출 전 브라우저 실측 오류 7건
// 실행: node scripts/test-fixes.mjs (npm test에도 포함)
import assert from 'node:assert/strict'
import { analyze, CHAR_TIERS, charTier, CHECKLIST, countChars } from '../src/lib/checks.js'
import { LENGTH_PRESETS } from '../src/lib/length.js'
import { buildQuickDraft } from '../src/lib/quickdraft.js'
import { normalizeProvide } from '../src/lib/postBlocks.js'
import { industryLabel, industryPhotoTemplate } from '../src/lib/templates.js'
import { newCampaign } from '../src/lib/store.js'
import { laserCampaign } from './preview-draft.mjs'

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

const laserDraft = () => {
  const c = laserCampaign()
  const q = buildQuickDraft(c)
  return { campaign: c, draft: q }
}

const analyzeLaser = () => {
  const { campaign, draft } = laserDraft()
  return analyze({
    draft: { title: draft.title, body: draft.body, hashtags: draft.hashtags },
    conditions: campaign.conditions,
    checklist: {},
    settings: {},
    tone: campaign.tone,
    business: campaign.business,
    mode: 'review',
    memo: campaign.memo,
    industry: campaign.industry,
  })
}

// 2. 글자 수 기준 통일 — 통과 기준은 캠페인 최소 글자 수(minChars) 하나
check('글자수: 3단 눈금 1,000자에 통과 기준 라벨이 있다', () => {
  assert.equal(CHAR_TIERS[0].chars, 1000)
  assert.match(CHAR_TIERS[0].label, /통과 기준/)
  assert.equal(CHAR_TIERS[1].chars, 1300)
  assert.equal(CHAR_TIERS[2].chars, 1800)
})
check('글자수: 1,500자는 눈금이 아니라 기본 작성 목표다', () => {
  const normal = LENGTH_PRESETS.find((p) => p.id === 'normal')
  assert.equal(normal.chars, 1500)
  assert.match(normal.label, /작성 목표/)
  assert.ok(!CHAR_TIERS.some((t) => t.chars === 1500), '눈금에 1,500이 있으면 안 된다')
})
check('글자수: 1,468자는 최소·안정권 통과, 1,800자 기준 미달로 갈린다', () => {
  assert.equal(charTier(1100).level, 'min')
  assert.equal(charTier(1468).level, 'good')
  assert.equal(charTier(1468).label, '1,300자 안정권')
  assert.equal(charTier(1800).level, 'great')
})
check('글자수: 검수 진행률은 minChars 기준이다', () => {
  const a = analyzeLaser()
  assert.equal(a.charPct, 100) // 1,622자(검수 기준) / 최소 1,000자
})

// 4. 키워드 검수 — 표시 횟수와 통과 판정이 같은 기준(정확 일치)이다
check('키워드: 핵심어만 있으면 통과하지 않는다', () => {
  const a = analyze({
    draft: { title: '포항 놀거리 후기', body: '놀거리가 재밌었어요.', hashtags: '' },
    conditions: { keywords: ['영일대놀거리'], hashtags: [] },
    checklist: {},
    settings: {},
    tone: {},
    business: {},
  })
  assert.equal(a.keywordHits[0].count, 0)
  assert.equal(a.checklist.find((i) => i.id === 'body_kw').checked, false)
})
check('키워드: 정확한 키워드가 있으면 통과한다', () => {
  const a = analyze({
    draft: { title: '영일대놀거리 후기', body: '영일대놀거리로 다녀왔어요.', hashtags: '' },
    conditions: { keywords: ['영일대놀거리'], hashtags: [] },
    checklist: {},
    settings: {},
    tone: {},
    business: {},
  })
  assert.ok(a.keywordHits[0].count >= 2)
  assert.equal(a.checklist.find((i) => i.id === 'body_kw').checked, true)
})
check('키워드: 해시태그에만 있으면 본문 키워드 통과가 아니다', () => {
  const a = analyze({
    draft: { title: '포항 놀거리 후기', body: '놀거리가 재밌었어요.', hashtags: '#영일대놀거리' },
    conditions: { keywords: ['영일대놀거리'], hashtags: [] },
    checklist: {},
    settings: {},
    tone: {},
    business: {},
  })
  assert.equal(a.keywordHits[0].count, 0)
  assert.equal(a.checklist.find((i) => i.id === 'body_kw').checked, false)
})

// 3. 레이저아레나 — 영업시간은 채우고 주차는 [확인 필요]로 남긴다
check('레이저아레나: 영업시간이 웹 확인 값으로 채워졌다', () => {
  const c = laserCampaign()
  assert.match(c.business.hours, /평일 13:00–23:00/)
  assert.match(c.business.hours, /주말·공휴일 11:00–23:00/)
  assert.equal(c.business.parking, '') // 주차는 확인 불가라 빈 값 유지
})
check('레이저아레나: 생성 본문에 영업시간이 들어가고 주차는 [확인 필요]다', () => {
  const { draft } = laserDraft()
  assert.match(draft.body, /✔ 영업시간 : 평일 13:00–23:00 · 주말·공휴일 11:00–23:00/)
  assert.match(draft.body, /✔ 주차 : \[확인 필요\]/)
  assert.doesNotMatch(draft.body, /체험 가능 시간 : 오후 1시/) // 방문 시간을 영업시간으로 오용 금지
})
check('레이저아레나: 주차 [확인 필요]가 남아 있어 완성본이 아니다', () => {
  const a = analyzeLaser()
  assert.ok(a.confirmLeft > 0)
  assert.equal(a.ready, false)
  assert.ok(a.pct < 100)
})
check('레이저아레나: 근거 없는 "대기 없이" 문장이 생성기에서 빠졌다', () => {
  const { draft } = laserDraft()
  assert.doesNotMatch(draft.body, /대기 없이/)
})

// 6. 표기 — 제공 내역 띄어쓰기 교정, 사진 자리 라벨, 템플릿 개수
check('표기: 1인2게임.3명까지(42,000원)가 자연스러운 문장으로 교정된다', () => {
  assert.equal(
    normalizeProvide('1인2게임.3명까지(42,000원)'),
    '1인 2게임, 3명까지 42,000원 상당 체험'
  )
})
check('표기: 사진 검수 라벨이 [사진] 자리 개수 기준임을 밝힌다', () => {
  assert.match(CHECKLIST.find((i) => i.id === 'photos').label, /\[사진\] 자리/)
})
check('표기: 사진 템플릿 개수는 업종마다 다르다(15컷 고정 불가)', () => {
  assert.equal(industryPhotoTemplate('food').length, 22)
  assert.equal(industryPhotoTemplate('activity').length, 16)
  assert.equal(industryPhotoTemplate('beauty').length, 15)
})
check('표기: 썸네일 제목 재료인 업종 라벨이 놀거리를 구분한다', () => {
  assert.equal(industryLabel('activity'), '놀거리·체험')
  assert.equal(industryLabel('food'), '맛집·카페')
})

// 검수 기준 글자 수 세기 — [사진]/[지도] 줄 제외
check('검수: [사진] 줄은 글자 수에서 빠진다', () => {
  const body = '가나다라마\n[사진] 외관\n마바사'
  assert.equal(countChars(body).noSpace, 8)
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과${process.exitCode ? ' · 실패 있음' : ''}`)
