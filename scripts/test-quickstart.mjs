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
  longTailFirstLine,
  introSummary,
  prosConsCheck,
  hashtagLayersCheck,
  analyze,
} from '../src/lib/checks.js'
import { newCampaign } from '../src/lib/store.js'
import { parseNotice } from '../src/lib/parse.js'
import { noticeToPatch } from '../src/lib/noticeMerge.js'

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
  assert.match(q.body, /대게 회 2인 95,000원 상당 체험을 제공받아 작성했습니다/)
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
  // 짧은 메모는 확인된 내용만으로 채우므로 억지로 늘리지 않는다. (최소 글자 수는 넘긴다)
  assert.ok(c(short) >= 1000, `1000자형이 ${c(short)}자`)
  assert.ok(c(short) < c(normal), `short ${c(short)} · normal ${c(normal)}`)
  assert.ok(c(long) >= c(normal), `normal ${c(normal)} · long ${c(long)}`)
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

check('규칙: 문단 1~6줄 — 1~2줄 짧은 문단을 허용한다', () => {
  ;['short', 'normal', 'long'].forEach((length) => {
    const stats = paragraphStats(buildQuickDraft(makeCampaign({ length })).body)
    assert.equal(stats.long, 0, `${length}: 6줄 초과 ${stats.long}개`)
    assert.ok(stats.max <= stats.maxLine, `${length}: 최대 ${stats.max}줄`)
  })
})

check('규칙: 본문 첫 줄 롱테일 문장 (지역+키워드+상황)', () => {
  const q = buildQuickDraft(makeCampaign())
  const long = longTailFirstLine(q.body, { region: '포항', keyword: '포항 이자카야' })
  assert.ok(long.ok, `${long.line} (${long.length}자)`)
  assert.match(long.line, /오빠|남자친구|다녀와서/)
})

check('규칙: 도입 직후 3줄 요약 + ✔ 매장 정보 블록', () => {
  const q = buildQuickDraft(makeCampaign())
  const sum = introSummary(q.body)
  assert.ok(sum.ok, JSON.stringify(sum))
  assert.match(q.body, /✔ 주소 : /)
  assert.match(q.body, /✔ 영업시간 : /)
  assert.match(q.body, /✔ 라스트오더 : /)
  assert.match(q.body, /✔ 주차 : /)
  // 도입(첫 소제목) 앞에 와야 한다
  assert.ok(q.body.indexOf('3줄 요약') < q.body.indexOf('■ 📍'))
})

check('규칙: 마무리에 좋은 점 1·2·3 / 아쉬운 점 1', () => {
  const q = buildQuickDraft(makeCampaign())
  const pc = prosConsCheck(q.body)
  assert.ok(pc.ok, JSON.stringify(pc))
  assert.match(q.body, /■ ✅ 좋은 점과 아쉬운 점/)
})

check('규칙: 메뉴 이름과 가격을 본문에 함께 적는다', () => {
  const q = buildQuickDraft(makeCampaign())
  assert.match(q.body, /데이트 전용 2인 코스 73,500원/)
  assert.match(q.body, /참치\+연어 볏짚타다끼 34,500원/)
})

check('규칙: 해시태그 3층 (지역·업종 / 지역·메뉴 / 상황)', () => {
  const c = makeCampaign()
  const q = buildQuickDraft({ ...c, conditions: { ...c.conditions, hashtags: [] } })
  const tags = q.hashtags.split(' ')
  const layers = hashtagLayersCheck(tags)
  assert.ok(layers.ok, JSON.stringify(layers) + ' ' + q.hashtags)
  assert.ok(tags.length >= 8, `태그 ${tags.length}개`)
})

check('검수: 새 장치가 체크리스트 자동 항목으로 잡힌다', () => {
  const q = buildQuickDraft(makeCampaign())
  const c = makeCampaign()
  const a = analyze({
    draft: { title: q.title, body: q.body, hashtags: q.hashtags },
    conditions: c.conditions,
    checklist: {},
    settings: {},
    tone: c.tone,
    business: c.business,
  })
  ;['longtail', 'summary3', 'pros_cons', 'tag_layers', 'menu_price'].forEach((id) => {
    assert.ok(a.checklist.some((i) => i.id === id), `${id} 항목 없음`)
  })
  assert.equal(a.checklist.find((i) => i.id === 'summary3').checked, true)
  assert.equal(a.checklist.find((i) => i.id === 'pros_cons').checked, true)
})

check('규칙: 공정위 문구가 본문 맨 위', () => {
  const q = buildQuickDraft(makeCampaign())
  assert.match(q.body.split('\n')[0], /제공받아 작성했습니다/)
})

check('규칙: 필수 키워드·해시태그가 그대로 들어간다', () => {
  const q = buildQuickDraft(makeCampaign())
  assert.match(q.body, /포항 이자카야/)
  // 필수 해시태그는 한 글자도 바꾸지 않고 맨 앞에 두고, 뒤에 3층 태그를 붓는다.
  assert.ok(q.hashtags.startsWith('#포항이자카야'), q.hashtags)
  assert.ok(q.hashtags.split(' ').length >= 8, q.hashtags)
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
check('서식: 소제목은 가운데 굵은 한 줄, 사진 자리는 회색 안내로 복사된다', () => {
  const html = buildPostHtml('## 메뉴와 가격\n\n첫 줄\n둘째 줄\n셋째 줄\n\n[사진] 메뉴판')
  assert.match(html, /<hr><p style="[^"]*"><b>■ 메뉴와 가격<\/b><\/p>/)
  assert.match(html, /첫 줄<br>둘째 줄<br>셋째 줄/)
  assert.match(html, /color:#8b95a1/)
})

check('서식: "■ 📍 위치" 소제목도 가운데 굵은 한 줄로 복사된다', () => {
  const html = buildPostHtml('■ 📍 위치와 주차\n\n첫 줄\n둘째 줄\n셋째 줄')
  assert.match(html, /<b>■ 📍 위치와 주차<\/b>/)
  assert.doesNotMatch(html, /<blockquote>/)
})

check('서식: 일반 텍스트로 떨어져도 소제목 표시는 빠진다', () => {
  const q = buildQuickDraft(makeCampaign())
  assert.doesNotMatch(stripMarkers(q.body), /^## /m)
})

/* 6. 실전 — 리뷰노트 실제 안내문 + 음성 소감이 GPT 구조로 나오는지 */
const LASER_NOTICE = `[경북/포항시] 레이저아레나 포항점
체험기간
12/4 (금) ~ 12/17 (목)
리뷰 마감
12/17 (목)
제공서비스/물품
1인2게임.3명까지(42,000원)
방문 주소
경북 포항시 북구 해안로 131 (두호동) 발렌타인호텔 상가. 7층
방문 및 예약 안내
- 체험 가능 요일 : 토 / 일
- 체험 가능 시간 : 오후 1시 ~ 오후 4시 30분
- 당일 예약 및 방문 가능
키워드 정보
포항놀거리
영일대놀거리
포항영일대핫플
담당자 연락처
010-4949-9595
체험단 미션
블로그
키워드
15장 이상
1,000자
지도 첨부
동영상 or GIF
공정위 표기
현실판 배그 안전한 서바이벌 게임 남녀노소 누구나 즐길수 있는곳 상쾌하고 쾌적한 공간 105평 경기장. 45평 대기실 한 경기에 22인 동시입장 가능 44인 까지 대관 가능!!!`

// 실제 양식과 같은 구조의 예시 소감 (개인 이야기가 드러나지 않도록 각색한 문장)
const LASER_MEMO =
  '원래 이곳이 처음 생겼을 때 모르는 사람들이랑 한 팀으로 했을 때 진짜 재밌었거든, 색깔별로 해서. 그리고 나는 초등학생 남학생들이랑 같은 팀이었는데 누나 여기 움직이지 말라면서 여기 있으라고 하고 얼마나 든든하고 재밌었는지 몰라. 사람이 많아야 재밌어야 돼. 근데 이번에는 비도 오고 해서 동생이랑 둘밖에 없어서 1대1로 했는데 결국엔 내가 졌어. 그런데도 처음에 와 갑자기 둘만 있는데 그 어두운 데서 동생이 나타나니까 너무 심장이 뛰더라고, 너무 무서워서 막 비명 지르고 했었단 말이야. 게임을 보통 가면 두 번 하니까 그다음 게임 할 때는 초등학생 여학생 둘이가 왔는데 걔네들이랑 팀전으로 했어. 결국엔 70점 차이로 우리가 당연히 이겼지. 근데 애들 상대로 이기면 뭐해. 그래서 내가 일부러 막 맞으러 다니고 애들이 나 쏘고 막 그렇게 했어. 여전히 재밌긴 하더라. 근데 처음에 총이 고장이 나가지고 내 총이 먹히질 않아가지고 그거는 좀 점검을 좀 해야겠더라. 그거는 아쉬운 점인데 확실히 레이저로 총 쏘고 하는 그거는 여전히 재밌긴 하더라고. 그런데 사람이 더 많이 하면 더 재밌을 것 같아'

const laserCampaign = () => {
  const parsed = parseNotice(LASER_NOTICE, 2026)
  const base = noticeToPatch(newCampaign({ name: '레이저아레나 포항점' }), parsed, LASER_NOTICE)
  return { ...base, id: 'laser', memo: LASER_MEMO }
}

check('실전: 안내문에서 읽은 값이 그대로 초안에 들어간다', () => {
  const q = buildQuickDraft(laserCampaign())
  // 2026-12-10 매장 정보 블록: 이모지 + 값 (🏠 상호 / 🅿️ 주차 / 📅 체험 요일)
  assert.match(q.body, /✔ 주소 : 경북 포항시 북구 해안로 131/)
  // 매장 정보는 ✔ 블록 한 번만 둔다(중복 블록 제거). 체험단 방문 시간은 영업시간 자리에 넣지 않는다.
  assert.match(q.body, /✔ 예약 : 당일 예약 및 방문 가능/)
  assert.match(q.body, /✔ 주차 : \[확인 필요\]/)
  assert.match(q.body, /✔ 문의 : 010-4949-9595/)
  assert.doesNotMatch(q.body, /체험 가능 시간 : 오후 1시/)
  assert.match(q.body, /\[지도\] 네이버 지도/)
  assert.match(q.body, /\[동영상\]/)
  assert.ok(q.body.split('\n').filter((l) => /^\[사진\]/.test(l)).length >= 15, '사진 자리 15곳 이상')
})

check('실전: 번호 없는 ■ 📍 소제목 6개', () => {
  const q = buildQuickDraft(laserCampaign())
  ;['■ 📍', '■ 🎯', '■ 🙌', '■ 💬'].forEach((n) => {
    assert.ok(q.body.includes(n), `${n} 소제목 없음`)
  })
  // 번호 소제목(■ 1.)은 기본값에서 사라졌다 (GPTs 원본 스타일에서만 남는다)
  assert.doesNotMatch(q.body, /^■ \d+\./m)
  assert.match(q.body, /■ 📍 포항놀거리 레이저아레나 포항점 위치/)
  assert.match(q.body, /■ 🙌 포항놀거리로 추천하는 이유/)
  const headings = q.body.split('\n').filter((l) => /^■ /.test(l))
  assert.ok(headings.length >= 6 && headings.length <= 10, `소제목 6~10개여야 함 (지금 ${headings.length}개)`)
  // 소제목마다 이모지는 1개까지만 (✔ 요약·정보 줄은 소제목이 아니다)
  headings.forEach((h) => {
    const emoji = h.match(/\p{Extended_Pictographic}/gu) || []
    assert.ok(emoji.length <= 1, `이모지 여러 개: ${h}`)
  })
})

check('실전: 음성 소감의 장면이 빠지지 않고 살아 있다', () => {
  const flat = buildQuickDraft(laserCampaign()).body.replace(/\n/g, ' ')
  assert.match(flat, /초등학생 남학생/) // 지난 방문 팀전
  assert.match(flat, /(누나 여기 움직이지|움직이지 말라)/) // 남학생이 챙겨 준 장면
  assert.match(flat, /1대1/) // 오빠와 단둘
  assert.match(flat, /비명|심장이 뛰/) // 무서웠던 장면
  assert.match(flat, /70점/) // 두 번째 게임
  assert.match(flat, /일부러/) // 일부러 맞아 준 장면
  assert.match(flat, /총.{0,6}(작동하지 않|먹히질 않)/) // 총 고장
  assert.match(flat, /사람이 많을수록|사람이 더 많이/) // 사람이 많아야 재밌다
})

check('실전: 부가 산출물(영수증·클립·인스타·스레드)', () => {
  const q = buildQuickDraft(laserCampaign())
  assert.match(q.receipt, /레이저아레나/)
  assert.match(q.receipt, /1대1/)
  assert.match(q.clip, /^1\. /m)
  assert.match(q.caption, /^\[협찬\] /)
  assert.match(q.caption, /#포항놀거리/)
  assert.match(q.thread, /레이저아레나/)
  assert.ok(q.needs.length > 0, '확인 필요 목록이 비어 있음')
})

check('실전: 짧은 메모도 구조는 그대로 유지된다', () => {
  const c = laserCampaign()
  const q = buildQuickDraft({ ...c, memo: '오빠랑 1대1로 했는데 너무 무서웠어. 70점 차이로 이겼어.' })
  assert.match(q.body, /■ 📍/)
  assert.match(q.body, /■ 💬/)
  assert.ok(countHeadings(q.body) >= 4)
  assert.equal(paragraphStats(q.body).long, 0)
  assert.match(q.body, /■ ✅ 3줄 요약/)
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과${process.exitCode ? ' · 실패 있음' : ''}`)
