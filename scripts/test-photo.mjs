// '사진 넣고 쓰기' 모드 검증 — 사진 순서·7단 흐름·원샷 풀세트·사진 분석 프롬프트
// 실행: node scripts/test-photo.mjs
import assert from 'node:assert/strict'
import { newCampaign, normalizeState, campaignMode, defaultState } from '../src/lib/store.js'
import { buildPhotoDraft, photoExtras, PHOTO_TARGET_CHARS } from '../src/lib/photoDraft.js'
import { buildPhotoPrompt } from '../src/lib/photoPrompt.js'
import { buildPrompt, splitDraft } from '../src/lib/prompt.js'
import {
  classifyPhoto,
  groupPhotos,
  movePhoto,
  photoListText,
  newPhoto,
  MAX_PHOTOS,
} from '../src/lib/photo.js'
import { countChars, countHeadings, paragraphStats, titleInfo, photoSlots, longTailFirstLine, introSummary, prosConsCheck, hashtagLayersCheck } from '../src/lib/checks.js'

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
  ],
  description: '포항 영일대 근처에서 데이트와 모임에 어울리는 이자카야입니다.',
  features: ['데이트·모임에 어울리는 공간', '영일대 도보 3분'],
  conveniences: ['단체 이용 가능', '예약', '콜키지'],
  payment: ['네이버페이', '간편결제'],
  rating: 4.7,
  reviewCount: 317,
}

const PHOTOS = [
  '건물 외관과 간판',
  '3층 입구',
  '내부 전경',
  '테이블 자리',
  '창가 자리',
  '메뉴판',
  '2인 코스 전경',
  '볏짚타다끼 클로즈업',
  '모츠나베',
  '먹는 장면',
  '건배 장면',
  '주차장',
].map((caption, i) => newPhoto({ name: `KakaoTalk_${i + 1}.jpg`, caption }))

const MEMO =
  '오빠랑 둘이서 퇴근하고 저녁에 갔어. 영일대 근처라 바다 보고 걷다가 들어갔어. 조명이 은은하고 자리가 넓어서 이야기하기 좋았어. 2인 코스로 주문했는데 참치랑 연어 볏짚타다끼가 향이 확 올라와서 좋았어. 모츠나베 국물이 진해서 마지막에 밥 말아 먹기 좋았어. 사장님이 코스 순서랑 먹는 방법을 하나씩 설명해 주셨어. 콜키지가 된다고 해서 다음엔 와인을 챙겨 오고 싶어. 주차는 영일대 공영주차장에 했는데 도보 3분이라 멀지 않았어. 주말에는 예약하고 가는 게 좋을 것 같아. 다음에 기념일에 또 가고 싶어.'

const richCampaign = (patch = {}) =>
  newCampaign({
    mode: 'photo',
    name: '헤와다이닝',
    industry: 'food',
    length: 'long',
    photos: PHOTOS,
    placeInfo: PLACE,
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
      provide: '2인 코스 1회',
      photoMin: 15,
      needMap: true,
      needFairTrade: true,
      minChars: 2000,
    },
    memo: MEMO,
    ...patch,
  })

/* 1. 저장·모드 */
check('모드: 사진 넣고 쓰기를 저장·복원해도 사진과 캡션이 그대로다', () => {
  const photo = newPhoto({ name: 'a.jpg', caption: '내부 전경', thumb: 'data:image/jpeg;base64,AAA' })
  const c = newCampaign({ mode: 'photo', photos: [photo] })
  const state = normalizeState({ version: 2, campaigns: [c], activeId: c.id })
  const kept = state.campaigns[0]
  assert.equal(campaignMode(kept), 'photo')
  assert.equal(kept.photos.length, 1)
  assert.equal(kept.photos[0].caption, '내부 전경')
  assert.match(kept.photos[0].thumb, /^data:image/)
})

check('모드: 단계는 1(사진·소감)과 2(완성본)뿐이다', () => {
  const mk = (step) => {
    const c = newCampaign({ mode: 'photo', step })
    return normalizeState({ version: 2, campaigns: [c], activeId: c.id }).campaigns[0].step
  }
  assert.equal(mk(0), 1)
  assert.equal(mk(1), 1)
  assert.equal(mk(2), 2)
})

check('모드: 예전 캠페인은 그대로 체험단 리뷰로 남는다', () => {
  const c = newCampaign({ mode: undefined })
  assert.equal(campaignMode(c), 'review')
})

/* 2. 사진 도구 */
check('사진: 캡션으로 자리를 가늠한다', () => {
  assert.equal(classifyPhoto({ caption: '가게 외관과 간판' }), 'exterior')
  assert.equal(classifyPhoto({ caption: '내부 전경' }), 'interior')
  assert.equal(classifyPhoto({ caption: '메뉴판' }), 'menu')
  assert.equal(classifyPhoto({ caption: '먹는 장면' }), 'experience')
  assert.equal(classifyPhoto({ caption: '' }), '')
  assert.equal(classifyPhoto({ caption: '내부 전경' }), 'interior') // '전경'만 보고 외관으로 보지 않는다
})

check('사진: 올린 순서를 거스르지 않는다 (주차장이 뒤에 오면 앞으로 당기지 않음)', () => {
  const photos = [
    { caption: '외관' },
    { caption: '내부' },
    { caption: '메뉴' },
    { caption: '먹는 장면' },
    { caption: '주차장' },
  ].map((p) => newPhoto(p))
  const g = groupPhotos(photos)
  assert.equal(g.exterior.length, 1)
  assert.equal(g.interior.length, 1)
  assert.equal(g.menu.length, 1)
  // 마지막 주차장 사진은 앞 자리(위치)로 돌아가지 않고, 마지막에 쓴 자리(직접 경험)에 머문다
  assert.equal(g.experience.length, 2)
  assert.equal(g.experience[0].index, 3)
  assert.equal(g.experience[1].index, 4)
  const flat = [...g.exterior, ...g.interior, ...g.menu, ...g.experience].map((i) => i.index)
  assert.deepEqual(flat, [0, 1, 2, 3, 4])
})

check('사진: 앞뒤로 옮기기', () => {
  const photos = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(movePhoto(photos, 0, -1).map((p) => p.id), ['a', 'b', 'c'])
  assert.deepEqual(movePhoto(photos, 2, 1).map((p) => p.id), ['a', 'b', 'c'])
  assert.deepEqual(movePhoto(photos, 0, 1).map((p) => p.id), ['b', 'a', 'c'])
  assert.deepEqual(movePhoto(photos, 2, -1).map((p) => p.id), ['a', 'c', 'b'])
})

check('사진: 프롬프트용 목록에 순서와 캡션이 그대로 들어간다', () => {
  const text = photoListText(PHOTOS.slice(0, 3))
  assert.match(text, /^1\. KakaoTalk_1\.jpg — 건물 외관과 간판/m)
  assert.match(text, /^3\. KakaoTalk_3\.jpg — 내부 전경/m)
  assert.equal(photoListText([]), '(올린 사진 없음)')
  assert.ok(MAX_PHOTOS >= 30)
})

/* 3. 내장 생성기 — 원샷 풀세트 */
check('생성: 제목 후보 3개 · 25자 이내 · 특수문자 없음 · 키워드 포함', () => {
  const q = buildPhotoDraft(richCampaign())
  assert.equal(q.titleCandidates.length, 3)
  assert.ok(q.title.length <= 25, `${q.title} (${q.title.length}자)`)
  assert.equal(titleInfo(q.title).specials.length, 0)
  assert.ok(q.title.includes('포항 이자카야') || q.title.includes('헤와다이닝'))
})

check('생성: 공정위 문구가 본문 맨 위', () => {
  const q = buildPhotoDraft(richCampaign())
  assert.match(q.body.split('\n')[0], /제공받아 작성했습니다/)
  assert.match(q.body.split('\n')[0], /2인 코스 1회/)
})

check('생성: 7단 흐름(기본 정보·위치·내부·메뉴·경험·추천·총평)이 모두 나온다', () => {
  const q = buildPhotoDraft(richCampaign())
  const flat = q.body
  ;['기본 정보', ' 위치', '내부 분위기', '메뉴와', '직접 겪은 이야기', '추천하는 이유', '총평'].forEach((needle) => {
    assert.ok(flat.includes(needle), `${needle} 소제목 없음`)
  })
  assert.ok(countHeadings(q.body) >= 7, `소제목 ${countHeadings(q.body)}개`)
})

check('생성: 올린 사진 수만큼 [사진] 자리가 순서대로 나온다', () => {
  const q = buildPhotoDraft(richCampaign())
  const slots = photoSlots(q.body)
  // 실제로 올린 사진 수만큼만 자리를 잡는다 (모자란 장수는 확인 필요에 적는다)
  assert.equal(slots.length, PHOTOS.length, `사진 자리 ${slots.length}개`)
  const nums = slots.map((s) => Number((s.desc.match(/^(\d+)\./) || [])[1]))
  assert.deepEqual(nums, PHOTOS.map((_, i) => i + 1))
  assert.match(slots[0].desc, /건물 외관과 간판/)
  assert.match(slots[11].desc, /주차장/)
})

check('생성: 공백 제외 2,000자 목표를 채운다 (자료가 충분할 때)', () => {
  const q = buildPhotoDraft(richCampaign())
  const chars = countChars(q.body).noSpace
  assert.ok(chars >= PHOTO_TARGET_CHARS, `${chars}자 · 목표 ${PHOTO_TARGET_CHARS}자`)
})

check('생성: 한 문단 1~6줄 — 1~2줄 짧은 문단을 허용', () => {
  const stats = paragraphStats(buildPhotoDraft(richCampaign()).body)
  assert.equal(stats.long, 0, `6줄 초과 ${stats.long}개`)
  assert.ok(stats.max <= 6, `최대 ${stats.max}줄`)
})

check('생성: 롱테일 첫 줄 + 3줄 요약·✔ 정보 + 좋은 점/아쉬운 점', () => {
  const q = buildPhotoDraft(richCampaign())
  const long = longTailFirstLine(q.body, { region: '포항', keyword: '포항 이자카야' })
  assert.ok(long.ok, long.line)
  assert.ok(introSummary(q.body).ok, JSON.stringify(introSummary(q.body)))
  assert.ok(prosConsCheck(q.body).ok, JSON.stringify(prosConsCheck(q.body)))
  assert.match(q.body, /✔ 라스트오더\.\./)
})

check('생성: 메뉴 이름 전수 + 가격 병기 + 해시태그 3층', () => {
  const q = buildPhotoDraft(richCampaign())
  assert.match(q.body, /데이트 전용 2인 코스 73,500원/)
  assert.match(q.body, /참치\+연어 볏짚타다끼 34,500원/)
  const layers = hashtagLayersCheck(q.hashtags.split(' '))
  assert.ok(layers.ok, `${q.hashtags}`)
})

check('생성: 먹는 순서를 첫 입·마무리로 드러낸다', () => {
  const q = buildPhotoDraft(richCampaign())
  assert.match(q.body, /첫 입은 이랬어요/)
  assert.match(q.body, /마무리는 이렇게 했어요/)
})

check('생성: 본문에 이모지를 쓰지 않는다 (소제목 ■, 요약 ・·✔ 줄만 예외)', () => {
  const q = buildPhotoDraft(richCampaign())
  q.body
    .split('\n')
    .filter((line) => line.trim() && !/^\s*(■|[・✔])/.test(line.trim()))
    .forEach((line) => {
      assert.doesNotMatch(line, /\p{Extended_Pictographic}/u, `이모지: ${line}`)
    })
})

check('생성: 소감의 장면이 빠지지 않고 살아 있다', () => {
  const flat = buildPhotoDraft(richCampaign()).body.replace(/\n/g, ' ')
  ;['볏짚타다끼', '모츠나베', '콜키지', '영일대 공영주차장', '설명해 주셨어', '기념일'].forEach((word) => {
    assert.ok(flat.includes(word), `${word} 없음`)
  })
})

check('생성: 소감이 없으면 맛·응대를 지어내지 않고, 모르는 값은 [확인 필요]로 둔다', () => {
  const c = richCampaign({
    memo: '',
    photos: PHOTOS.slice(0, 5),
    placeInfo: null,
    business: { name: '헤와다이닝', address: '', phone: '', hours: '', holiday: '', parking: '', menus: '' },
  })
  const q = buildPhotoDraft(c)
  assert.doesNotMatch(q.body, /맛있|친절|바삭|고소|향이 좋/)
  assert.ok(q.body.includes('[확인 필요]'))
  assert.match(q.checkList, /영업시간|주소/)
})

check('생성: 말한 문장의 끝을 존댓말로 다듬는다', () => {
  const c = richCampaign({ memo: '자리가 넓어서 편했어. 주차는 건물 뒤에 했는데 자리가 몇 개 없어서 일찍 가는 게 좋을 것 같아.' })
  const q = buildPhotoDraft(c)
  assert.match(q.body, /좋을 것 같아요/)
  assert.doesNotMatch(q.body, /같아\.$/m)
})

check('생성: 주차 이야기는 내부가 아니라 위치 자리로 간다', () => {
  const c = richCampaign({
    memo: '안으로 들어가니까 자리가 넓고 조용했어. 주차는 건물 뒤에 했는데 자리가 몇 개 없어서 일찍 가는 게 좋을 것 같아.',
  })
  const q = buildPhotoDraft(c)
  const at = q.body.indexOf('주차는 건물 뒤에')
  assert.ok(at > 0, '주차 문장이 본문에 없음')
  assert.ok(at < q.body.indexOf('내부 분위기'), '주차 문장이 내부 분위기 뒤에 있음')
})

check('생성: 필수 키워드가 본문에 모두 들어간다', () => {
  const q = buildPhotoDraft(richCampaign())
  ;['포항 이자카야', '영일대 술집'].forEach((kw) => {
    assert.ok(q.body.includes(kw), `${kw} 없음`)
  })
})

check('생성: 영수증 리뷰는 3~4문장 200자 이내', () => {
  const q = buildPhotoDraft(richCampaign())
  assert.ok(q.receipt.length <= 200, `${q.receipt.length}자`)
  assert.ok(q.receipt.length >= 20)
  const sentences = q.receipt.split(/(?<=[.!?])\s+/).filter(Boolean)
  assert.ok(sentences.length >= 2 && sentences.length <= 4, `${sentences.length}문장`)
  assert.match(q.receipt, /다녀왔어요/)
})

check('생성: 클립 자막 3줄 · 인스타 첫 줄 [협찬] · 해시태그 10개 이내', () => {
  const q = buildPhotoDraft(richCampaign())
  const clip = q.clip.split('\n').filter(Boolean)
  assert.equal(clip.length, 3)
  assert.match(clip[0], /^1\. /)
  assert.match(q.caption.split('\n')[0], /^\[협찬\] /)
  const tags = (q.caption.match(/#[^\s#]+/g) || []).length
  assert.ok(tags <= 10, `해시태그 ${tags}개`)
})

check('생성: 스레드 캡션은 2~3문장', () => {
  const q = buildPhotoDraft(richCampaign())
  const sentences = q.thread.split(/(?<=[.!?])\s+/).filter(Boolean)
  assert.ok(sentences.length >= 2 && sentences.length <= 3, `${sentences.length}문장`)
})

check('생성: 확인 필요 목록에 부족한 사진·캡션 없는 사진을 적는다', () => {
  const c = richCampaign({
    photos: [...PHOTOS.slice(0, 4), newPhoto({ name: 'x.jpg', caption: '' })],
    conditions: { ...richCampaign().conditions, photoMin: 10 },
  })
  const q = buildPhotoDraft(c)
  assert.match(q.checkList, /사진 5장 더|사진 5장/)
  assert.match(q.checkList, /캡션 없는 사진 1장/)
})

check('생성: 캡션이 없어도 사진을 본 것처럼 꾸미지 않는다', () => {
  const c = richCampaign({ memo: '', photos: [newPhoto({ name: 'a.jpg' }), newPhoto({ name: 'b.jpg' })] })
  const q = buildPhotoDraft(c)
  assert.doesNotMatch(q.body, /사진에는 .*이 담겨 있어요/)
  assert.doesNotMatch(q.body, /예쁘|고급|아늑|넓은 창/)
})

check('생성: 사진이 없어도 오류 없이 안내 초안을 만든다', () => {
  const c = newCampaign({ mode: 'photo', name: '빈 캠페인' })
  const q = buildPhotoDraft(c)
  assert.ok(q.body.length > 200)
  assert.ok(q.checkList.includes('정확한 주소'))
  assert.equal(countChars(q.body).noSpace > 0, true)
})

check('생성: 부가 산출물이 extras 로 옮겨진다', () => {
  const q = buildPhotoDraft(richCampaign())
  const extras = photoExtras(q)
  assert.ok(extras.receipt && extras.clip && extras.caption && extras.thread)
  assert.ok(extras.tips.includes('사진 12장'))
  assert.ok(extras.checkList)
})

check('생성: 사진 배치 팁이 올린 순서와 자리·부족한 장수를 알려 준다', () => {
  const q = buildPhotoDraft(richCampaign())
  assert.match(q.tips, /1번 → 위치와 외관/)
  assert.match(q.tips, /3번 → 내부 분위기/)
  assert.match(q.tips, /6번 → 메뉴와 서비스/)
  assert.match(q.tips, /사진이 3장 부족해요\(12\/15\)/)
})

/* 4. 프롬프트 */
check('프롬프트: 사진 순서·캡션과 사진 분석 지침이 들어간다', () => {
  const p = buildPhotoPrompt({ campaign: richCampaign(), settings: {}, voice: {} })
  assert.match(p, /올린 사진 \(순서대로/)
  assert.match(p, /1\. KakaoTalk_1\.jpg — 건물 외관과 간판/)
  assert.match(p, /눈으로 확인되는 것/)
  assert.match(p, /맛·향·식감·온도·응대·대기 시간/)
  assert.match(p, /사진에 없는 맛·향·서비스/)
})

check('프롬프트: 문체·분량·제목 규칙이 지침 그대로 들어간다', () => {
  const p = buildPhotoPrompt({ campaign: richCampaign(), settings: {}, voice: {} })
  assert.match(p, /8~15자/)
  assert.match(p, /1~3줄/)
  assert.match(p, /1~2줄 짧은 문단/)
  assert.match(p, /3줄 요약 \+ ✔ 매장 정보/)
  assert.match(p, /좋은 점 1·2·3 \/ 아쉬운 점 1/)
  assert.match(p, /롱테일 첫 줄/)
  assert.match(p, /2,000자/)
  assert.match(p, /지역명 \+ 동네명 \+ 업종\/필수 키워드 \+ 업체명/)
  assert.match(p, /\[제목 후보\]/)
  assert.match(p, /\[최종 제목\]/)
  assert.match(p, /이모지·이모티콘을 쓰지 않는다/)
})

check('프롬프트: 원샷 풀세트 6종 출력 형식이 모두 있다', () => {
  const p = buildPhotoPrompt({ campaign: richCampaign(), settings: {}, voice: {} })
  ;['[본문]', '[해시태그]', '[영수증 리뷰]', '[클립 자막]', '[인스타 캡션]', '[스레드 캡션]', '[확인 필요]'].forEach(
    (mark) => assert.ok(p.includes(mark), `${mark} 없음`)
  )
})

check('프롬프트: 사진 모드에서는 전용 프롬프트를 쓴다', () => {
  const p = buildPrompt({ campaign: richCampaign(), settings: {}, voice: {} })
  assert.match(p, /사진 넣고 쓰기/)
  assert.match(p, /올린 사진 \(순서대로/)
})

/* 5. AI 결과 붙여넣기 */
check('붙여넣기: 사진 모드 출력(원샷 풀세트)을 제목·본문·부가 산출물로 나눈다', () => {
  const text = `[제목 후보]
1. 포항 이자카야 헤와다이닝 오빠와 함께
2. 포항 이자카야 헤와다이닝 사진 후기
3. 영일대 술집 헤와다이닝 방문 후기

[최종 제목]
포항 이자카야 헤와다이닝 오빠와 함께

[본문]
이 포스팅은 헤와다이닝에서 2인 코스 1회를 제공받아 작성했습니다.

■ ✅ 기본 정보
상호 : 헤와다이닝

[해시태그]
#포항이자카야

[영수증 리뷰]
맛있게 먹고 왔어요.

[클립 자막]
1. 첫 줄
2. 둘째 줄
3. 셋째 줄

[인스타 캡션]
[협찬] 헤와다이닝 다녀왔어요
#포항이자카야

[스레드 캡션]
다녀왔어요. 또 가고 싶어요.

[확인 필요]
- 주차 요금
- 사진 3장 더`
  const parts = splitDraft(text)
  assert.equal(parts.title, '포항 이자카야 헤와다이닝 오빠와 함께')
  assert.equal(parts.titleCandidates.length, 3)
  assert.match(parts.body, /^이 포스팅은/)
  assert.match(parts.body, /■ ✅ 기본 정보/)
  assert.equal(parts.receipt, '맛있게 먹고 왔어요.')
  assert.match(parts.clip, /3\. 셋째 줄/)
  assert.match(parts.caption, /^\[협찬\]/)
  assert.match(parts.thread, /또 가고 싶어요/)
  assert.match(parts.checkList, /주차 요금/)
  assert.match(parts.checkList, /사진 3장 더/)
})

check('붙여넣기: [확인 필요 목록] 표기도 그대로 읽는다', () => {
  const parts = splitDraft('[본문]\n본문\n\n[확인 필요 목록]\n- 영업시간')
  assert.match(parts.checkList, /영업시간/)
})

/* 6. 기본 상태 */
check('기본 상태: 예전 저장본에 photos 칸이 없어도 빈 배열로 채운다', () => {
  const c = newCampaign()
  delete c.photos
  const state = normalizeState({ version: 2, campaigns: [c], activeId: c.id })
  assert.deepEqual(state.campaigns[0].photos, [])
  assert.ok(defaultState().campaigns.length >= 1)
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과${process.exitCode ? ' · 실패 있음' : ''}`)
