// 0단계(한 번에 글쓰기) 검증 — 블로그 말투·글 길이·플레이스 자동 채움·서식 복사
// 실행: node scripts/test-quickstart.mjs
import assert from 'node:assert/strict'
import {
  BLOG_PRESETS,
  blogPreset,
  blogWriteUrl,
  toneStyle,
} from '../src/lib/blogTone.js'
import { LENGTH_PRESETS, lengthChars } from '../src/lib/length.js'
import { placeToCampaign, industryFromCategory, suggestKeywords } from '../src/lib/placeInfo.js'
import { buildQuickDraft } from '../src/lib/quickdraft.js'
import { buildPrompt } from '../src/lib/prompt.js'
import { buildPostHtml } from '../src/lib/richcopy.js'
import {
  countChars,
  countHeadings,
  paragraphStats,
  titleInfo,
  stripMarkers,
} from '../src/lib/checks.js'
import { newCampaign } from '../src/lib/store.js'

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

const PLACE = {
  placeId: '1695588471',
  name: '헤와다이닝',
  category: '이자카야',
  address: '경북 포항시 북구 항구동 17-275',
  roadAddress: '경북 포항시 북구 해안로 63 3층',
  phone: '0507-1358-6519',
  hoursText: '화·수·목·일 18:00~02:00 / 금·토 18:00~03:00',
  holiday: '매주 월요일 휴무',
  parking: '영일대 공영주차장 이용 (무료, 도보 3분)',
  menuText: '데이트 전용 2인 코스 73,500원 · 참치+연어 볏짚타다끼 34,500원',
  menus: [
    { name: '데이트 전용 2인 코스', price: '73,500원', representative: true },
    { name: '참치+연어 볏짚타다끼', price: '34,500원', representative: true },
    { name: '한우 볏짚타다끼', price: '32,000원', representative: true },
    { name: '한우된장 모츠나베', price: '29,000원', representative: true },
  ],
  description: '포항 영일대 근처에서 데이트와 모임에 어울리는 이자카야입니다. 시그니처 요리를 모은 코스를 준비했습니다.',
  features: ['데이트·모임에 어울리는 공간', '대표 메뉴: 데이트 전용 2인 코스 73,500원'],
  conveniences: ['단체 이용 가능', '예약'],
  payment: ['네이버페이', '간편결제'],
  rating: 4.7,
  reviewCount: 317,
}

const makeCampaign = (patch = {}) =>
  newCampaign({
    name: '헤와다이닝',
    industry: 'food',
    length: 'normal',
    business: {
      name: PLACE.name,
      address: PLACE.roadAddress,
      phone: PLACE.phone,
      hours: PLACE.hoursText,
      holiday: PLACE.holiday,
      parking: PLACE.parking,
      menus: PLACE.menuText,
    },
    conditions: {
      keywords: ['포항 이자카야', '영일대 술집'],
      hashtags: ['#포항이자카야'],
      photoMin: 12,
      needMap: true,
      needFairTrade: true,
      provide: '2인 코스 1회',
    },
    memo: '2인 코스 먹었어. 볏짚타다끼 향이 좋았고 모츠나베 국물이 진했어. 자리 넓고 조용했어.',
    placeInfo: PLACE,
    ...patch,
  })

/* 1. 블로그 말투 프리셋 */
check('말투: 지선 님 블로그 3곳 + 직접 넣기', () => {
  const ids = BLOG_PRESETS.map((p) => p.id)
  assert.deepEqual(ids, ['perfume7942', 'mathpohang', 'pohangblogpro', 'custom'])
  assert.equal(blogPreset('mathpohang').blogId, 'mathpohang')
})

check('말투: PC는 블로그별 글쓰기 주소, 모바일은 모바일 글쓰기 창', () => {
  assert.equal(
    blogWriteUrl({ presetId: 'perfume7942' }, { mobile: false }),
    'https://blog.naver.com/perfume7942?Redirect=Write'
  )
  assert.equal(
    blogWriteUrl({ presetId: 'mathpohang' }, { mobile: false }),
    'https://blog.naver.com/mathpohang?Redirect=Write'
  )
  assert.equal(
    blogWriteUrl({ presetId: 'pohangblogpro' }, { mobile: false }),
    'https://blog.naver.com/pohangblogpro?Redirect=Write'
  )
  assert.equal(
    blogWriteUrl({ presetId: 'pohangblogpro' }, { mobile: true }),
    'https://m.blog.naver.com/PostWriteForm.naver'
  )
  assert.equal(
    blogWriteUrl({ presetId: 'custom', customUrl: 'https://blog.naver.com/hello123' }, { mobile: false }),
    'https://blog.naver.com/hello123?Redirect=Write'
  )
})

check('공정위 문장: 제공 내역의 천 단위 쉼표는 자르지 않는다', () => {
  const q = buildQuickDraft(
    makeCampaign({ conditions: { ...makeCampaign().conditions, provide: '대게 회 2인 (95,000원 상당)' } })
  )
  assert.match(q.body, /대게 회 2인 \(95,000원 상당\)을 제공받아 작성했습니다/)
  const two = buildQuickDraft(
    makeCampaign({ conditions: { ...makeCampaign().conditions, provide: '물회 2인 세트 + 음료 2잔' } })
  )
  assert.match(two.body, /물회 2인 세트를 제공받아 작성했습니다/)
})

check('말투: 프리셋마다 생성기 문체가 다르다', () => {
  const a = buildQuickDraft(makeCampaign({ blog: { presetId: 'mathpohang' } }))
  const b = buildQuickDraft(makeCampaign({ blog: { presetId: 'pohangblogpro' } }))
  assert.match(a.body, /결론부터 말하면|한눈에 정리/)
  assert.match(b.body, /써니랩입니다/)
})

/* 2. 글 길이 */
check('길이: 1000·1500·2000 세 가지', () => {
  assert.deepEqual(
    LENGTH_PRESETS.map((l) => l.chars),
    [1000, 1500, 2000]
  )
  assert.equal(lengthChars('short'), 1000)
  assert.equal(lengthChars('long'), 2000)
})

check('길이: 내장 생성기 분량이 길이 선택을 따라간다', () => {
  const short = buildQuickDraft(makeCampaign({ length: 'short' }))
  const normal = buildQuickDraft(makeCampaign({ length: 'normal' }))
  const long = buildQuickDraft(makeCampaign({ length: 'long' }))
  const c = (q) => countChars(q.body).noSpace
  assert.ok(c(short) <= 1100, `1000자형이 ${c(short)}자`)
  assert.ok(c(normal) >= 1400, `1500자형이 ${c(normal)}자`)
  assert.ok(c(long) >= 1850, `2000자형이 ${c(long)}자`)
  assert.ok(c(short) < c(normal) && c(normal) < c(long))
})

check('길이: 프롬프트 목표 글자 수도 길이 선택을 따른다', () => {
  const p = buildPrompt({ campaign: makeCampaign({ length: 'long' }), settings: {}, voice: {} })
  assert.match(p, /2,000자|2000자/)
})

/* 3. 규칙 — 제목 25자·소주제 4개·문단 3~10줄·공정위 맨 위 */
check('규칙: 제목 25자 이내·특수문자 없음', () => {
  ;['short', 'normal', 'long'].forEach((length) => {
    const q = buildQuickDraft(makeCampaign({ length }))
    assert.ok(q.title.length <= 25, `${q.title} (${q.title.length}자)`)
    assert.equal(titleInfo(q.title).specials.length, 0)
  })
})

check('규칙: 인용구 소주제 4개 이상', () => {
  ;['short', 'normal', 'long'].forEach((length) => {
    const q = buildQuickDraft(makeCampaign({ length }))
    assert.ok(countHeadings(q.body) >= 4, `${length}: ${countHeadings(q.body)}개`)
  })
})

check('규칙: 문단 3~10줄', () => {
  ;['short', 'normal', 'long'].forEach((length) => {
    const stats = paragraphStats(buildQuickDraft(makeCampaign({ length })).body)
    assert.equal(stats.short, 0, `${length}: 3줄 미만 ${stats.short}개`)
    assert.equal(stats.long, 0, `${length}: 10줄 초과 ${stats.long}개`)
  })
})

check('규칙: 공정위 문구가 본문 맨 위', () => {
  const q = buildQuickDraft(makeCampaign())
  assert.match(q.body.split('\n')[0], /제공받아 작성했습니다/)
})

check('규칙: 필수 키워드·해시태그가 그대로 들어간다', () => {
  const q = buildQuickDraft(makeCampaign())
  assert.match(q.body, /포항 이자카야/)
  assert.equal(q.hashtags, '#포항이자카야')
})

/* 4. 플레이스 자동 채움 */
check('플레이스: 빈 칸만 채우고 내가 적은 값은 지킨다', () => {
  const c = newCampaign({ business: { ...newCampaign().business, name: '내가 적은 이름' } })
  const mapped = placeToCampaign(PLACE)
  assert.equal(mapped.business.name, PLACE.name)
  assert.equal(mapped.business.phone, PLACE.phone)
  assert.equal(mapped.business.menus, PLACE.menuText)
  assert.match(mapped.placeInfo.features[0], /데이트/)
})

check('플레이스: 주소에서 지역 키워드를 만든다', () => {
  const kws = suggestKeywords(PLACE)
  assert.ok(kws.some((k) => k.startsWith('포항')))
  assert.ok(kws.length <= 3)
})

check('플레이스: 업종을 카테고리에서 고른다', () => {
  assert.equal(industryFromCategory('이자카야'), 'food')
  assert.equal(industryFromCategory('네일아트'), 'beauty')
  assert.equal(industryFromCategory('펜션'), 'party')
  assert.equal(industryFromCategory('수학학원'), 'edu')
})

check('플레이스: 확인 안 된 값은 [확인 필요]', () => {
  const q = buildQuickDraft(
    makeCampaign({ business: { name: '헤와다이닝', address: '', phone: '', hours: '', holiday: '', parking: '', menus: '' }, placeInfo: null })
  )
  assert.match(q.body, /\[확인 필요\]/)
})

/* 5. 서식 복사 */
check('서식: 소제목은 인용구, 사진 자리는 회색 안내로 복사된다', () => {
  const html = buildPostHtml('## 메뉴와 가격\n\n첫 줄\n둘째 줄\n셋째 줄\n\n[사진] 메뉴판')
  assert.match(html, /<blockquote>메뉴와 가격<\/blockquote>/)
  assert.match(html, /첫 줄<br>둘째 줄<br>셋째 줄/)
  assert.match(html, /color:#8b95a1/)
})

check('서식: 일반 텍스트로 떨어져도 소제목 표시는 빠진다', () => {
  const q = buildQuickDraft(makeCampaign())
  assert.doesNotMatch(stripMarkers(q.body), /^## /m)
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과${process.exitCode ? ' · 실패 있음' : ''}`)
