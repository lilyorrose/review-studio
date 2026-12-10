// 리뷰노트·디너의여왕 안내문 / 네이버 플레이스 복붙 파서 검증
// 실행: node scripts/test-parse.mjs
import assert from 'node:assert/strict'
import { parseNotice, parsePlacePaste } from '../src/lib/parse.js'
import { deriveThumb, cleanStoreName } from '../src/lib/thumb.js'
import { findTimeIssues } from '../src/lib/checks.js'
import { splitDraft } from '../src/lib/prompt.js'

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

/* ------------------------------------------------------------------ */
/* 1. 리뷰노트 안내문 — 매장 정보까지 자동 추출                         */
/* ------------------------------------------------------------------ */
const REVIEWNOTE = `[리뷰노트] 포항 물회 맛집 '퐝물회' 체험단 모집

■ 업체명 : 퐝물회
■ 제공 내역 : 물회 2인 세트 + 오징어통숙회
■ 방문 주소 : 경북 포항시 북구 해안로 12 2층
■ 영업시간 : 매일 11:00 ~ 21:00 (브레이크타임 15:00~17:00)
■ 정기휴무 : 매주 월요일
■ 전화번호 : 054-242-7777
■ 주차 : 건물 뒤 2시간 무료
■ 체험 가능 기간 : 2026-12-01 ~ 2026-12-20
■ 체험 가능 요일 : 수요일 ~ 일요일 17:00 ~ 20:00 (토요일 제외)
■ 마감일 : 2026-12-15

■ 필수 키워드 : 포항 물회 맛집, 포항 물회, 퐝물회
■ 필수 해시태그 : #포항물회 #퐝물회

■ 체험단 미션
- 사진 15장 이상
- 글자 수 1,000자 이상
- 네이버 지도 첨부
- 공정위 문구 표기
- 영수증 리뷰 작성`

const r = parseNotice(REVIEWNOTE, 2026)

check('리뷰노트: 업체명', () => assert.equal(r.businessName, '퐝물회'))
check('리뷰노트: 주소', () => assert.match(r.business.address, /해안로 12/))
check('리뷰노트: 전화', () => assert.equal(r.business.phone, '054-242-7777'))
check('리뷰노트: 영업시간', () => {
  assert.match(r.business.hours, /11:00/)
  assert.match(r.business.hours, /21:00/)
})
check('리뷰노트: 정기휴무', () => assert.match(r.business.holiday, /월요일/))
check('리뷰노트: 주차', () => assert.match(r.business.parking, /2시간 무료/))
check('리뷰노트: 체험 가능 시간(visitTime)', () => {
  assert.match(r.conditions.visitTime, /수요일/)
  assert.match(r.conditions.visitTime, /토요일 제외/)
})
check('리뷰노트: 영업시간에 체험단 문구가 섞이지 않음', () => {
  assert.doesNotMatch(r.business.hours, /체험|제외/)
  assert.notEqual(r.business.hours, r.conditions.visitTime)
})
check('리뷰노트: 조건(키워드·글자수·사진·지도·영수증)', () => {
  assert.deepEqual(r.conditions.keywords, ['포항 물회 맛집', '포항 물회', '퐝물회'])
  assert.equal(r.conditions.minChars, 1000)
  assert.equal(r.conditions.photoMin, 15)
  assert.equal(r.conditions.needMap, true)
  assert.equal(r.conditions.needReceipt, true)
})
check('리뷰노트: 마감일', () => assert.equal(r.conditions.deadline, '2026-12-15'))
check('리뷰노트: 인식 개수', () => {
  assert.ok(r.recognized >= 16, `recognized=${r.recognized}/${r.total}`)
})

/* 1-2. 리뷰노트 실제 양식 — 제공서비스/물품 · 체험 가능 요일·시간 · 매장 소개 블록 */
const LASER = `[경북/포항시] 레이저아레나 포항점
블로그
방문형
기타
0P
체험단 신청기간
11/23 (월) ~ 12/3 (목)
리뷰어 발표
12/4 (금)
체험기간
12/4 (금) ~ 12/17 (목)
리뷰 마감
12/17 (목)
주최자
레이저아레나 포항점 사장님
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
현실판 배그 안전한 서바이벌 게임 남녀노소 누구나 즐길수 있는곳 상쾌하고 쾌적한 공간 105평 경기장. 45평 대기실 한 경기에 22인 동시입장 가능 44인 까지 대관 가능!!!
공정위 문구(배너)
공정위 이미지 주소 복사
공정위문구 이용 가이드 : https://www.reviewnote.co.kr/notices/83`

const laser = parseNotice(LASER, 2026)

check('리뷰노트 실제 양식: 제공서비스/물품을 제공 내역으로', () => {
  assert.match(laser.conditions.provide, /1인2게임/)
  assert.match(laser.conditions.provide, /42,000원/)
})
check('리뷰노트 실제 양식: 체험 가능 요일·시간을 따로 읽는다', () => {
  assert.match(laser.conditions.visitDays, /토/)
  assert.match(laser.conditions.visitDays, /일/)
  assert.match(laser.conditions.visitTime, /1시/)
  assert.match(laser.conditions.visitTime, /4시 30분/)
  assert.doesNotMatch(laser.conditions.visitTime, /토\s*\/\s*일/)
})
check('리뷰노트 실제 양식: 당일 예약 안내', () => {
  assert.match(laser.conditions.reservation, /당일 예약/)
})
check('리뷰노트 실제 양식: 매장 소개 블록을 잡는다', () => {
  assert.match(laser.conditions.intro, /현실판 배그/)
  assert.match(laser.conditions.intro, /105평/)
  assert.doesNotMatch(laser.conditions.intro, /리뷰어가 매장에 직접/)
})
check('리뷰노트 실제 양식: 업종은 놀거리(activity)', () => assert.equal(laser.industry, 'activity'))
check('리뷰노트 실제 양식: 주소·전화·미션', () => {
  assert.match(laser.business.address, /해안로 131/)
  // 안내문의 '담당자 연락처'는 가게 전화가 아니라서 비워 둔다(확인 필요로 남김).
  assert.notEqual(laser.business.phone, '010-4949-9595')
  assert.equal(laser.business.phone, '')
  assert.equal(laser.conditions.photoMin, 15)
  assert.equal(laser.conditions.minChars, 1000)
  assert.equal(laser.conditions.needVideo, true)
  assert.equal(laser.conditions.needMap, true)
  assert.equal(laser.conditions.needFairTrade, true)
  assert.equal(laser.conditions.deadline, '2026-12-17')
  assert.deepEqual(laser.conditions.keywords, ['포항놀거리', '영일대놀거리', '포항영일대핫플'])
})
check('리뷰노트 실제 양식: 영업시간은 비어 있고 체험 시간으로 채우지 않는다', () => {
  assert.equal(laser.business.hours, '')
  assert.equal(laser.business.parking, '')
})

/* ------------------------------------------------------------------ */
/* 2. 디너의여왕 — 영업시간 없이 '체험 가능 시간'만 있는 경우            */
/* ------------------------------------------------------------------ */
const DINNER = `[디너의여왕] 포항 카페 '모모앤쥬시' 체험단 모집

■ 업체 정보
- 상호명 : 모모앤쥬시
- 주소 : 경북 포항시 남구 대잠동 1234-5
- 전화 : 054-111-2222
- 주차 : 매장 앞 주차 가능

■ 제공 내역 : 음료 2잔 + 디저트 1개
■ 체험 가능 시간 : 화~금 14:00~18:00 (주말 제외)
■ 리뷰 마감 : 2026년 12월 20일

■ 필수 키워드 : 포항 카페, 모모앤쥬시
■ 사진 10장 이상, 1,200자 이상`

const d = parseNotice(DINNER, 2026)

check('디너의여왕: 영업시간은 비어 있음(체험 시간으로 채우지 않음)', () => assert.equal(d.business.hours, ''))
check('디너의여왕: 체험 가능 시간', () => assert.match(d.conditions.visitTime, /14:00/))
check('디너의여왕: 주소', () => assert.match(d.business.address, /대잠동|포항시 남구/))
check('디너의여왕: 주차', () => assert.match(d.business.parking, /주차/))
check('디너의여왕: 시간 혼동 경고 없음(아직 원고 없음)', () => {
  const issues = findTimeIssues({ body: '', business: d.business, conditions: d.conditions })
  assert.equal(issues.length, 0)
})

/* 2-1. 영업시간 라벨 없이 체험 시간만 두 줄로 적힌 경우 */
const WRAPPED = `[디너의여왕] 포항 참치 맛집 체험단 모집
■ 상호명 : 참치일번지
■ 주소 : 경북 포항시 북구 두호동 12
■ 체험 가능 요일
수요일 ~ 일요일
17:00 ~ 20:00 (토요일 제외)
■ 필수 키워드 : 포항 참치 맛집
■ 사진 10장 이상, 1,000자 이상`
const w = parseNotice(WRAPPED, 2026)
check('디너의여왕: 줄바꿈된 체험 시간을 visitTime으로', () => {
  assert.match(w.conditions.visitTime, /수요일/)
  assert.match(w.conditions.visitTime, /17:00/)
})
check('디너의여왕: 체험 시간이 영업시간으로 새지 않음', () => assert.equal(w.business.hours, ''))

/* ------------------------------------------------------------------ */
/* 3. 네이버 플레이스 복붙                                              */
/* ------------------------------------------------------------------ */
const PLACE = `포항 오션뷰 파티룸
포항시 북구 해안로 12 2층
4.9
리뷰 218
파티룸
영업시간
매일 10:00 - 22:00
브레이크타임 15:00 - 17:00
라스트오더 21:00
휴무일
매주 화요일
전화번호
054-242-7777
주차
건물 뒤 주차장 2시간 무료
메뉴
기본 3시간 60,000원
생일 데코 20,000원
오션뷰 룸 80,000원
예약
네이버 예약 가능`

const p = parsePlacePaste(PLACE)
const pf = p.fields

check('플레이스: 상호', () => assert.equal(pf.name, '포항 오션뷰 파티룸'))
check('플레이스: 주소', () => assert.match(pf.address, /해안로 12/))
check('플레이스: 전화', () => assert.equal(pf.phone, '054-242-7777'))
check('플레이스: 영업시간', () => {
  assert.match(pf.hours, /10:00/)
  assert.match(pf.hours, /22:00/)
})
check('플레이스: 브레이크타임도 함께', () => assert.match(pf.hours, /브레이크/))
check('플레이스: 휴무', () => assert.match(pf.holiday, /화요일/))
check('플레이스: 주차', () => assert.match(pf.parking, /2시간 무료/))
check('플레이스: 메뉴·가격', () => {
  assert.match(pf.menus, /60,000원/)
  assert.match(pf.menus, /20,000원/)
})
check('플레이스: 채운 칸 수', () => assert.ok(p.count >= 6, `count=${p.count} (${p.found.join(',')})`))
check('플레이스: 업종 추정', () => assert.equal(p.industry, 'party'))

/* ------------------------------------------------------------------ */
/* 4. 시간 혼동 검증기                                                   */
/* ------------------------------------------------------------------ */
const badBody = [
  '📍 주소 : 경북 포항시 북구 해안로 12',
  '⏰ 영업시간 : 수~일 17:00~20:00 (체험 가능, 토요일 제외)',
  '📅 휴무 : 매주 월요일',
].join('\n')

check('검증: ⏰ 줄에 체험단 문구 → 빨간 경고', () => {
  const issues = findTimeIssues({
    body: badBody,
    business: { hours: '수~일 17:00~20:00 (체험 가능, 토요일 제외)' },
    conditions: { visitTime: '수~일 17:00~20:00 (토요일 제외)' },
  })
  assert.ok(issues.length >= 1)
  assert.ok(issues.some((i) => /체험단|방문|요일/.test(i.reason)))
})

check('검증: visitTime = hours 로 똑같이 들어간 경우', () => {
  const issues = findTimeIssues({
    body: '⏰ 영업시간 : 17:00~20:00',
    business: { hours: '17:00~20:00' },
    conditions: { visitTime: '17:00~20:00' },
  })
  assert.ok(issues.some((i) => i.type === 'same-value'))
})

check('검증: 정상 원고는 경고 없음', () => {
  const issues = findTimeIssues({
    body: '⏰ 영업시간 : 매일 11:00~21:00\n📅 휴무 : 매주 월요일',
    business: { hours: '매일 11:00~21:00' },
    conditions: { visitTime: '수~일 17:00~20:00 (토요일 제외)' },
  })
  assert.equal(issues.length, 0)
})

/* ------------------------------------------------------------------ */
/* 5. 썸네일 자동 채움                                                   */
/* ------------------------------------------------------------------ */
check('썸네일: 빈 칸 자동값(라벨·매장명·후킹)', () => {
  const campaign = {
    name: '새 캠페인',
    industry: 'food',
    conditions: { keywords: ['포항 물회 맛집', '포항 물회'], provide: '물회 2인 세트 + 오징어통숙회', place: '경북 포항시 북구 해안로 12' },
    business: { name: '포항 퐝물회', address: '경북 포항시 북구 해안로 12' },
    memo: '- 4명이서 방문, 뷰 좋았음',
    draft: { title: '포항 물회 맛집 퐝물회, 오징어통숙회가 통째로 올라온 물회' },
    thumb: { label: '', store: '', hook: '' },
  }
  const t = deriveThumb(campaign)
  assert.equal(t.label, '포항 물회 맛집')
  assert.equal(t.store, '퐝물회')
  assert.match(t.hook, /오징어통숙회가 통째로 올라온 물회/)
})

check('썸네일: 지역 접두어 제거', () => {
  assert.equal(cleanStoreName('포항 퐝물회', '경북 포항시 북구 해안로 12'), '퐝물회')
})

check('썸네일: 업종 기본 라벨', () => {
  const t = deriveThumb({
    industry: 'food',
    conditions: { keywords: [] },
    business: { name: '모모앤쥬시', address: '경북 포항시 남구 대잠동 1' },
    draft: { title: '' },
  })
  assert.equal(t.label, '포항 맛집')
})

check('썸네일: 카페 신호가 있으면 카페 라벨', () => {
  const t = deriveThumb({
    industry: 'food',
    conditions: { keywords: [] },
    business: { name: '모모앤쥬시 카페', address: '경북 포항시 남구 대잠동 1' },
    draft: { title: '' },
  })
  assert.equal(t.label, '포항 카페')
})

/* ------------------------------------------------------------------ */
/* 6. AI 결과 나누기                                                     */
/* ------------------------------------------------------------------ */
check('나누기: [제목] 한 줄 붙여쓰기', () => {
  const r = splitDraft('[제목] 포항 물회 맛집 다녀왔어요\n[본문]\n본문 내용\n[해시태그] #포항물회')
  assert.equal(r.title, '포항 물회 맛집 다녀왔어요')
  assert.equal(r.body, '본문 내용')
  assert.equal(r.hashtags, '#포항물회')
})

check('나누기: 콜론 형식', () => {
  const r = splitDraft('제목: 콜론 제목\n본문: 콜론 본문')
  assert.equal(r.title, '콜론 제목')
  assert.equal(r.body, '콜론 본문')
})

check('나누기: 부가 산출물', () => {
  const r = splitDraft('[제목]\n제목입니다\n[본문]\n본문입니다\n[영수증 리뷰]\n맛있게 먹었습니다\n[클립 자막]\n1. 자막')
  assert.equal(r.receipt, '맛있게 먹었습니다')
  assert.equal(r.clip, '1. 자막')
})

check('사장님 요청 사항을 따로 뽑는다 (줄 안 / 다음 줄)', () => {
  const inline = parseNotice(
    ['[리뷰노트] 바다칼국수 체험단', '필수 키워드: 포항 칼국수', '사장님 요청사항: 국내산 바지락만 쓴다는 점 강조해 주세요', '사진 15장 이상'].join('\n'),
    2026
  )
  assert.equal(inline.conditions.ownerRequests, '국내산 바지락만 쓴다는 점 강조해 주세요')
  assert.ok(inline.fields.find((f) => f.key === 'ownerRequests').ok)

  const nextLines = parseNotice(
    ['[디너의여왕] 바다칼국수', '업체 요청 사항', '1. 단체석 있다는 점 언급', '2. 아이 의자 구비', '■ 제공 내역', '칼국수 2인'].join('\n'),
    2026
  )
  assert.equal(nextLines.conditions.ownerRequests, '단체석 있다는 점 언급 / 아이 의자 구비')

  const none = parseNotice('[리뷰노트] 바다칼국수 체험단\n필수 키워드: 포항 칼국수', 2026)
  assert.equal(none.conditions.ownerRequests, '')
})

check('splitDraft: [제목 후보] · [확인 필요 목록] 칸을 나눈다', () => {
  const r = splitDraft(
    '[제목 후보]\n1. 포항 칼국수 바다칼국수 후기\n2. 포항 칼국수 맛집 바다칼국수\n3. 바다칼국수 포항 점심\n\n[제목]\n포항 칼국수 맛집 바다칼국수\n\n[본문]\n본문입니다\n주차 : [확인 필요]\n\n[확인 필요 목록]\n- 주차 가능 여부'
  )
  assert.equal(r.title, '포항 칼국수 맛집 바다칼국수')
  assert.equal(r.titleCandidates.length, 3)
  assert.equal(r.titleCandidates[0], '포항 칼국수 맛집 바다칼국수')
  assert.match(r.body, /주차 : \[확인 필요\]/)
  assert.equal(r.checkList, '- 주차 가능 여부')
  // [제목]이 없으면 첫 후보를 제목으로
  const r2 = splitDraft('[제목 후보]\n1. 첫 후보\n2. 둘째 후보\n[본문]\n본문')
  assert.equal(r2.title, '첫 후보')
})

/* ------------------------------------------------------------------ */
console.log(results.join('\n'))
console.log(`\n${pass}개 통과${process.exitCode ? ' · 실패 있음' : ''}`)
