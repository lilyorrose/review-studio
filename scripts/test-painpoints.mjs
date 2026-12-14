// 아쉬운 리뷰 TOP 5 → 안심 포인트 검증
// 실행: node scripts/test-painpoints.mjs
import assert from 'node:assert/strict'
import { newCampaign, normalizeState, defaultState, emptyConditions, emptyPromo } from '../src/lib/store.js'
import {
  analyzePains,
  splitReviews,
  cleanReviewLine,
  buildPainSection,
  applyPainSection,
  removePainSection,
  hasPainSection,
  painPromptBlock,
  painSummary,
  samplePains,
  PAIN_HEADING,
  SAMPLE_PAIN_REVIEWS,
  SAMPLE_PAIN_REVIEWS_EDU,
} from '../src/lib/painPoints.js'
import { buildPromoDraft, buildPromoPrompt } from '../src/lib/promo.js'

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

const food = (patch = {}) =>
  newCampaign({
    mode: 'promo',
    name: '포항 양덕 국수집',
    industry: 'food',
    promo: { owner: '', kind: 'story' },
    conditions: { ...emptyConditions(), keywords: ['포항 양덕 국수'], minChars: 1200 },
    business: {
      name: '포항 양덕 국수집',
      address: '경북 포항시 북구 양덕동 12',
      phone: '054-111-2222',
      hours: '매일 11:00~20:00',
      holiday: '매주 월요일',
      parking: '건물 뒤 공영주차장 1시간 무료',
      menus: '잔치국수 8,000원 / 비빔국수 9,000원',
    },
    memo: '오늘 점심에 손님이 많았어',
    ...patch,
  })

const edu = () =>
  newCampaign({
    mode: 'promo',
    name: '양덕 국어교습소',
    industry: 'edu',
    conditions: { ...emptyConditions(), keywords: ['포항 양덕 국어 교습소'] },
    business: { name: '양덕 국어교습소', address: '경북 포항시 북구 양덕동 1', parking: '건물 뒤 1시간 무료' },
    memo: '오늘 중2 반에서 질문이 많았어',
  })

/* 1. 유형 세기 */
const report = analyzePains(SAMPLE_PAIN_REVIEWS, food())

check('분석: 예시 리뷰 10줄을 모두 분류한다', () => {
  assert.equal(report.total, 10)
  assert.equal(report.counted, 10)
  assert.equal(report.unmatched, 0)
})

check('분석: TOP 5만 돌려주고, 1위는 주차·찾아오기 3건 30%', () => {
  assert.equal(report.items.length, 5)
  assert.equal(report.items[0].id, 'parking')
  assert.equal(report.items[0].label, '주차·찾아오기')
  assert.equal(report.items[0].count, 3)
  assert.equal(report.items[0].pct, 30)
  assert.equal(report.all.length, 7)
})

check('분석: 2위는 대기·예약 2건 20%', () => {
  assert.equal(report.items[1].id, 'wait')
  assert.equal(report.items[1].count, 2)
  assert.equal(report.items[1].pct, 20)
})

check('분석: 건수 내림차순이고 비율은 100을 넘지 않는다', () => {
  for (let i = 1; i < report.items.length; i++) {
    assert.ok(report.items[i - 1].count >= report.items[i].count)
  }
  const sum = report.all.reduce((a, b) => a + b.count, 0)
  assert.equal(sum, report.counted)
  assert.ok(report.all.reduce((a, b) => a + b.pct, 0) <= 100)
})

check('분석: 같은 수면 사전 순서(주차 → 대기 → 가격)로 앞선다', () => {
  const ids = report.items.map((i) => i.id)
  assert.deepEqual(ids.slice(0, 3), ['parking', 'wait', 'price'])

})

check('분석: 빈 입력은 빈 결과', () => {
  const empty = analyzePains('   \n\n ', food())
  assert.equal(empty.total, 0)
  assert.deepEqual(empty.items, [])
  assert.equal(empty.empty, true)
})

check('분석: 짧은 줄(5자 미만)과 목록 기호·별점은 걸러진다', () => {
  const r = analyzePains('★4.5\n- 주차가 불편했어요\n좋아요\n**\n주차장이 좁았습니다', food())
  assert.equal(r.total, 2)
  assert.equal(r.items[0].id, 'parking')
})

check('분석: 똑같은 줄을 두 번 붙여도 한 번만 센다', () => {
  const r = analyzePains('주차가 불편했어요\n주차가 불편했어요.', food())
  assert.equal(r.total, 1)
  assert.equal(r.duplicates, 1)
})

check('분석: 학원 리뷰는 설명·커리큘럼·초보 유형이 잡힌다', () => {
  const r = analyzePains(SAMPLE_PAIN_REVIEWS_EDU, edu())
  const ids = r.all.map((i) => i.id)
  assert.ok(ids.includes('explain'), ids.join(','))
  assert.ok(ids.includes('beginner'), ids.join(','))
  assert.ok(ids.includes('feedback'), ids.join(','))
})

check('분석: 학원은 맛·양 대신 수업·교재로 부른다', () => {
  const r = analyzePains('수업 양이 너무 적었어요', edu())
  assert.equal(r.items[0].id, 'taste')
  assert.equal(r.items[0].label, '수업·교재')
  const foodReport = analyzePains('국물 맛이 좀 아쉬웠어요', food())
  assert.equal(foodReport.items[0].label, '맛·양')
})

/* 2. 개인정보·원문 보호 */
check('개인정보: 닉네임·전화번호·아이디는 세기 전에 지운다', () => {
  const { text, removed } = cleanReviewLine('홍길동님 010-1234-5678 @hong 님 주차가 불편했어요')
  assert.ok(removed >= 3, `지운 개수 ${removed}`)
  assert.doesNotMatch(text, /홍길동|010-1234|@hong/)
  assert.match(text, /주차가 불편했어요/)
})

check('개인정보: 사장님·원장님은 업종을 가리는 말이라 남긴다', () => {
  const { text } = cleanReviewLine('사장님이 불친절했어요')
  assert.match(text, /사장님이/)
  assert.equal(analyzePains('사장님이 불친절했어요', food()).items[0].id, 'staff')
})

check('개인정보: 지운 개수를 결과에 남긴다', () => {
  const r = analyzePains('김철수님 010-9999-8888 주차가 불편했어요', food())
  assert.ok(r.removedSensitive >= 2)
})

check('원문 보호: 안심 문장에 붙여넣은 문장을 그대로 쓰지 않는다', () => {
  const r = analyzePains('주차할 곳이 없어서 한참 돌았어요', food())
  const after = r.items[0].after
  assert.ok(!after.includes('한참 돌았어요'))
  assert.ok(!after.includes('주차할 곳이 없어서'))
  assert.match(after, /공영주차장 1시간 무료/)
})

check('원문 보호: 프롬프트 요약에도 원문 문장이 없다', () => {
  const block = painPromptBlock(analyzePains(SAMPLE_PAIN_REVIEWS, food()))
  assert.match(block, /아쉬운 리뷰 TOP 5/)
  assert.match(block, /원문 문장·닉네임·아이디는 절대 옮겨 쓰지 않는다/)
  assert.ok(!block.includes('40분 넘게 기다렸어요'))
  assert.ok(!block.includes('골목이 좁아서'))
})

/* 3. 안심 문장 */
check('안심 문장: 가게 정보의 주차·가격·시간이 그대로 들어간다', () => {
  const r = analyzePains(SAMPLE_PAIN_REVIEWS, food())
  const parking = r.all.find((i) => i.id === 'parking')
  const price = r.all.find((i) => i.id === 'price')
  const hours = r.all.find((i) => i.id === 'hours')
  assert.match(parking.after, /건물 뒤 공영주차장 1시간 무료/)
  assert.match(price.after, /잔치국수 8,000원/)
  assert.match(hours.after, /매일 11:00~20:00/)
  assert.match(hours.after, /매주 월요일/)
})

check('안심 문장: 확인 안 된 값은 [확인 필요]로 나간다', () => {
  const r = analyzePains('주차가 불편했어요', food({ business: { name: '포항 양덕 국수집' } }))
  assert.match(r.items[0].after, /\[확인 필요\]/)
  assert.doesNotMatch(r.items[0].after, /공영주차장/)
})

check('안심 문장: 전/후 한 쌍을 같이 준다', () => {
  assert.ok(report.items[0].before.length > 4)
  assert.ok(report.items[0].worry.length > 4)
  assert.ok(report.items[0].hint.length > 4)
})

check('요약: 1위 유형·건수·비율 한 줄', () => {
  assert.equal(painSummary(report), '1위 주차·찾아오기 3건(30%)')
  assert.equal(painSummary({ items: [] }), '')
})

/* 4. 글에 넣을 문단 */
const section = buildPainSection(report)

check('문단: 제목과 1~3위 문장, 통계는 글에 넣지 않는다', () => {
  assert.ok(section.startsWith(PAIN_HEADING))
  assert.match(section, /공영주차장 1시간 무료/)
  assert.match(section, /전화\(054-111-2222\)/) // 2위 대기·예약
  assert.match(section, /잔치국수 8,000원/) // 3위 가격
  assert.doesNotMatch(section, /\d+건|\d+%/)
  assert.doesNotMatch(section, /리뷰 \d+개/)
})

check('문단: 최대 개수를 줄일 수 있다', () => {
  const one = buildPainSection(report, { max: 1 })
  assert.match(one, /공영주차장/)
  assert.doesNotMatch(one, /잔치국수 8,000원/)
})

check('문단: withStats 를 켜면 건수·비율을 넣는다', () => {
  const withStats = buildPainSection(report, { withStats: true })
  assert.match(withStats, /3건, 30%/)
})

check('문단: 결과가 비면 빈 문자열', () => {
  assert.equal(buildPainSection({ items: [] }), '')
})

/* 5. 초안에 끼워 넣기 */
const body = buildPromoDraft(food()).body

check('끼우기: 첫 소제목 앞(글 첫머리)에 들어간다', () => {
  const next = applyPainSection(body, section)
  assert.ok(hasPainSection(next))
  const head = next.indexOf(PAIN_HEADING)
  const firstHead = next.indexOf('■ 📍 포항 양덕 국수')
  assert.ok(head > -1 && firstHead > -1)
  assert.ok(head < firstHead, `안심 문단 ${head} · 첫 소제목 ${firstHead}`)
})

check('끼우기: 두 번 넣어도 문단은 하나', () => {
  const once = applyPainSection(body, section)
  const twice = applyPainSection(once, section)
  assert.equal(twice.split(PAIN_HEADING).length - 1, 1)
  assert.equal(once, twice)
})

check('끼우기: 다른 문단을 넣으면 그 자리만 바뀐다', () => {
  const once = applyPainSection(body, section)
  const shorter = applyPainSection(once, buildPainSection(report, { max: 1 }))
  assert.equal(shorter.split(PAIN_HEADING).length - 1, 1)
  const start = shorter.indexOf(PAIN_HEADING)
  const nextHead = shorter.indexOf('■ ', start + 1)
  const block = shorter.slice(start, nextHead > start ? nextHead : undefined)
  assert.doesNotMatch(block, /가격은/) // 3위(가격) 문장은 빠진다
  assert.match(block, /공영주차장/)
})

check('빼기: 넣기 전 본문으로 돌아온다', () => {
  const once = applyPainSection(body, section)
  assert.equal(removePainSection(once), body)
  assert.equal(hasPainSection(body), false)
})

check('빼기: 문단이 없으면 그대로 둔다', () => {
  assert.equal(removePainSection(body), body)
})

check('끼우기: 빈 본문에는 문단만 남는다', () => {
  assert.equal(applyPainSection('', section), section)
  assert.equal(applyPainSection('  ', section), section)
})

/* 6. 초안 생성기·프롬프트와 연결 */
check('생성기: 반영을 끄면 안심 문단이 없다', () => {
  const c = food({ promo: { owner: '', kind: 'story', painReviews: SAMPLE_PAIN_REVIEWS, painOn: false } })
  assert.equal(hasPainSection(buildPromoDraft(c).body), false)
})

check('생성기: 반영을 켜면 첫 소제목 앞에 안심 문단이 들어간다', () => {
  const c = food({ promo: { owner: '', kind: 'story', painReviews: SAMPLE_PAIN_REVIEWS, painOn: true } })
  const d = buildPromoDraft(c)
  assert.ok(hasPainSection(d.body))
  assert.ok(d.body.indexOf(PAIN_HEADING) < d.body.indexOf('■ 📍 포항 양덕 국수'))
  assert.match(d.body, /공영주차장 1시간 무료/)
})

check('생성기: 리뷰가 비어 있으면 켜 두어도 문단이 없다', () => {
  const c = food({ promo: { owner: '', kind: 'story', painReviews: '  ', painOn: true } })
  assert.equal(hasPainSection(buildPromoDraft(c).body), false)
})

check('프롬프트: 반영을 켜면 유형 블록이 들어가고, 끄면 없다', () => {
  const on = buildPromoPrompt({
    campaign: food({ promo: { owner: '', kind: 'story', painReviews: SAMPLE_PAIN_REVIEWS, painOn: true } }),
    settings: {},
    voice: {},
  })
  assert.match(on, /## 아쉬운 리뷰 TOP 5/)
  assert.match(on, /1위 유형은 도입부/)
  const off = buildPromoPrompt({
    campaign: food({ promo: { owner: '', kind: 'story', painReviews: SAMPLE_PAIN_REVIEWS, painOn: false } }),
    settings: {},
    voice: {},
  })
  assert.doesNotMatch(off, /## 아쉬운 리뷰 TOP 5/)
})

check('프롬프트: 기존 금지 규칙(공정위·최상급)은 그대로', () => {
  const p = buildPromoPrompt({ campaign: food(), settings: {}, voice: {} })
  assert.match(p, /공정위 협찬 문구/)
  assert.match(p, /내돈내산/)
})

/* 7. 저장·불러오기 */
check('저장: 새 캠페인은 아쉬운 리뷰 칸이 비어 있다', () => {
  const c = newCampaign({ mode: 'promo' })
  assert.equal(c.promo.painReviews, '')
  assert.equal(c.promo.painOn, false)
  assert.deepEqual(emptyPromo().painOn, false)
})

check('저장: 예전에 저장한 글(칸 없음)도 그대로 열린다', () => {
  const state = defaultState()
  state.campaigns = [food({ promo: { owner: '국수집 사장', kind: 'story' } })]
  state.activeId = state.campaigns[0].id
  delete state.campaigns[0].promo.painReviews
  delete state.campaigns[0].promo.painOn
  const next = normalizeState(JSON.parse(JSON.stringify(state)))
  assert.equal(next.campaigns[0].promo.painReviews, '')
  assert.equal(next.campaigns[0].promo.painOn, false)
  assert.equal(next.campaigns[0].promo.owner, '국수집 사장')
})

check('저장: 붙여넣은 리뷰·반영 여부가 백업·복원에 남는다', () => {
  const state = defaultState()
  state.campaigns = [food({ promo: { owner: '', kind: 'story', painReviews: SAMPLE_PAIN_REVIEWS, painOn: true } })]
  state.activeId = state.campaigns[0].id
  const next = normalizeState(JSON.parse(JSON.stringify(state)))
  assert.match(next.campaigns[0].promo.painReviews, /주차할 곳이 없어서/)
  assert.equal(next.campaigns[0].promo.painOn, true)
})

check('줄 나누기: 한 줄은 리뷰 한 건으로 세고, 가장 많이 걸린 유형으로 분류한다', () => {
  const { lines } = splitReviews('주차가 불편했어요. 웨이팅이 길었어요. 가격이 비쌌습니다.')
  assert.equal(lines.length, 1)
  assert.equal(analyzePains('주차가 불편했어요. 웨이팅이 길었어요. 가격이 비쌌습니다.', food()).total, 1)
})

check('예시: 업종에 맞는 예시를 준다', () => {
  assert.match(samplePains(food()), /주차할 곳이 없어서/)
  assert.match(samplePains(edu()), /커리큘럼|수업이 어떻게/)
})

console.log(results.join('\n'))
console.log(`\n${pass}개 통과${process.exitCode ? ' · 실패 있음' : ''}`)
