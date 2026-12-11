// 실제 캠페인을 넣었을 때 내장 생성기가 뽑는 초안을 눈으로 확인한다.
// 실행: node scripts/preview-draft.mjs
import { buildQuickDraft } from '../src/lib/quickdraft.js'
import { paragraphStats, countHeadings } from '../src/lib/checks.js'
import { newCampaign } from '../src/lib/store.js'

export const LASER_MEMO =
  '원래 이곳이 처음 생겼을 때 모르는 사람들이랑 한 팀으로 했을 때 진짜 재밌었거든, 색깔별로 해서. 그리고 나는 초등학생 남학생들이랑 같은 팀이었는데 누나 여기 움직이지 말라면서 여기 있으라고 하고 얼마나 든든하고 재밌었는지 몰라. 사람이 많아야 재밌어야 돼. 근데 이번에는 비도 오고 해서 동생이랑 둘밖에 없어서 1대1로 했는데 결국엔 내가 졌어. 그런데도 처음에 와 갑자기 둘만 있는데 그 어두운 데서 동생이 나타나니까 너무 심장이 뛰더라고, 너무 무서워서 막 비명 지르고 했었단 말이야. 게임을 보통 가면 두 번 하니까 그다음 게임 할 때는 초등학생 여학생 둘이가 왔는데 걔네들이랑 팀전으로 했어. 결국엔 70점 차이로 우리가 당연히 이겼지. 근데 애들 상대로 이기면 뭐해. 그래서 내가 일부러 막 맞으러 다니고 애들이 나 쏘고 막 그렇게 했어. 여전히 재밌긴 하더라. 근데 처음에 총이 고장이 나가지고 내 총이 먹히질 않아가지고 그거는 좀 점검을 좀 해야겠더라. 그거는 아쉬운 점인데 확실히 레이저로 총 쏘고 하는 그거는 여전히 재밌긴 하더라고. 그런데 사람이 더 많이 하면 더 재밌을 것 같아'

export const LASER_INTRO =
  '현실판 배그 안전한 서바이벌 게임 남녀노소 누구나 즐길수 있는곳 상쾌하고 쾌적한 공간 105평 경기장. 45평 대기실 한 경기에 22인 동시입장 가능 44인 까지 대관 가능!!! ☆2시간 대관에 최대 80명도 받아봣습니다☆ (대기실 수용까지 60명)'

export const laserCampaign = (patch = {}) =>
  newCampaign({
    name: '레이저아레나 포항점',
    industry: 'activity',
    length: 'normal',
    conditions: {
      keywords: ['포항놀거리', '영일대놀거리', '포항영일대핫플'],
      hashtags: [],
      minChars: 1000,
      photoMin: 15,
      needVideo: true,
      needMap: true,
      needFairTrade: true,
      deadline: '2026-12-17',
      provide: '1인2게임.3명까지(42,000원)',
      place: '경북 포항시 북구 해안로 131 (두호동) 발렌타인호텔 상가. 7층',
      visitWindow: '2026-12-04 ~ 2026-12-17',
      visitDays: '토요일, 일요일',
      visitTime: '오후 1시 ~ 오후 4시 30분',
      reservation: '당일 예약 및 방문 가능',
      intro: LASER_INTRO,
      platform: '리뷰노트',
    },
    business: {
      name: '레이저아레나 포항점',
      address: '경북 포항시 북구 해안로 131 (두호동) 발렌타인호텔 상가. 7층',
      phone: '010-4949-9595',
      // 영업시간 — 2026-12-11 웹 확인 (2차 출처라 방문 전 전화 확인 권장)
      // 출처: 티스토리 '포항 레이저아레나' 글(네이버 지도 인용, 2024-05-04 작성·2025-02-05 수정)
      //   "영업시간: 평일 13:00-23:00, 주말 및 공휴일 11:00-23:00"
      //   https://chonomfarm.tistory.com/145
      //   Exa.ai 장소 집계(최근 업데이트 표시)도 요일별 동일: 평일 13:00-23:00, 주말 11:00-23:00
      // 라스트오더·마지막 입장 시각은 어느 출처에서도 확인되지 않아 넣지 않는다.
      // 전화번호는 안내문·메모에 적힌 010-4949-9595를 그대로 둔다.
      // 웹상 매장 대표번호는 054-610-9595로도 확인되니, 발행 전 어느 번호가 맞는지 전화로 확인할 것.
      hours: '평일 13:00–23:00 · 주말·공휴일 11:00–23:00',
      holiday: '',
      // 주차 — 확인 불가. 방문 후기(티스토리 위 글)에 건물 앞 도로 주차·옆 두호동 행정복지센터
      // 주차장 이용 언급만 있고, 매장 전용 주차장 유무·무료/유료는 공식 안내가 없다.
      // 그래서 빈 값 그대로 두고 [확인 필요]로 남긴다. 지어내지 않는다.
      parking: '',
      menus: '',
    },
    memo: LASER_MEMO,
    ...patch,
  })

if (process.argv[1] && process.argv[1].endsWith('preview-draft.mjs')) {
  const q = buildQuickDraft(laserCampaign())
  console.log('제목:', q.title, `(${q.title.length}자)`)
  console.log('후보:', q.titleCandidates.join(' / '))
  console.log('본문 글자(공백 제외):', q.body.replace(/\s/g, '').length)
  console.log('소제목:', countHeadings(q.body), '문단:', JSON.stringify(paragraphStats(q.body)))
  q.body
    .split(/\n\s*\n/)
    .map((b) => b.split('\n').filter((l) => l.trim()))
    .forEach((b) => {
      const text = b.filter((l) => !/^\s*(#{2,3}\s|■\s|[-•*]\s|\[(사진|지도|동영상|배너))/.test(l) && !/(제공받|경제적\s*이해관계).{0,30}작성/.test(l))
      if (text.length > 0 && text.length < 3) console.log('⚠ 2줄 이하 문단:', JSON.stringify(text))
    })
  console.log('\n===== 본문 =====\n')
  console.log(q.body)
  console.log('\n===== 해시태그 =====\n', q.hashtags)
  console.log('\n===== 영수증 =====\n', q.receipt)
  console.log('\n===== 클립 =====\n', q.clip)
  console.log('\n===== 인스타 =====\n', q.caption)
  console.log('\n===== 스레드 =====\n', q.thread)
  console.log('\n===== 탐ips =====\n', q.tips)
  console.log('\n===== 게시 전 =====\n', q.postCheck)
  console.log('\n===== 확인 필요 =====\n', q.needs.join(' / '))
}
