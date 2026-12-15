// 플레이스 링크 자동 채우기 검증 — 주소 인식·빈 칸만 채우기·요약 줄·업종 추정
// 실행: node scripts/test-placefetch.mjs
import assert from 'node:assert/strict'
import {
  isPlaceLink,
  placeToCampaign,
  applyPlace,
  placeSummaryLines,
  industryFromCategory,
  PLACE_API,
} from '../src/lib/placeInfo.js'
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

// 2026-12-15 실제 API가 내려준 백밀칼국수 응답을 그대로 줄인 것.
const BAEKMIL = {
  placeId: '2060740316',
  name: '백밀칼국수',
  category: '칼국수,만두',
  roadAddress: '경북 포항시 북구 장성로 6 1층',
  address: '경북 포항시 북구 장성동 1441-4',
  phone: '054-232-3226',
  hoursText: '매일 11:00~20:00 (브레이크 15:00~17:00, 라스트오더 19:15)',
  hours: [{ days: '매일', start: '11:00', end: '20:00', break: '15:00~17:00', lastOrder: '19:15' }],
  breakTime: '15:00~17:00',
  lastOrder: '19:15',
  closed: '',
  holiday: '',
  parking: '전용주차장완비 (무료)',
  menus: [
    { name: '백밀칼국수(대표메뉴)', price: '11,000원', representative: true },
    { name: '빠삭손만두', price: '7,000원', representative: true },
  ],
  menuText: '백밀칼국수(대표메뉴) 11,000원 · 빠삭손만두 7,000원',
  rating: 4.87,
  reviewCount: 1350,
  features: ['대표 메뉴: 백밀칼국수(대표메뉴) 11,000원'],
  sourceUrl: 'https://m.place.naver.com/restaurant/2060740316/home',
}

const MODUPI = {
  placeId: '48268421',
  name: '모모두피탈모센터',
  category: '두피,탈모관리',
  roadAddress: '경북 포항시 북구 용두산길 6 포의빌딩 401호',
  address: '경북 포항시 북구 두호동 1083-3',
  phone: '0507-1493-0107',
  hoursText: '월·화·수·목·금·토 10:00~19:30',
  closed: '매주 일요일 휴무 · 12/25 성탄절 휴무',
  holiday: '매주 일요일 휴무 · 12/25 성탄절 휴무',
  parking: '본 건물 옆 전용 주차장이 있습니다. (무료)',
  menus: [{ name: '두피 정밀진단', price: '무료' }],
  menuText: '두피 정밀진단 무료',
}

check('플레이스 주소로 알아본다 — naver.me·모바일·지도·장소번호', () => {
  assert.equal(isPlaceLink('https://naver.me/F2Zuxg9I'), true)
  assert.equal(isPlaceLink('https://m.place.naver.com/restaurant/2060740316/home'), true)
  assert.equal(isPlaceLink('https://map.naver.com/p/entry/place/48268421?placePath=%2Fhome'), true)
  assert.equal(isPlaceLink('  https://map.naver.com/?pinId=48268421  '), true)
  assert.equal(isPlaceLink('https://blog.naver.com/perfume7942/223456789'), false)
  assert.equal(isPlaceLink('포항 장성동 칼국수집'), false)
})

check('주소는 새 API(/api/place-fetch)로 물어본다', () => {
  assert.match(PLACE_API, /\/api\/place-fetch$/)
})

check('플레이스 정보가 매장 칸으로 옮겨진다 — 영업시간·휴무·주차·메뉴', () => {
  const mapped = placeToCampaign(BAEKMIL)
  assert.equal(mapped.business.name, '백밀칼국수')
  assert.match(mapped.business.address, /장성로 6/)
  assert.equal(mapped.business.phone, '054-232-3226')
  assert.match(mapped.business.hours, /브레이크 15:00~17:00/)
  assert.match(mapped.business.hours, /라스트오더 19:15/)
  assert.match(mapped.business.parking, /무료/)
  assert.match(mapped.business.menus, /11,000원/)
  assert.equal(mapped.industry, 'food')
})

check('두피·탈모 업종은 뷰티로 잡는다', () => {
  assert.equal(industryFromCategory('두피,탈모관리'), 'beauty')
  assert.equal(industryFromCategory('칼국수,만두'), 'food')
})

check('빈 칸만 채운다 — 내가 적은 값은 그대로', () => {
  const base = newCampaign()
  base.name = '새 캠페인'
  base.business = { ...base.business, phone: '010-0000-0000', name: '' }
  const next = applyPlace(base, BAEKMIL)
  assert.equal(next.business.phone, '010-0000-0000', '적어 둔 전화번호를 덮어씀')
  assert.equal(next.business.name, '백밀칼국수')
  assert.match(next.business.hours, /11:00~20:00/)
  assert.equal(next.name, '백밀칼국수')
  assert.equal(next.placeInfo.placeId, '2060740316')
})

check('이미 다 적혀 있으면 값이 그대로다', () => {
  const base = newCampaign()
  const full = {
    name: '내가 쓴 상호',
    address: '내가 쓴 주소',
    phone: '054-111-1111',
    hours: '내가 쓴 시간',
    holiday: '내가 쓴 휴무',
    parking: '내가 쓴 주차',
    menus: '내가 쓴 메뉴',
  }
  base.business = { ...base.business, ...full }
  const next = applyPlace(base, BAEKMIL)
  Object.entries(full).forEach(([k, v]) => assert.equal(next.business[k], v, `${k} 덮어씀`))
})

check('요약 줄 — 주소·전화·영업·휴무·주차·메뉴 수', () => {
  const lines = placeSummaryLines(BAEKMIL)
  assert.ok(lines.some((l) => /장성로 6/.test(l)))
  assert.ok(lines.some((l) => /054-232-3226/.test(l)))
  assert.ok(lines.some((l) => /^영업 매일 11:00~20:00/.test(l)))
  assert.ok(lines.some((l) => /^주차 전용주차장완비/.test(l)))
  assert.ok(lines.some((l) => /메뉴 2가지/.test(l)))
  const modupi = placeSummaryLines(MODUPI)
  assert.ok(modupi.some((l) => /일요일 휴무/.test(l)), '휴무가 요약에 없음')
})

check('휴무가 없으면 요약에 휴무 줄을 넣지 않는다', () => {
  const lines = placeSummaryLines(BAEKMIL)
  assert.ok(!lines.some((l) => /휴무/.test(l)))
})

check('캠페인에 저장된 placeInfo(주소는 hours 문자열)에서도 요약이 나온다', () => {
  const saved = placeToCampaign(BAEKMIL).placeInfo
  const lines = placeSummaryLines(saved)
  assert.ok(lines.some((l) => /^영업 매일 11:00~20:00/.test(l)), 'placeInfo의 영업시간이 빠짐')
  assert.ok(lines.some((l) => /054-232-3226/.test(l)))
})

console.log(results.join('\n'))
console.log(`\n${pass}건 통과${process.exitCode ? ' · 실패 있음' : ''}`)
