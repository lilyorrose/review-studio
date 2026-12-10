// 글쓰기 프롬프트·내장 생성기·디너의여왕 배너 검수 검증
// 실행: node scripts/test-prompt.mjs
import assert from 'node:assert/strict'
import { buildPrompt, splitDraft } from '../src/lib/prompt.js'
import { buildQuickDraft, polite, splitClauses } from '../src/lib/quickdraft.js'
import {
  analyze,
  findBannerIssues,
  keywordWeak,
  titleInfo,
  paragraphStats,
  photoRhythm,
  keywordSpread,
  ownerRequestHits,
  experienceFlags,
  volatileInfo,
  tipAmountCheck,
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

const baseCampaign = (patch = {}) =>
  newCampaign({
    name: '전주추어탕',
    industry: 'food',
    conditions: {
      keywords: ['포항 추어탕', '포항 한식 맛집'],
      hashtags: ['#포항추어탕', '#전주추어탕'],
      minChars: 1000,
      photoMin: 15,
      needVideo: true,
      needMap: true,
      needFairTrade: true,
      needBanner: null,
      platform: '리뷰노트',
      deadline: '2026-12-09',
      provide: '추어탕 2인분',
      place: '경북 포항시 남구 죽도동 12',
    },
    business: {
      name: '전주추어탕 죽도본점',
      address: '경북 포항시 남구 죽도동 12',
      phone: '054-123-4567',
      hours: '월~토 11:00~19:00',
      holiday: '일요일',
      parking: '홈플러스 1시간 무료',
      menus: '',
    },
    memo:
      '추어탕을 원래 안 좋아하는데 비린 맛이 거의 없었어. 미꾸라지가 넉넉하게 들어 있었고 다시마 강황밥이 특이했어. 사장님이 친절했고 주차는 미듬 주차장에 했어. 다음에 또 가고 싶어',
    draft: { title: '', body: '', hashtags: '', titleCandidates: [] },
    extras: {},
    tone: { lineMode: 'short', speech: 'polite', soften: true, referenceStyle: 'custom-gpt' },
    ...patch,
  })

const settings = { forbidden: ['강추'], customPhrases: [] }

/* 1. 커스텀 GPT 스타일 프롬프트 */
const p = buildPrompt({ campaign: baseCampaign(), settings, voice: { samples: '' } })

check('프롬프트: 커스텀 GPT 도입·반전 규칙', () => {
  assert.match(p, /안녕하세요!/)
  assert.match(p, /그런데 여기서 반전/)
  assert.match(p, /평소 추어탕을 잘 안 먹는 편인데|평소 취향과 대비되는 반전/)
})
check('프롬프트: 번호 없는 ■ 📍 소제목 + 메뉴 3단계 + 추천 대상', () => {
  assert.match(p, /첫 소제목은 필수 키워드를 담는다/)
  assert.match(p, /■ 📍/)
  assert.match(p, /① 첫인상/)
  assert.match(p, /③ 곁들임·조합 팁/)
  assert.match(p, /이런 분께 추천해요/)
  assert.match(p, /재방문 의사/)
  // 기본 스타일에서는 H2/H3 지시가 사라지고, GPTs 원본만 번호 소제목을 쓴다
  assert.doesNotMatch(p, /첫 H2는/)
  assert.ok(!/^## \{\S+\}$/m.test(p))
})
check('프롬프트: 금지 규칙 유지 (AI 상투구·ㅋㅋ·확인 필요)', () => {
  assert.match(p, /입안 가득 퍼지는/)
  assert.match(p, /"ㅋㅋ"·"ㅎㅎ"는 쓰지 않는다/)
  assert.match(p, /\[확인 필요\]로 표시한다/)
})
check('프롬프트: 사진 배치 팁·게시 전 확인 출력 형식', () => {
  assert.match(p, /\[사진 배치 팁\]/)
  assert.match(p, /\[게시 전 확인\]/)
})
check('프롬프트: 필수 키워드·해시태그 그대로', () => {
  assert.match(p, /포항 추어탕, 포항 한식 맛집/)
  assert.match(p, /#포항추어탕 #전주추어탕/)
})
check('프롬프트: 체험단 시간과 영업시간 분리 규칙', () => {
  assert.match(p, /체험단 방문 가능 시간/)
  assert.match(p, /절대 섞지 않는다/)
})

/* 2. 디너의여왕 배너 — 프롬프트와 검수 */
const bannerCampaign = baseCampaign({
  conditions: {
    ...baseCampaign().conditions,
    needBanner: true,
    platform: '디너의여왕',
  },
})
check('프롬프트: 배너 캠페인은 코드복사 규칙을 넣는다', () => {
  const text = buildPrompt({ campaign: bannerCampaign, settings, voice: {} })
  assert.match(text, /배너 삽입 조건/)
  assert.match(text, /코드복사/)
  assert.match(text, /사진으로 업로드하거나, 일반 글자 링크/)
})

check('배너 검수: 글자 링크·사진 업로드·자리 없음을 찾는다', () => {
  const issues = findBannerIssues({
    body: '[사진] 배너 이미지\nhttps://dinnerqueen.example/banner',
    conditions: bannerCampaign.conditions,
  })
  assert.ok(issues.some((i) => i.type === 'plain-link'))
  assert.ok(issues.some((i) => i.type === 'photo-banner'))
  assert.ok(issues.some((i) => i.type === 'missing-slot'))
})

check('배너 검수: [배너] 자리와 문제 없는 본문은 통과', () => {
  const issues = findBannerIssues({
    body: '[배너] 디너의여왕 배너 코드복사 자리',
    conditions: bannerCampaign.conditions,
  })
  assert.equal(issues.length, 0)
})

check('배너 검수: 배너 조건이 없으면 아무것도 잡지 않는다', () => {
  const issues = findBannerIssues({
    body: 'https://example.com',
    conditions: baseCampaign().conditions,
  })
  assert.equal(issues.length, 0)
})

/* 3. 필수 키워드 횟수 */
check('키워드: 1회만 나오면 한 번 더 권장', () => {
  assert.equal(keywordWeak([{ kw: '포항 추어탕', count: 1 }]).length, 1)
  assert.equal(keywordWeak([{ kw: '포항 추어탕', count: 2 }]).length, 0)
  assert.equal(keywordWeak([{ kw: '포항 추어탕', count: 0 }]).length, 0)
})

check('검수: 강추 금칙어를 잡는다', () => {
  const campaign = baseCampaign()
  const a = analyze({
    draft: { title: '포항 추어탕 전주추어탕, 강추합니다', body: '포항 한식 맛집 다녀왔어요', hashtags: '' },
    conditions: campaign.conditions,
    checklist: {},
    settings: { forbidden: ['강추'] },
    tone: campaign.tone,
    business: campaign.business,
  })
  assert.ok(a.forbiddenHits.some((h) => h.find === '강추'))
})

/* 4. 내장 바로-글 생성기 */
const quick = buildQuickDraft(baseCampaign())
check('내장 생성기: 제목에 키워드와 업체명', () => {
  assert.match(quick.title, /포항 추어탕/)
  assert.match(quick.title, /전주추어탕/)
})
check('내장 생성기: 인사·공정위·■ 소제목·매장 정보', () => {
  assert.match(quick.body, /^이 포스팅은 전주추어탕 죽도본점에서 추어탕 2인분을 제공받아 작성했습니다\./m)
  assert.match(quick.body, /안녕하세요!/)
  assert.match(quick.body, /■ 📍 포항 추어탕 전주추어탕 죽도본점 위치/)
  assert.match(quick.body, /■ 💬 /)
  assert.doesNotMatch(quick.body, /^■ \d+\./m)
  assert.match(quick.body, /✔ 영업시간 : 월~토 11:00~19:00/)
})
check('내장 생성기: 말한 메모가 본문에 존댓말로 들어간다', () => {
  // 짧은 줄로 끊기므로 줄바꿈을 지우고 확인한다.
  const flat = quick.body.replace(/\n/g, ' ')
  assert.match(flat, /비린 맛이 거의 없었어요/)
  assert.match(flat, /다시마 강황밥이 특이했어요/)
  assert.match(flat, /다음에 또 가고 싶어요/)
  assert.doesNotMatch(quick.body, /ㅋㅋ|ㅎㅎ/)
})
check('내장 생성기: 확인 안 된 값은 [확인 필요]', () => {
  const c = baseCampaign({ business: { ...baseCampaign().business, phone: '', parking: '' } })
  const q = buildQuickDraft(c)
  // 메모에 주차 이야기가 있으면 그 문장을, 없으면 [확인 필요]로 남긴다.
  assert.match(q.body, /✔ (주차|라스트오더) : \[확인 필요\]/)
  // 메모에 주차 이야기가 있으면 그 문장을, 없으면 [확인 필요]로 남긴다.
  assert.match(q.body, /✔ (주차|라스트오더) : \[확인 필요\]/)
})
check('내장 생성기: 필수 해시태그 그대로 + 팁·게시 전 확인', () => {
  // 필수 태그는 그대로 앞에 두고, 뒤에 3층 태그를 덧붙인다.
  assert.ok(quick.hashtags.startsWith('#포항추어탕 #전주추어탕'), quick.hashtags)
  assert.match(quick.tips, /썸네일/)
  assert.match(quick.postCheck, /마감일 2026-12-09/)
})
check('내장 생성기: 배너 조건이면 배너 자리', () => {
  const q = buildQuickDraft(bannerCampaign)
  assert.match(q.body, /\[배너\] 디너의여왕 배너 코드복사 자리/)
})

check('프롬프트: 안내문의 요일·예약·매장 소개가 조건에 들어간다', () => {
  const c = baseCampaign({
    conditions: {
      ...baseCampaign().conditions,
      visitDays: '토 / 일',
      reservation: '당일 예약 및 방문 가능',
      intro: '현실판 배그 안전한 서바이벌 게임 105평 경기장',
    },
  })
  const text = buildPrompt({ campaign: c, settings, voice: {} })
  assert.match(text, /체험 가능 요일\(안내문\): 토 \/ 일/)
  assert.match(text, /예약 안내\(안내문\): 당일 예약 및 방문 가능/)
  assert.match(text, /매장 소개\(안내문에 적힌 문구/)
})

check('프롬프트: GPTs 원본 스타일은 ■ 1.~■ 6. 골격을 쓴다', () => {
  const c = baseCampaign({ tone: { ...baseCampaign().tone, referenceStyle: 'gpts' } })
  const text = buildPrompt({ campaign: c, settings, voice: {} })
  assert.match(text, /■ 1\. \{키워드\} \{업체명\} 위치/)
  assert.match(text, /■ 6\. \{업체명\} 총평/)
  assert.match(text, /소감 분해 규칙/)
  assert.match(text, /\[영수증 리뷰\] → \[클립 자막 1·2·3\]/)
  assert.match(text, /커스텀 GPTs 원본/)
})

check('존댓말 다듬기', () => {
  assert.equal(polite('맛있었어'), '맛있었어요.')
  assert.equal(polite('좋더라고'), '좋더라고요.')
  assert.equal(polite('깔끔하네'), '깔끔하네요.')
})

check('메모 문장 나누기', () => {
  const list = splitClauses('국물이 진했어. 면이 쫄깃했고\n반찬도 좋았어')
  assert.equal(list.length, 3)
})

/* 5. 출력 나누기 — 새 섹션 */
check('나누기: 사진 배치 팁·게시 전 확인', () => {
  const r = splitDraft(
    '[제목]\n제목입니다\n[본문]\n본문입니다\n[해시태그]\n#태그\n[사진 배치 팁]\n1. 외관\n[게시 전 확인]\n마감 12/9'
  )
  assert.equal(r.tips, '1. 외관')
  assert.equal(r.postCheck, '마감 12/9')
  assert.equal(r.body, '본문입니다')
})

/* 6. 검색형 제목·문단 기본값 (블로그 기본서 초급편 · 2026-12-07) */
check('제목: 25자 초과와 특수문자를 잡는다', () => {
  assert.equal(titleInfo('포항 추어탕 맛집 전주추어탕').ok, true)
  const long = titleInfo('포항 추어탕 맛집 전주추어탕, 비린 맛 없이 깔끔한 추어탕 후기!')
  assert.ok(long.over > 0)
  assert.ok(long.specials.includes(','))
  assert.ok(long.specials.includes('!'))
  assert.equal(long.ok, false)
})
check('내장 생성기: 제목 후보가 모두 25자 이내·특수문자 없음', () => {
  const q = buildQuickDraft(
    baseCampaign({ conditions: { ...baseCampaign().conditions, provide: '추어탕 2인분 세트' } })
  )
  q.titleCandidates.forEach((t) => {
    assert.ok(t.length <= 25, `${t} (${t.length}자)`)
    assert.equal(titleInfo(t).specials.length, 0, `${t}에 특수문자`)
  })
})
check('문단: 3줄 미만 문단과 사진-한 줄-사진을 센다', () => {
  const flat =
    '한 줄\n\n[사진] 외관\n\n한 줄\n\n[사진] 내부\n\n한 줄\n\n[사진] 메뉴\n\n한 줄\n\n[사진] 상차림\n\n한 줄'
  assert.ok(photoRhythm(flat).isPattern)
  const ok = paragraphStats(
    '[사진] a\n\n한 줄\n둘째 줄\n셋째 줄\n\n## 소제목\n\n[사진] b\n\n가\n나\n다'
  )
  assert.equal(ok.short, 0)
})
check('내장 생성기: 본문 문단이 1~6줄 리듬으로 나온다', () => {
  const q = buildQuickDraft(baseCampaign())
  const stats = paragraphStats(q.body)
  assert.equal(stats.long, 0, `6줄 초과 ${stats.long}개`)
  assert.ok(stats.max <= 6, `최대 ${stats.max}줄`)
  assert.equal(photoRhythm(q.body).isPattern, false)
})
check('프롬프트: 2026 상위 블로그 장치 4가지가 지시로 들어간다', () => {
  assert.match(p, /## 2026 상위 맛집 블로그 장치/)
  assert.match(p, /본문 첫 줄 롱테일 문장/)
  assert.match(p, /3줄 요약 \+ ✔ 매장 정보/)
  assert.match(p, /좋은 점 1·2·3 \/ 아쉬운 점 1/)
  assert.match(p, /먹는 순서와 메뉴 정보/)
  assert.match(p, /해시태그 3층/)
  assert.match(p, /✔ 라스트오더/)
  assert.match(p, /한 문단은 1~6줄/)
})
check('검수: 긴 제목은 제목 검사 항목에서 걸린다', () => {
  const campaign = baseCampaign()
  const a = analyze({
    draft: {
      title: '포항 추어탕 맛집 전주추어탕, 비린 맛 없이 깔끔한 추어탕 후기!',
      body: '본문',
      hashtags: '',
    },
    conditions: campaign.conditions,
    checklist: {},
    settings: {},
    tone: campaign.tone,
    business: campaign.business,
  })
  assert.equal(a.titleInfo.ok, false)
  assert.equal(a.checklist.find((i) => i.id === 'title_len').checked, false)
})
check('프롬프트: 제목 25자·소주제 4개·문단 1~6줄 규칙', () => {
  assert.match(p, /공백 포함 25자 이내/)
  assert.match(p, /인용구 소주제\) 4개 이상/)
  assert.match(p, /한 문단은 1~6줄/)
  assert.doesNotMatch(p, /한 문단 3~10줄/)
})

check('프롬프트: 자료가 적을 때 · 구술 메모 · 사장님 요청 · 출력 구성', () => {
  const c = baseCampaign({ memo: '음 그니까 국물이 진했고 바지락이랑 새우 들어간 것 같았음' })
  c.conditions.ownerRequests = '국내산 재료 강조'
  const prompt = buildPrompt({ campaign: c, settings: {}, voice: {} })
  assert.match(prompt, /자료가 적을 때 글쓰는 법/)
  assert.match(prompt, /자료를 더 달라고 묻지 말고/)
  assert.match(prompt, /업체 소개\(방문 전 참고 정보\)와 실제 방문 후기를 문단으로 구분/)
  assert.match(prompt, /\(확인\) 표시는 경험이 꼭 필요한 핵심 문장/)
  assert.match(prompt, /말하듯 적은 메모 처리/)
  assert.match(prompt, /메모에는 바지락과 새우, 메뉴판에는 아귀와 홍합/)
  assert.match(prompt, /사장님 요청 사항\(따로 나열하지 말고 본문 흐름에 자연스럽게 녹일 것\): 국내산 재료 강조/)
  assert.match(prompt, /\[제목 후보\]/)
  assert.match(prompt, /\[확인 필요 목록\]/)
  assert.match(prompt, /손님 얼굴이 나온 사진은 모자이크/)
  assert.match(prompt, /주차비 같은 방문 팁은 실제 금액/)
  // 메모가 없을 때도 경험을 지어내지 않는다
  const noMemo = buildPrompt({ campaign: baseCampaign({ memo: '' }), settings: {}, voice: {} })
  assert.match(noMemo, /맛·향·식감·직원 응대·대기 시간·만족도 같은 경험은 지어내지 말고/)
})

check('검수: 키워드 분산 · 사장님 요청 · 허위 경험 · 바뀔 수 있는 정보', () => {
  const body = [
    '안녕하세요 오늘은 포항 추어탕 후기예요.',
    '',
    '## 매장 정보',
    '⏰ 영업시간 : 10:00-21:00',
    '추어탕 한 그릇 11,000원이에요.',
    '',
    '## 추어탕',
    '국물이 정말 진하고 고소했어요.',
    '사장님이 친절하게 설명해 주셨어요.',
    '국내산 미꾸라지를 쓴다고 해요.',
    '',
    '## 마무리',
    '포항 추어탕 생각나면 또 올게요.',
    '주차비는 유료예요.',
  ].join('\n')
  const spread = keywordSpread(body, ['포항 추어탕'])
  assert.equal(spread[0].intro, true)
  assert.equal(spread[0].end, true)
  assert.equal(spread[0].clustered, false)

  const hits = ownerRequestHits(body, '국내산 미꾸라지 강조 / 단체석 언급')
  assert.equal(hits[0].ok, true)
  assert.equal(hits[1].ok, false)

  const flags = experienceFlags(body, '국물이 진했다')
  assert.ok(flags.some((f) => /고소/.test(f.line) && f.terms.includes('고소')))
  assert.ok(flags.some((f) => /친절/.test(f.line)))
  assert.ok(!flags.some((f) => /국내산/.test(f.line)), '출처를 밝힌 문장은 빼기')

  const vol = volatileInfo(body)
  assert.ok(vol.some((v) => v.kind === '영업시간'))
  assert.ok(vol.some((v) => v.kind === '가격'))

  assert.equal(tipAmountCheck(body), false)
  assert.equal(tipAmountCheck('주차비는 1시간 2,000원이에요.'), true)
  assert.equal(tipAmountCheck('주차는 건물 뒤에 하면 돼요.'), null)

  const c = baseCampaign({ memo: '국물이 진했다' })
  c.conditions.ownerRequests = '국내산 미꾸라지 강조'
  const a = analyze({
    draft: { title: '포항 추어탕 전주추어탕', body: body + '\n[동영상] 끓는 모습\n주소 : [확인 필요]', hashtags: '' },
    conditions: c.conditions,
    settings: {},
    tone: c.tone,
    business: c.business,
    memo: c.memo,
  })
  assert.equal(a.checklist.find((i) => i.id === 'owner_req').auto, true)
  assert.equal(a.checklist.find((i) => i.id === 'video').auto, true)
  assert.equal(a.checklist.find((i) => i.id === 'confirm_left').auto, false)
  assert.equal(a.checklist.find((i) => i.id === 'tip_amount').auto, false)
  assert.ok(a.experienceFlags.length >= 2)
})

console.log(results.join('\n'))
console.log(`\n${pass}개 통과${process.exitCode ? ' · 실패 있음' : ''}`)
