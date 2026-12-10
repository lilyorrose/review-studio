// 가게·학원 홍보 모드 검증 — 내장 생성기·프롬프트·검수·썸네일·모드 보존
// 실행: node scripts/test-promo.mjs
import assert from 'node:assert/strict'
import {
  newCampaign,
  normalizeState,
  defaultState,
  campaignMode,
  emptyConditions,
  emptyPromo,
} from '../src/lib/store.js'
import { buildQuickDraft } from '../src/lib/quickdraft.js'
import {
  buildPromoDraft,
  buildPromoPrompt,
  suggestPromoKeyword,
  suggestOwner,
  promoQuestions,
  addressParts,
} from '../src/lib/promo.js'
import { buildPrompt, splitDraft } from '../src/lib/prompt.js'
import { analyze, PROMO_CHECKLIST, CHECKLIST } from '../src/lib/checks.js'
import { deriveThumb } from '../src/lib/thumb.js'
import { PROMO_KINDS, promoKind } from '../src/lib/templates.js'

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

const promoCampaign = (patch = {}) =>
  newCampaign({
    mode: 'promo',
    name: '양덕 국어교습소',
    industry: 'edu',
    promo: { owner: '양덕 국어교습소 원장', kind: 'story' },
    conditions: { ...emptyConditions(), keywords: ['포항 양덕 국어 교습소'], minChars: 1200, photoMin: 5 },
    business: {
      name: '양덕 국어교습소',
      address: '경북 포항시 북구 양덕동 1234 2층',
      phone: '054-000-0000',
      hours: '평일 15:00~21:00',
      holiday: '일요일',
      parking: '건물 뒤 1시간 무료',
      menus: '',
    },
    memo:
      '오늘 중2 반에서 아이들이 먼저 질문을 했어. 지난 시험에서 20점 올라서 엄마들이 좋아하셨어. 새로 개설한 저녁반은 4명만 받아',
    draft: { title: '', body: '', hashtags: '', titleCandidates: [] },
    ...patch,
  })

const reviewCampaign = () =>
  newCampaign({
    name: '전주추어탕',
    industry: 'food',
    conditions: { ...emptyConditions(), keywords: ['포항 추어탕'], minChars: 1000 },
    business: { name: '전주추어탕', address: '경북 포항시 남구 죽도동 12', phone: '054-123-4567', hours: '11:00~19:00' },
    memo: '국물이 진했어. 다시마 강황밥이 특이했어',
  })

/* 1. 모드 저장·보존 (기존 체험단 데이터는 그대로) */
check('모드: 새 캠페인 기본값은 체험단 리뷰', () => {
  const c = newCampaign()
  assert.equal(c.mode, 'review')
  assert.equal(campaignMode(c), 'review')
  assert.deepEqual(c.promo, emptyPromo())
})

check('모드: 예전에 저장한 캠페인(mode 없음)은 체험단 리뷰로 읽는다', () => {
  const state = defaultState()
  delete state.campaigns[0].mode
  const next = normalizeState(state)
  assert.equal(campaignMode(next.campaigns[0]), 'review')
})

check('모드: 홍보 캠페인을 백업→복원해도 홍보 설정이 남는다', () => {
  const state = defaultState()
  state.campaigns = [promoCampaign()]
  state.activeId = state.campaigns[0].id
  const next = normalizeState(JSON.parse(JSON.stringify(state)))
  const c = next.campaigns[0]
  assert.equal(c.mode, 'promo')
  assert.equal(c.promo.owner, '양덕 국어교습소 원장')
  assert.equal(c.promo.kind, 'story')
  assert.deepEqual(c.conditions.keywords, ['포항 양덕 국어 교습소'])
  assert.equal(c.conditions.minChars, 1200)
})

check('모드: 체험단 캠페인의 공정위·배너 조건은 건드리지 않는다', () => {
  const state = defaultState()
  state.campaigns[0].conditions.needFairTrade = true
  state.campaigns[0].conditions.needBanner = true
  const next = normalizeState(JSON.parse(JSON.stringify(state)))
  assert.equal(next.campaigns[0].conditions.needFairTrade, true)
  assert.equal(next.campaigns[0].conditions.needBanner, true)
  assert.equal(next.campaigns[0].mode, 'review')
})

/* 2. 자동 채움 */
check('주소: 시·동을 나눈다', () => {
  assert.deepEqual(addressParts('경북 포항시 북구 양덕동 1234'), { city: '포항', district: '양덕' })
})

check('키워드: 상호·주소에서 지역+업종 키워드를 만든다', () => {
  const c = promoCampaign({ conditions: { ...emptyConditions() } })
  assert.equal(suggestPromoKeyword(c), '포항 양덕 국어 교습소')
})

check('키워드: 이미 넣은 키워드는 그대로 둔다', () => {
  const c = promoCampaign()
  assert.equal(suggestPromoKeyword(c), '포항 양덕 국어 교습소')
})

check('명의: 비어 있으면 상호+원장으로 채운다', () => {
  const c = promoCampaign({ promo: { owner: '', kind: 'story' }, industry: 'edu' })
  assert.equal(suggestOwner(c), '양덕 국어교습소 원장')
})

check('명의: 상호가 교습소·학원이면 업종을 가게로 둬도 원장', () => {
  assert.equal(suggestOwner(promoCampaign({ promo: { owner: '', kind: 'story' }, industry: 'shop' })), '양덕 국어교습소 원장')
  const shop = promoCampaign({
    industry: 'shop',
    promo: { owner: '', kind: 'story' },
    business: { name: '양덕 문구점', address: '경북 포항시 북구 양덕동 1', phone: '054-1-1' },
  })
  assert.equal(suggestOwner(shop), '양덕 문구점 사장')
})

/* 3. 내장 생성기 */
const draft = buildPromoDraft(promoCampaign())

check('내장 생성기: 제목에 지역 키워드(상호 중복 없이)', () => {
  assert.match(draft.title, /포항 양덕 국어 교습소/)
  assert.doesNotMatch(draft.title, /교습소 양덕 국어교습소/)
  assert.ok(draft.title.length <= 60)
  assert.equal(draft.titleCandidates.length, 3)
})

check('내장 생성기: 명의 인사말로 시작하고 공정위·배너·체험단 문구가 없다', () => {
  assert.match(draft.body, /^안녕하세요, 양덕 국어교습소 원장입니다\./m)
  assert.doesNotMatch(draft.body, /제공받아|공정위|협찬|배너|체험단|디너의여왕|내돈내산/)
})

check('내장 생성기: 뼈대(키워드 H2 → 오늘 수업 → 추천 대상 → 오시는 길 → 마무리)', () => {
  const order = ['■ 📍 포항 양덕 국어 교습소', '■ 🏫 오늘 수업은 이렇게', '■ ✅ 수업 안내', '■ 🙌 이런 분·학생께 추천해요', '■ 📍 오시는 길·문의', '■ 💬 마무리']
  const idx = order.map((h) => draft.body.indexOf(h))
  idx.forEach((i, n) => assert.ok(i > -1, `${order[n]} 없음`))
  for (let i = 1; i < idx.length; i++) assert.ok(idx[i] > idx[i - 1], `${order[i]} 순서가 어긋남`)
})

check('내장 생성기: 말한 메모가 존댓말로 들어간다', () => {
  assert.match(draft.body, /아이들이 먼저 질문을 했어요/)
  assert.match(draft.body, /엄마들이 좋아하셨어요/)
  assert.doesNotMatch(draft.body, /ㅋㅋ|ㅎㅎ/)
})

check('내장 생성기: 확인 안 된 값은 [확인 필요]', () => {
  const c = promoCampaign({ business: { name: '양덕 국어교습소', address: '경북 포항시 북구 양덕동 1234' } })
  const q = buildPromoDraft(c)
  assert.match(q.body, /- 전화·문의 : \[확인 필요\]/)
  assert.match(q.body, /- 주차 : \[확인 필요\]/)
  assert.match(q.body, /- 수업·운영 시간 : \[확인 필요\]/)
})

check('내장 생성기: 사진 자리 5곳 이상 + 지도 자리', () => {
  const slots = (draft.body.match(/^\[사진\]/gm) || []).length
  assert.ok(slots >= 5, `사진 자리 ${slots}`)
  assert.match(draft.body, /^\[지도\] 네이버 지도 첨부/m)
})

check('내장 생성기: 해시태그에 지역 키워드', () => {
  assert.match(draft.hashtags, /#포항양덕국어교습소/)
  assert.ok(draft.hashtags.split(' ').length <= 8)
})

check('내장 생성기: 글 성격을 바꾸면 소제목이 바뀐다', () => {
  const recruit = buildPromoDraft(promoCampaign({ promo: { owner: '', kind: 'recruit' } }))
  assert.match(recruit.body, /■ 🏫 새로 시작하는 반 안내/)
  assert.match(recruit.body, /새로 시작하는 안내가 있어서/)
})

check('내장 생성기: 업종이 가게여도 상호가 교습소면 학원 사진·호칭', () => {
  const c = promoCampaign({ industry: 'shop', promo: { owner: '', kind: 'story' } })
  const q = buildPromoDraft(c)
  assert.match(q.body, /\[사진\] 학원 외관·간판/)
  assert.doesNotMatch(q.body, /\[사진\] 가게 외관·간판/)
  assert.match(q.body, /학생·학부모분들을 기다리고 있겠습니다/)
})

check('내장 생성기: 바로 글 뽑기가 홍보 모드를 알아본다', () => {
  const q = buildQuickDraft(promoCampaign())
  assert.equal(q.title, draft.title)
  assert.match(q.postCheck, /상호·연락처·수업 시간 확인/)
})

/* 4. 프롬프트 */
const promoPrompt = buildPromoPrompt({ campaign: promoCampaign(), settings: {}, voice: {} })

check('프롬프트: 홍보 글 역할·금지 규칙', () => {
  assert.match(promoPrompt, /홍보 블로그 글/)
  assert.match(promoPrompt, /공정위 협찬 문구/)
  assert.match(promoPrompt, /성적 보장/)
  assert.match(promoPrompt, /내돈내산/)
})

check('프롬프트: 체험단 배너·방문시간 규칙이 없다', () => {
  assert.doesNotMatch(promoPrompt, /배너 삽입 조건/)
  assert.doesNotMatch(promoPrompt, /체험단 방문 가능 시간/)
  assert.doesNotMatch(promoPrompt, /후기 모드/)
})

check('프롬프트: 지역 키워드·명의·출력 형식이 들어간다', () => {
  assert.match(promoPrompt, /포항 양덕 국어 교습소/)
  assert.match(promoPrompt, /양덕 국어교습소 원장/)
  assert.match(promoPrompt, /## 출력 형식/)
  assert.match(promoPrompt, /지역\+메인 키워드/)
})

check('프롬프트: buildPrompt 가 홍보 모드를 알아서 넘긴다', () => {
  const p = buildPrompt({ campaign: promoCampaign(), settings: {}, voice: {} })
  assert.equal(p, promoPrompt)
  const review = buildPrompt({ campaign: reviewCampaign(), settings: {}, voice: {} })
  assert.match(review, /후기 모드/)
  assert.doesNotMatch(review, /홍보 블로그 글/)
})

/* 5. 자동 검수 */
const promoAnalysis = analyze({
  draft,
  conditions: promoCampaign().conditions,
  checklist: {},
  settings: { forbidden: [], customPhrases: [] },
  tone: promoCampaign().tone,
  business: promoCampaign().business,
  mode: 'promo',
})

check('검수: 홍보 모드는 배너·시간 혼동 경고를 띄우지 않는다', () => {
  assert.equal(promoAnalysis.bannerIssues.length, 0)
  assert.equal(promoAnalysis.timeIssues.length, 0)
})

check('검수: 홍보 체크리스트에는 공정위 항목이 없다', () => {
  assert.equal(promoAnalysis.total, PROMO_CHECKLIST.length)
  assert.ok(!promoAnalysis.checklist.some((i) => i.id === 'fair_trade'))
  assert.ok(promoAnalysis.checklist.some((i) => i.id === 'title_kw'))
})

check('검수: 키워드·글자 수·사진 자리를 센다', () => {
  assert.ok(promoAnalysis.keywordHits[0].count >= 2, `키워드 ${promoAnalysis.keywordHits[0].count}회`)
  assert.ok(promoAnalysis.chars.noSpace > 300)
  assert.ok(promoAnalysis.counts.photos >= 5)
})

check('검수: 홍보 글은 사진 자리·해시태그가 채워지면 통과로 센다', () => {
  const byId = Object.fromEntries(promoAnalysis.checklist.map((i) => [i.id, i]))
  assert.equal(byId.hashtags.checked, true)
  assert.equal(byId.photo_outside.checked, true)
  assert.equal(byId.photo_inside.checked, true)
  assert.equal(byId.photo_menu.checked, true)
  assert.equal(byId.photo_closeup.checked, true)
  assert.equal(byId.map.checked, true)
})

check('검수: 체험단 모드는 그대로 15개 항목', () => {
  const a = analyze({
    draft: { title: '', body: '', hashtags: '' },
    conditions: reviewCampaign().conditions,
    checklist: {},
    settings: { forbidden: [] },
    tone: reviewCampaign().tone,
    business: reviewCampaign().business,
    mode: 'review',
  })
  assert.equal(a.total, CHECKLIST.length)
  assert.ok(a.checklist.some((i) => i.id === 'fair_trade'))
})

/* 6. 3단 썸네일 자동 채움 */
check('썸네일: 홍보 글은 지역 키워드가 라벨, 상호가 매장명', () => {
  const t = deriveThumb(promoCampaign({ draft }))
  assert.equal(t.label, '포항 양덕 국어 교습소')
  assert.equal(t.store, '양덕 국어교습소')
  assert.ok(t.hook.length > 0)
})

check('썸네일: 학원 업종 기본 라벨', () => {
  const t = deriveThumb({
    industry: 'edu',
    conditions: { keywords: [] },
    business: { name: '양덕 국어교습소', address: '경북 포항시 북구 양덕동 1234' },
    draft: { title: '' },
  })
  assert.equal(t.label, '포항 교습소')
})

/* 7. AI 결과 나누기·질문 */
check('나누기: 홍보 글 출력을 제목·본문·해시태그로 나눈다', () => {
  const r = splitDraft(
    '[제목]\n포항 양덕 국어 교습소, 오늘 중2 반 이야기\n[본문]\n안녕하세요, 원장입니다.\n[해시태그]\n#포항학원\n[사진 배치 팁]\n1. 교실\n[게시 전 확인]\n연락처 확인'
  )
  assert.equal(r.title, '포항 양덕 국어 교습소, 오늘 중2 반 이야기')
  assert.equal(r.body, '안녕하세요, 원장입니다.')
  assert.equal(r.hashtags, '#포항학원')
  assert.equal(r.tips, '1. 교실')
})

check('질문: 글 성격마다 묻는 말이 다르다', () => {
  assert.notDeepEqual(
    promoQuestions({ promo: { kind: 'story' } }),
    promoQuestions({ promo: { kind: 'recruit' } })
  )
  assert.equal(promoQuestions({}).length, 4)
})

check('글 성격 4종이 모두 있다', () => {
  assert.deepEqual(
    PROMO_KINDS.map((k) => k.id),
    ['story', 'recruit', 'notice', 'tip']
  )
  assert.equal(promoKind('없는값').id, 'story')
})

console.log(results.join('\n'))
console.log(`\n${pass}개 통과${process.exitCode ? ' · 실패 있음' : ''}`)
