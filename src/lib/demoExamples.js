// '예시로 바로 채우기' — 사장님께 시연하거나 기능을 시험할 때 한 번에 채우는 업종별 예시 3종.
// 누를 때마다 맛집 → 카페 → 체험 순서로 돌아가며, 입력칸을 채우고 빠른 초안까지 바로 만든다.
// (실제 업체가 아니라 기능 시연용으로 만든 가상의 업체다)
import { emptyBusiness, emptyConditions } from './store.js'
import { buildQuickDraft, quickExtras } from './quickdraft.js'

export const DEMO_EXAMPLES = [
  {
    id: 'food',
    label: '맛집 · 영일대 물회',
    name: '예시 · 포항 영일대 물회',
    industry: 'food',
    length: 'normal',
    business: {
      name: '영일대 바다물회',
      address: '경북 포항시 북구 해안로 21',
      phone: '054-251-0000',
      hours: '매일 11:00~21:00 (브레이크타임 15:00~17:00)',
      holiday: '매주 화요일',
      parking: '건물 뒤 2시간 무료',
      menus: '물회 15,000원 · 오징어통숙회 22,000원 · 해물라면 9,000원',
    },
    conditions: {
      keywords: ['포항 물회', '영일대 맛집', '영일대 물회'],
      hashtags: ['#포항물회', '#영일대맛집', '#영일대물회', '#포항여행', '#포항먹거리'],
      minChars: 1000,
      photoMin: 15,
      needVideo: true,
      needMap: true,
      needFairTrade: true,
      needReceipt: true,
      aiBanned: true,
      deadline: '2026-12-31',
      provide: '물회 2인 세트',
      place: '경북 포항시 북구 해안로 21',
      visitWindow: '2026-12-01 ~ 2026-12-31',
      visitTime: '매일 17:00~20:00 (주말 제외)',
      cautions: 'AI 리뷰 금지 · 직접 찍은 사진만 · 전체 공개 6개월 유지',
    },
    memo: [
      '- 오빠랑 주말 점심에 방문, 2인 세트 주문',
      '- 물회 국물이 시원하고 새콤했음, 면은 쫄깃함',
      '- 오징어통숙회는 쫄깃하고 부드러웠음',
      '- 창가 자리에서 바다가 보여서 좋았음',
      '- 주차는 건물 뒤 2시간 무료',
      '- 주말 12시 넘으니 대기하는 손님이 있었음',
    ].join('\n'),
  },
  {
    id: 'cafe',
    label: '카페 · 영일대 오션커피',
    name: '예시 · 포항 영일대 카페',
    industry: 'food',
    length: 'normal',
    business: {
      name: '영일대 오션커피',
      address: '경북 포항시 북구 두호동 101 3층',
      phone: '054-252-0000',
      hours: '매일 09:00~22:00',
      holiday: '없음',
      parking: '건물 주차장 10대 무료',
      menus: '바다라떼 6,500원 · 수제 티라미수 7,000원 · 크루아상 4,500원',
    },
    conditions: {
      keywords: ['포항 카페', '영일대 카페', '포항 오션뷰 카페'],
      hashtags: ['#포항카페', '#영일대카페', '#포항오션뷰카페', '#포항데이트', '#카페투어'],
      minChars: 1000,
      photoMin: 12,
      needVideo: false,
      needMap: true,
      needFairTrade: true,
      needReceipt: true,
      aiBanned: true,
      deadline: '2026-12-31',
      provide: '음료 2잔과 디저트 1개',
      place: '경북 포항시 북구 두호동 101 3층',
      visitWindow: '2026-12-01 ~ 2026-12-31',
      visitTime: '평일 13:00~17:00',
      cautions: 'AI 리뷰 금지 · 직접 찍은 사진만 · 전체 공개 6개월 유지',
    },
    memo: [
      '- 친구랑 오후에 방문, 창가 자리',
      '- 3층 통창으로 바다가 훤히 보임',
      '- 바다라떼는 달지 않고 고소했음',
      '- 수제 티라미수는 부드럽고 진한 맛',
      '- 사진 찍기 좋은 포토존이 있음',
      '- 주차장이 넓어서 편했음',
    ].join('\n'),
  },
  {
    id: 'activity',
    label: '체험 · 실내 레이저게임',
    name: '예시 · 포항 실내 레이저게임',
    industry: 'activity',
    length: 'normal',
    business: {
      name: '영일대 레이저아레나',
      address: '경북 포항시 북구 양덕동 55 5층',
      phone: '054-253-0000',
      hours: '매일 11:00~23:00',
      holiday: '매주 월요일',
      parking: '건물 지하 2시간 무료',
      menus: '1게임 15,000원 · 3게임 35,000원',
    },
    conditions: {
      keywords: ['포항 놀거리', '포항 레이저게임', '포항 실내 놀거리'],
      hashtags: ['#포항놀거리', '#포항레이저게임', '#포항실내놀거리', '#포항데이트', '#포항모임장소'],
      minChars: 1000,
      photoMin: 15,
      needVideo: true,
      needMap: true,
      needFairTrade: true,
      needReceipt: true,
      aiBanned: true,
      deadline: '2026-12-31',
      provide: '3게임 이용권 2인',
      place: '경북 포항시 북구 양덕동 55 5층',
      visitWindow: '2026-12-01 ~ 2026-12-31',
      visitTime: '평일 18:00~21:00',
      cautions: 'AI 리뷰 금지 · 직접 찍은 사진만 · 전체 공개 6개월 유지',
    },
    memo: [
      '- 친구 셋이서 주말에 방문',
      '- 1대1 대결 먼저 하고 팀전으로 이어짐',
      '- 장비 착용하고 나서 설명을 자세히 해 주심',
      '- 땀을 좀 흘렸는데 바람이 잘 나와서 괜찮았음',
      '- 대기실에 음료 자판기가 있음',
      '- 주차는 지하 2시간 무료',
    ].join('\n'),
  },
]

/** 0 → 1 → 2 → 0 순환 */
export const nextDemoIndex = (prev) => {
  const n = Number.isInteger(prev) ? prev : -1
  return (n + 1) % DEMO_EXAMPLES.length
}

export const demoExampleAt = (index) => {
  const n = Number(index) || 0
  return DEMO_EXAMPLES[((n % DEMO_EXAMPLES.length) + DEMO_EXAMPLES.length) % DEMO_EXAMPLES.length]
}

/**
 * 예시 하나를 캠페인에 채운 값. 빠른 틀 초안(내장 생성기)까지 바로 만들어
 * 한 번 누르면 결과 화면까지 볼 수 있다. (AI 다듬기는 사용자가 ⚡ 버튼으로)
 */
export function demoFillPatch(campaign, index) {
  const ex = demoExampleAt(index)
  const base = {
    ...(campaign || {}),
    mode: 'review',
    name: ex.name,
    industry: ex.industry,
    length: ex.length || 'normal',
    conditions: { ...emptyConditions(), ...ex.conditions },
    business: { ...emptyBusiness(), ...ex.business },
    memo: ex.memo,
    placeLink: '',
    placeInfo: null,
    campaignLink: '',
    campaignInfo: null,
    noticeText: '',
    parsed: null,
    tone: { voice: 'friendly', ...(campaign?.tone || {}), referenceStyle: campaign?.tone?.referenceStyle || 'custom-gpt' },
  }
  const q = buildQuickDraft(base)
  return {
    index: DEMO_EXAMPLES.indexOf(ex),
    total: DEMO_EXAMPLES.length,
    label: ex.label,
    name: ex.name,
    patch: {
      mode: 'review',
      name: ex.name,
      industry: ex.industry,
      length: base.length,
      conditions: base.conditions,
      business: base.business,
      memo: ex.memo,
      placeLink: '',
      placeInfo: null,
      campaignLink: '',
      campaignInfo: null,
      noticeText: '',
      parsed: null,
      tone: base.tone,
      step: 0,
      draft: {
        title: q.title,
        body: q.body,
        hashtags: q.hashtags,
        titleCandidates: q.titleCandidates || [],
      },
      extras: quickExtras(q),
    },
  }
}
