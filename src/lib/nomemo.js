// 소감(메모)이 비어 있을 때 쓰는 '안내 블록' — 노마케터스 커스텀 GPTs가 소감 없이도
// 채워 주던 구성(위치·이용 안내·추천 대상·체크리스트·총평)을 코드로 옮긴 것이다.
//
// 원칙
// 1) 업체에 대한 사실은 확인된 값만 쓴다. 없는 가격·영업시간·맛은 만들지 않는다.
// 2) 채우는 문장은 '방문 방법 안내'다 — 맛·응대·만족도 같은 경험은 쓰지 않는다.
// 3) 같은 말을 반복하지 않는다. 이미 본문에 있는 문장은 4~5어절 겹침으로 걸러 낸다.
import { josa } from './text.js'

// 소감이 없을 때의 최소 분량 (공백 제외). '짧게(1000자)'를 고른 경우에는 쓰지 않는다.
export const NOMEMO_FLOOR = 1500

const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim()

const clip = (v, max = 34) => {
  const t = clean(v)
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const at = cut.lastIndexOf(' ')
  return (at > max * 0.55 ? cut.slice(0, at) : cut).trim()
}

/* ------------------------------------------------------------------ */
/* 문장 겹침 걸러 내기                                                  */
/* ------------------------------------------------------------------ */

const grams = (text, n = 3) => {
  const x = clean(text).replace(/[^\S]/g, '')
  const set = new Set()
  for (let i = 0; i + n <= x.length; i += 1) set.add(x.slice(i, i + n))
  return set
}

// 이미 쓴 문장·본문과 3어절 단위로 40% 넘게 겹치면 건너뛴다.
function overlaps(text, bodySet) {
  const g = grams(text)
  if (!g.size || !bodySet.size) return false
  let hit = 0
  g.forEach((k) => {
    if (bodySet.has(k)) hit += 1
  })
  return hit / g.size > 0.4
}

/* ------------------------------------------------------------------ */
/* 업종별 '이용 순서' — 절차만 쓴다 (맛·응대는 쓰지 않는다)               */
/* ------------------------------------------------------------------ */

const ORDER = {
  food: [
    '자리에 앉으시면 메뉴판과 기본 안내를 먼저 확인하시면 돼요.',
    '주문은 직원분께 말씀드리면 되고, 인원과 드시는 양을 함께 말씀하시면 고르기 쉬워요.',
    '음식이 나오면 사진을 먼저 한 장 남기고 드시면 따뜻할 때 드실 수 있어요.',
    '곁들임과 반찬은 필요할 때 더 달라고 하시면 돼요.',
    '다 드신 뒤에는 계산대에서 결제하고 나오시면 이용이 끝나요.',
    '같이 간 분과 메뉴를 나눠 시키면 여러 가지를 고루 먹어 볼 수 있어요.',
  ],
  cafe: [
    '자리를 먼저 잡고 카운터에서 주문하시면 순서가 편해요.',
    '음료를 받으면 컵과 함께 한 컷 남겨 두시면 사진이 잘 나와요.',
    '오래 머무르실 때는 콘센트와 와이파이 위치를 먼저 확인해 두세요.',
    '디저트는 음료와 같이 주문하시면 기다리는 시간이 줄어요.',
    '테이크아웃이 되는지는 주문할 때 함께 물어보세요.',
    '다 드신 컵은 반납대에 두고 나오시면 돼요.',
  ],
  beauty: [
    '예약 시간에 맞춰 도착하시면 접수부터 차분하게 진행돼요.',
    '상담에서 원하는 정도를 구체적으로 말씀하시면 범위를 정하기 쉬워요.',
    '진행 중 불편한 점이 있으면 그 자리에서 말씀하시는 편이 좋아요.',
    '끝난 뒤에는 안내받은 관리 방법을 그대로 지켜 주세요.',
    '다음 예약이 필요하면 나올 때 미리 잡아 두시면 편해요.',
    '원하는 스타일 사진을 준비해 가시면 상담이 빨라져요.',
  ],
  activity: [
    '접수하신 뒤 장비를 받고 안전 안내를 들으면 바로 시작해요.',
    '장비는 착용하고 나서 한 번 흔들어 보고 이상이 없는지 확인하시면 좋아요.',
    '첫 판은 규칙에 익숙해지는 데 쓰고, 두 번째부터 본격적으로 즐기시면 돼요.',
    '중간에 쉬는 시간이 있으면 물을 마시고 몸을 풀어 두세요.',
    '끝나면 장비를 반납하고 소지품을 한 번 더 확인하시면 돼요.',
    '경기 규칙을 모르셔도 시작 전에 안내를 받으니 괜찮아요.',
  ],
  party: [
    '입실하시면 공간을 한 바퀴 둘러보고 자리를 정하시면 돼요.',
    '음식과 데코는 미리 펼쳐 두면 준비하는 시간이 줄어요.',
    '조명과 음악은 이용 전에 한 번 조절해 보시면 좋아요.',
    '중간에 정리가 필요하면 쓰신 그릇을 한곳에 모아 두세요.',
    '퇴실 전에는 데코를 뜯고 쓰레기를 모아 두시면 정리가 빨라요.',
    '인원이 바뀌면 미리 말씀해 두시면 세팅을 맞춰 주실 수 있어요.',
  ],
  product: [
    '받으시면 구성품을 먼저 확인하시고 설명서를 한 번 읽어 보세요.',
    '처음에는 짧게 써 보시고 상태를 살피시면 돼요.',
    '사용 후에는 뚜껑을 닫아 서늘한 곳에 두시면 좋아요.',
    '보관할 때는 직사광선을 피해 주세요.',
    '구성이 빠졌거나 이상이 있으면 쓰기 전에 바로 문의하시는 편이 좋아요.',
  ],
  edu: [
    '상담을 먼저 잡으시면 수업 방향과 시간표를 함께 정할 수 있어요.',
    '수업 전에는 교재와 준비물을 한 번 확인해 주세요.',
    '진도와 숙제는 상담 때 정한 순서대로 따라가시면 돼요.',
    '궁금한 점은 수업이 끝난 뒤에 따로 물어보시면 편해요.',
    '결석이 생기면 미리 알려 주시면 보강 일정을 잡기 쉬워요.',
    '수업 방식은 상담 때 한 번 들어 보시면 판단하기 쉬워요.',
  ],
  shop: [
    '방문하시면 매장 안내와 가격표를 먼저 보고 고르시면 돼요.',
    '찾는 물건이 있으면 미리 문의해 두시면 따로 준비해 두실 수 있어요.',
    '인기 있는 물건은 일찍 나갈 수 있어 오전에 들르시면 여유로워요.',
    '포장이 되는지, 배송이 되는지는 계산 전에 함께 물어보시면 좋아요.',
    '교환이나 환불 기준도 계산할 때 한 번 확인해 두세요.',
    '가격표에 적힌 기준과 다른 할인이 있는지도 한 번 물어보세요.',
  ],
}

/* ------------------------------------------------------------------ */
/* 블록 만들기                                                          */
/* ------------------------------------------------------------------ */

/**
 * 소감이 없을 때 본문에 채울 안내 블록.
 * @returns {{sections: {slot: string, title: string, sentences: string[]}[], extra: string[]}}
 */
export function nomemoBlocks({
  industry = 'food',
  kind = {},
  name = '',
  nameShort = '',
  mainKeyword = '',
  region = '',
  biz = {},
  place = null,
  cond = {},
  companion = '',
  bodyText = '',
} = {}) {
  const bodySet = grams(bodyText)
  const seen = new Set()
  const keep = (sentence) => {
    const t = clean(sentence)
    if (!t || t.length < 8) return ''
    const key = t.replace(/[^\S]/g, '').slice(0, 14)
    if (seen.has(key) || overlaps(t, bodySet)) return ''
    seen.add(key)
    return t
  }
  const list = (arr) => arr.map(keep).filter(Boolean)

  const hours = clean(biz.hours || place?.hours || place?.hoursText)
  const holiday = clean(biz.holiday || place?.holiday)
  const parking = clean(biz.parking || place?.parking)
  const phone = clean(biz.phone || place?.phone)
  const reservation = clean(cond.reservation)
  const hasPlace = Boolean(clean(biz.address || cond.place || place?.address))
  const isProduct = industry === 'product'

  /* 1. 방문 전에 확인하면 좋은 점 */
  const confirm = []
  if (!isProduct) {
    confirm.push('방문하시기 전에 영업시간과 휴무를 한 번 더 확인하시면 헛걸음이 없어요.')
    if (holiday) {
      const day = clip(holiday, 28).replace(/\s*휴무$/, '')
      confirm.push(`정기휴무는 ${day}${josa(day, '이에요', '예요')}.`)
    }
    if (phone) confirm.push('그날 예약이 되는지, 주차가 되는지는 전화로 물어보시면 가장 정확해요.')
    if (reservation) confirm.push('예약 안내가 있어 원하는 시간대는 미리 잡아 두시는 편이 좋아요.')
    if (parking) confirm.push('주차 안내가 확인되어 있어 차로 오셔도 크게 걱정하지 않으셔도 돼요.')
    else confirm.push('차로 가실 계획이라면 주차가 되는지 먼저 확인해 두세요.')
    confirm.push('사람이 몰리는 시간대는 날마다 달라서, 방문 전에 한 번 물어보시면 편해요.')
    confirm.push('명절이나 연휴에는 시간이 달라질 수 있어 방문 전에 확인하시면 좋아요.')
    if (cond.visitDays || cond.visitTime) confirm.push('안내받은 방문 시간은 그대로 지켜 주세요. 고객용 영업시간과는 다를 수 있어요.')
  } else {
    confirm.push('쓰기 전에 설명서의 사용 방법과 보관 방법을 한 번 확인해 주세요.')
    confirm.push('구성품과 수량이 안내와 같은지 받으신 날 바로 확인하시면 좋아요.')
    confirm.push('제품에 적힌 사용 기간과 보관 방법을 함께 확인해 두세요.')
    confirm.push('문의처가 포장에 적혀 있는지도 한 번 보세요.')
    confirm.push('문의가 필요할 때를 대비해 구매 내역을 캡처해 두세요.')
  }

  /* 2. 이용 순서 */
  const order = ORDER[industry] || ORDER.shop

  /* 3. 사진은 이렇게 남겨 보세요 */
  const photo = []
  // 업종마다 '가격이 적힌 것'의 이름이 다르다.
  const priceSheet =
    industry === 'beauty'
      ? '시술 안내문과 가격표'
      : industry === 'edu'
      ? '시간표와 교재'
      : industry === 'activity' || industry === 'party'
      ? '이용 안내문과 요금표'
      : '메뉴판과 가격표'
  if (!isProduct) {
    photo.push('도착하시면 외관과 간판부터 한 장 남겨 두세요. 썸네일로 쓰기 좋아요.')
    photo.push('안으로 들어가 전체가 보이는 자리에서 한 컷 찍어 두시면 글이 풍성해져요.')
    photo.push(`${priceSheet}는 글자가 잘 보이게 정면에서 찍어 주세요.`)
    photo.push('사진은 시간대에 따라 빛이 달라서 두 번 찍어 두면 고르기 좋아요.')
    photo.push('사람 얼굴이 나오는 사진은 모자이크해 주세요.')
    if (cond.needVideo) photo.push('동영상 조건이 있으면 시작 장면을 먼저 찍어 두세요.')
    if (cond.needReceipt) photo.push('영수증이 필요한 캠페인이라면 계산 후 바로 챙겨 주세요.')
  } else {
    photo.push('제품은 전체 컷과 구성품 컷을 따로 남겨 두면 비교하기 쉬워요.')
    photo.push('사용 전 모습을 찍어 두면 나중에 후기를 쓸 때 도움이 돼요.')
    photo.push('크기를 가늠할 수 있게 손이나 다른 물건과 함께 찍어 주세요.')
    photo.push('사용 전후 사진을 같은 자리에서 찍으면 차이를 보기 좋아요.')
    photo.push('포장과 설명서도 한 장씩 남겨 두세요.')
  }

  /* 4. 가기 전에 챙기면 좋은 것 */
  const prepare = []
  if (!isProduct) {
    prepare.push('예약 확인 문자와 방문 시간을 휴대폰에 저장해 두시면 편해요.')
    prepare.push('결제 수단을 미리 준비하시고, 현장 결제가 되는지도 한 번 확인해 주세요.')
    if (industry === 'activity') prepare.push('편한 신발과 여분 양말을 챙기시면 좋아요.')
    if (industry === 'party') prepare.push('음식과 음료를 미리 정해 가면 준비 시간이 짧아져요.')
    if (industry === 'beauty') prepare.push('시술 전에는 화장을 가볍게 하시면 편해요.')
    if (industry === 'edu') prepare.push('상담 때 물어볼 것을 메모해 가시면 놓치지 않아요.')
    prepare.push('주말이나 공휴일에는 주변이 붐빌 수 있어 조금 여유 있게 출발하시면 좋아요.')
    prepare.push('돌아오는 길까지 생각해 두시면 하루 동선이 짧아져요.')
  } else {
    prepare.push('처음 쓸 때를 위해 보관할 자리를 미리 정해 두세요.')
    prepare.push('설명서와 보증서는 버리지 말고 한곳에 모아 두시면 좋아요.')
    prepare.push('사용 기간을 적어 두면 나중에 후기를 정리하기 쉬워요.')
    prepare.push('사용할 시간을 정해 두고 그때마다 기록해 두시면 좋아요.')
    prepare.push('피부에 쓰는 제품이라면 처음에는 작은 부위에 먼저 시험해 보세요.')
  }

  /* 5. 이용할 때 자주 묻는 것 */
  const ask = []
  if (!isProduct) {
    ask.push('예약 없이 방문해도 되는지, 단체 자리가 있는지는 매장에 물어보시면 바로 알 수 있어요.')
    ask.push('촬영이 되는지, 자리를 미리 잡아 둘 수 있는지도 함께 확인해 두시면 좋아요.')
    if (industry === 'beauty') ask.push('관리 후 주의 사항과 다음 방문 주기는 끝날 때 한 번 더 물어보세요.')
    else if (industry === 'edu') ask.push('보강과 환불 규정은 상담할 때 확인해 두시면 나중에 편해요.')
    else if (industry === 'activity' || industry === 'party') ask.push('단체 할인이나 대관 안내가 있는지도 함께 물어보시면 좋아요.')
    else ask.push('포장이나 배송이 되는지는 방문 전에 한 번 물어보시면 헷갈리지 않아요.')
    if (hasPlace) ask.push(`처음 가는 곳이라면 ${nameShort || name} 건물 이름과 층수를 함께 확인해 두세요.`)
    ask.push('결제 수단과 영수증 발급 여부도 계산 전에 확인해 두시면 편해요.')
    ask.push('받은 영수증은 버리지 말고 사진으로 남겨 두면 영수증 리뷰에 바로 쓸 수 있어요.')
  } else {
    ask.push('교환이나 반품 기준은 받으실 때 함께 확인해 두세요.')
    ask.push('사용 중 궁금한 점은 문의처를 메모해 두시면 바로 물어볼 수 있어요.')
    ask.push('받으신 날짜와 주문 번호를 적어 두시면 문의할 때 편해요.')
    ask.push('사용 기간이 정해진 제품이라면 시작한 날을 달력에 적어 두세요.')
    ask.push('같은 제품을 다시 살 때는 구성과 수량이 달라지지 않았는지 확인해 보세요.')
  }

  const sections = [
    { slot: 'check', title: '방문 전에 확인하면 좋은 점', sentences: list(confirm) },
    { slot: 'howto', title: isProduct ? '이렇게 써 보시면 됩니다' : '이용 순서는 이렇게', sentences: list(order) },
    { slot: 'photo', title: '사진은 이렇게 남겨 보세요', sentences: list(photo) },
    { slot: 'prepare', title: isProduct ? '사용하실 때 챙길 점' : '가기 전에 챙기면 좋은 것', sentences: list(prepare) },
    { slot: 'check', title: '이용할 때 자주 묻는 것', sentences: list(ask) },
  ].filter((s) => s.sentences.length)

  /* 6. 분량이 아직 모자랄 때 한 문단씩 더 붙이는 문장 */
  const extraSource = isProduct
    ? [
        '구성품은 설명서에 적힌 순서대로 하나씩 확인해 보시면 빠뜨리지 않아요.',
        '사용은 처음에 짧게 시작해 보시고 상태를 살피면서 늘려 가시면 돼요.',
        '보관 장소는 습기와 직사광선을 피해 두시면 좋아요.',
        '사용 후 달라진 점이 있으면 날짜와 함께 적어 두시면 후기가 구체적으로 남아요.',
        '문의할 일이 생기면 구매 날짜와 구성품 사진을 함께 보내면 상담이 빨라요.',
        '받으신 뒤 포장 상태와 구성품 수량을 사진으로 남겨 두시면 나중에 확인하기 쉬워요.',
        '처음 쓰는 날과 사용한 양을 적어 두시면 얼마나 썼는지 가늠하기 좋아요.',
        '사용 설명서에 적힌 주의 사항은 한 번 더 읽어 두시면 좋아요.',
        '사용 전 구성품 사진을 찍어 두면 나중에 비교하기 좋아요.',
        '보관 방법은 설명서에 적힌 대로 지켜 주세요.',
        '사용을 마친 뒤에는 뚜껑을 잘 닫아 두세요.',
        '문의할 때는 제품 이름과 함께 구매 날짜를 알려 주시면 빠르게 확인됩니다.',
        '사용하면서 눈에 띄는 점이 있으면 사진으로 한 장 남겨 두세요.',
        '다 쓰고 나면 빈 통이나 포장을 버리기 전에 사진을 한 장 남겨 두세요.',
        '처음 쓰는 날부터 매일 같은 시간에 쓰시면 습관이 잡히기 쉬워요.',
        '제품에 문제가 보이면 쓰기 전에 바로 알려 주세요.',
        '보관할 때는 어린아이 손이 닿지 않는 곳에 두세요.',
        '설명서에 적힌 사용량은 넘기지 않도록 해주세요.',
        '사용하다가 불편한 점이 있으면 바로 메모해 두세요.',
      ]
    : [
        '예약이 되는 곳이라면 원하는 시간대를 미리 말씀해 두시는 편이 좋아요.',
        '방문 시간이 늦어질 것 같으면 미리 연락해 두시면 자리를 비워 두실 수 있어요.',
        '처음 가는 곳은 도착하기 전에 지도에서 입구 위치를 한 번 확인해 두세요.',
        '사진은 밝은 낮 시간대에 찍으면 색이 자연스럽게 나와요.',
        '글에 남길 내용을 생각해 두고 가시면 현장에서 덜 헤매요.',
        '다녀온 날 바로 사진과 메모를 정리해 두시면 글이 빨리 끝나요.',
        '방문하기 전에 함께 가는 사람과 시간을 한 번 맞춰 두시면 동선이 짧아져요.',
        '주차를 하실 때는 입구 방향을 먼저 확인하고 자리를 잡으시면 나올 때 편해요.',
        '매장에 도착하면 입구 쪽 안내문을 한 번 읽어 두시면 도움이 돼요.',
        '사진을 찍을 때는 다른 손님 얼굴이 나오지 않게 각도를 한 번 조절해 주세요.',
        '나온 시간을 적어 두시면 영수증 리뷰를 쓸 때 시간을 헷갈리지 않아요.',
        '방문 전에 지도에서 주변 주차장을 함께 보면 동선을 잡기 쉬워요.',
        '문의할 일이 있으면 매장 전화로 물어보시면 가장 빠릅니다.',
        '방문 전에 인원과 시간을 정해 두시면 자리를 잡기 쉬워요.',
        '사진은 밝은 곳에서 찍어야 색이 자연스럽게 나옵니다.',
        '주차장이 붐비는 시간대는 피해서 도착하시면 여유로워요.',
        '지도 앱에 목적지를 미리 저장해 두면 이동할 때 편해요.',
        '방문 전에 가게 이름을 지도에 검색해 두면 길을 잃지 않아요.',
        '매장 입구가 여러 곳이면 지도에서 가까운 쪽을 확인해 두세요.',
      ]
  const extra = []
  extraSource.forEach((s) => {
    const kept = keep(s)
    if (kept) extra.push(kept)
  })

  return { sections, extra }
}

/** 3줄 요약 — 소감이 없을 때는 확인된 사실로 채운다. (문구를 비워 두지 않는다) */
export function nomemoSummaryLine({ biz = {}, place = null, kind = {}, menuNames = [], industry = '' } = {}) {
  const hours = clean(biz.hours || place?.hours || place?.hoursText)
  const parking = clean(biz.parking || place?.parking)
  const holiday = clean(biz.holiday || place?.holiday)
  const out = []
  if (parking) {
    out.push(
      /이용|가능|무료|주차/.test(parking)
        ? '차로 오시면 주차도 편하게 하실 수 있어요'
        : `주차는 ${clip(parking, 22)} 안내가 있어요`
    )
  }
  if (menuNames[1]) out.push(`${clip(menuNames[0], 18)}, ${clip(menuNames[1], 18)} 같은 메뉴가 준비되어 있어요`)
  if (holiday) out.push(`휴무는 ${clip(holiday, 22)}${josa(clip(holiday, 22), '으로', '로')} 안내되어 있어요`)
  if (hours && out.length < 2) out.push('방문 전에 영업시간을 한 번 확인하시면 좋아요')
  if (out.length < 2) out.push(`${kind.label || '이곳'} 처음 방문이라면 이용 순서를 참고해 보세요`)
  if (out.length < 2) out.push('방문 전에 예약과 주차를 한 번 확인해 두시면 좋아요')
  return out.slice(0, 2)
}

/** 총평 뒤에 한두 문장 — 같은 말을 반복하지 않는 마무리 안내. */
export function nomemoClosing({ nameShort = '', mainKeyword = '', kind = {} } = {}) {
  const name = nameShort || '이곳'
  const kw = mainKeyword || kind.label || '이곳'
  return [
    `처음 방문을 준비하시는 분께 이 정리가 도움이 되면 좋겠어요.`,
    `${kw}${josa(kw, '을', '를')} 찾으실 때 ${name}${josa(name, '도', '도')} 후보로 놓고 비교해 보시면 좋을 것 같아요.`,
    '직접 다녀온 뒤에는 사진과 함께 느낀 점을 다시 정리해 볼게요.',
  ]
}
