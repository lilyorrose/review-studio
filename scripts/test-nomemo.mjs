// 소감(메모) 없이 글을 뽑을 때도 노마드 GPTs처럼 공백 제외 1,500자 이상이 나오는지 확인한다.
// 실행: node scripts/test-nomemo.mjs
//
// 배경
//  - 2026-12-17 측정: 소감이 비면 내장 생성기가 549~903자에서 끝났다.
//  - 그래서 lib/nomemo.js의 '안내 블록'(방문 전 확인·이용 순서·사진 팁·준비물·자주 묻는 것)을
//    확인된 정보 범위에서 만들고, 목표 분량까지 순서대로 채우도록 바꿨다.
//  - 이 시험은 (1) 분량, (2) 하한을 지키는지, (3) 없는 가격·효능을 만들지 않는지를 함께 본다.
import assert from 'node:assert/strict'
import { buildQuickDraft, charsNoSpace } from '../src/lib/quickdraft.js'
import { newCampaign } from '../src/lib/store.js'
import { buildFreePrompt } from '../src/lib/freePrompt.js'
import { buildPrompt } from '../src/lib/prompt.js'
import { ensureDevices } from '../src/lib/generation.js'
import { NOMEMO_FLOOR } from '../src/lib/nomemo.js'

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

const FULL = {
  food: {
    name: '헤와다이닝',
    address: '경북 포항시 북구 해안로 63 3층',
    phone: '0507-1358-6519',
    hours: '화·수·목·일 18:00~02:00',
    holiday: '매주 월요일 휴무',
    parking: '영일대 공영주차장 이용 (무료, 도보 3분)',
    menus: '데이트 전용 2인 코스 73,500원 · 참치+연어 볏짚타다끼 34,500원',
  },
  beauty: {
    name: '모모두피탈모센터',
    address: '대구 수성구 범어로 45 2층',
    phone: '053-751-2030',
    hours: '평일 10:00~20:00 / 토 10:00~16:00',
    holiday: '일요일 휴무',
    parking: '건물 지하 주차 2시간 무료',
    menus: '두피 정밀 진단 60분 · 탈모 관리 90분',
  },
  activity: {
    name: '레이저아레나',
    address: '경북 포항시 남구 형산강북로 12 7층',
    phone: '054-260-7788',
    hours: '매일 11:00~23:00',
    holiday: '연중무휴',
    parking: '건물 주차장 1시간 무료',
    menus: '1인 90분 25,000원',
  },
  party: {
    name: '포항 오션뷰 파티룸',
    address: '경북 포항시 북구 해안로 12 5층',
    phone: '0507-1234-5678',
    hours: '매일 10:00~24:00',
    parking: '건물 뒷편 공영주차장 3시간 무료',
    menus: '프라이빗 룸 3시간 150,000원',
  },
}

const campaign = (over = {}) => {
  const id = over.industry || 'food'
  const biz = over.biz === false ? { name: FULL[id]?.name || '이름만가게' } : { ...newCampaign().business, ...(FULL[id] || {}), ...(over.business || {}) }
  return newCampaign({
    name: biz.name,
    industry: id,
    memo: '',
    length: 'normal',
    business: biz,
    conditions: { ...newCampaign().conditions, minChars: 1500, photoMin: 15 },
    ...over.patch,
  })
}

const noSpace = (text) =>
  String(text || '')
    .replace(/^\[(사진|동영상|지도|배너)[^\]]*\]\s*.*$/gm, '')
    .replace(/\s/g, '').length

/* 1. 업종별 분량 — 업체 정보가 다 있을 때 */
for (const id of ['food', 'beauty', 'activity', 'party']) {
  check(`${id} · 소감 없이 본문 공백 제외 ${NOMEMO_FLOOR}자 이상`, () => {
    const q = buildQuickDraft(campaign({ industry: id }))
    assert.ok(charsNoSpace(q.body) >= NOMEMO_FLOOR, `${charsNoSpace(q.body)}자`)
  })
}

/* 2. 상호만 있을 때(주소·영업시간·주차 없음)도 1,500자 이상 */
for (const id of ['food', 'beauty', 'activity', 'party', 'product', 'edu', 'shop', 'cafe']) {
  check(`${id} · 상호만 있어도 ${NOMEMO_FLOOR}자 이상`, () => {
    const q = buildQuickDraft(campaign({ industry: id, biz: false }))
    assert.ok(charsNoSpace(q.body) >= NOMEMO_FLOOR, `${charsNoSpace(q.body)}자`)
  })
}

/* 3. '짧게(1000자)'를 고르면 그 선택을 지킨다 */
check('길이 short는 1,000자 목표를 지킨다(1,500 강제 없음)', () => {
  const c = campaign({ industry: 'food' })
  c.length = 'short'
  c.conditions = { ...c.conditions, minChars: 0 }
  const q = buildQuickDraft(c)
  assert.equal(q.target, 1000)
  const chars = charsNoSpace(q.body)
  assert.ok(chars >= 900 && chars <= 1400, `${chars}자`)
})

/* 4. 3줄 요약에 빈 소개 문구를 남기지 않는다 */
check('소감이 없어도 3줄 요약이 [직접 보완]으로 비지 않는다', () => {
  const q = buildQuickDraft(campaign({ industry: 'food' }))
  assert.ok(!q.body.includes('[직접 보완] 이곳을 한 줄로'), '3줄 요약에 빈 자리')
})

/* 5. 확인된 값이 없으면 가격을 만들지 않는다 */
check('가격 정보가 없으면 본문에 금액을 지어내지 않는다', () => {
  const c = campaign({ industry: 'shop', biz: false })
  const q = buildQuickDraft(c)
  assert.ok(!/[0-9][0-9,]*\s*원/.test(q.body), '금액이 생겼다')
})

check('영업시간이 없으면 시각을 지어내지 않는다', () => {
  const c = campaign({ industry: 'beauty', biz: false })
  const q = buildQuickDraft(c)
  assert.ok(!/[0-9]{1,2}:[0-9]{2}/.test(q.body.replace(/\[사진[^\]]*\]/g, '')), '시각이 생겼다')
})

/* 6. 두피·탈모 업종 금지 표현이 없다 */
check('두피·탈모 업종에 효능 단정 표현이 없다', () => {
  const q = buildQuickDraft(campaign({ industry: 'beauty' }))
  const bad = /치료|완치|발모|재생|부작용\s*없|100\s*%|개선됐/
  assert.ok(!bad.test(q.body), '금지 표현이 들어갔다')
})

/* 7. 안내 블록이 실제로 들어간다 (소제목 확인) */
check('소감이 없으면 이용 안내 소제목이 들어간다', () => {
  const q = buildQuickDraft(campaign({ industry: 'food' }))
  for (const head of ['방문 전에 확인하면 좋은 점', '이용 순서는 이렇게', '사진은 이렇게 남겨 보세요', '가기 전에 챙기면 좋은 것']) {
    assert.ok(q.body.includes(head), `${head} 없음`)
  }
})

/* 8. 소감이 있으면 안내 블록을 끼워 넣지 않는다 (기존 동작 유지) */
check('소감이 있으면 이용 안내 블록을 붙이지 않는다', () => {
  const c = campaign({ industry: 'food' })
  c.memo = '오빠랑 저녁에 갔는데 사람이 많았어요. 첫 입은 국물이 진했고 면이 쫄깃했어요. 다음에 또 가고 싶어요.'
  const q = buildQuickDraft(c)
  assert.ok(!q.body.includes('이용 순서는 이렇게'), '소감이 있는데 안내 블록이 붙었다')
})

/* 9. 프롬프트 — 소감이 없을 때 1,500자 지시가 들어간다 */
check('무료 AI 프롬프트: 소감 없음이면 1,500자 이상을 지시한다', () => {
  const fp = buildFreePrompt(campaign({ industry: 'food' }))
  assert.ok(/1,?500/.test(fp), '분량 지시 없음')
  assert.ok(/짧게 요약하지/.test(fp), '요약 금지 문구 없음')
  assert.ok(/[이E]용 순서/.test(fp), '이용 순서 안내 없음')
})

check('일반 프롬프트: 소감 없음이면 1,500자 이상을 지시한다', () => {
  const gp = buildPrompt({ campaign: campaign({ industry: 'food' }), settings: {}, voice: {} })
  assert.ok(/1,?500/.test(gp), '분량 지시 없음')
  assert.ok(/이용 순서/.test(gp), '이용 순서 안내 없음')
})

check('소감이 있으면 noMemo 지시문이 들어가지 않는다', () => {
  const c = campaign({ industry: 'food' })
  c.memo = '국물이 진했어요.'
  const fp = buildFreePrompt(c)
  assert.ok(!/짧게 요약하지/.test(fp), 'noMemo 지시문이 남았다')
})

/* 10. AI가 짧게 답해도 내장 블록으로 최소 분량을 채운다 */
check('AI가 1,300자 미만으로 답하면 1,500자까지 보완한다', () => {
  const c = campaign({ industry: 'food' })
  const short = [
    '이 포스팅은 헤와다이닝에서 제공받은 체험으로 작성했습니다.',
    '',
    '안녕하세요!',
    '',
    '포항 맛집 헤와다이닝에 다녀와서 후기를 남겨 볼게요.',
    '',
    '■ ✅ 3줄 요약',
    '・ 포항 맛집 헤와다이닝',
    '・ 대표 메뉴가 준비되어 있어요',
    '・ 방문 전에 확인할 점을 정리했어요',
    '',
    '✔ 주소 : 경북 포항시 북구 해안로 63 3층',
    '✔ 영업시간 : 화·수·목·일 18:00~02:00',
    '✔ 주차 : 영일대 공영주차장',
    '',
    '■ 📍 위치',
    '가게는 해안로 63, 3층에 있어요.',
    '',
    '■ 💬 총평',
    '다녀온 이야기를 남겨 봤어요.',
  ].join('\n')
  assert.ok(noSpace(short) < 1300, '준비한 글이 이미 길다')
  const out = ensureDevices(short, c)
  assert.ok(noSpace(out) >= 1500, `${noSpace(out)}자`)
})

console.log(results.join('\n'))
console.log(`\n${pass}/${results.length} 통과`)
