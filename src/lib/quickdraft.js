// 내장 '바로 글 뽑기' 생성기 — API 키가 없어도 말한 메모를 커스텀 GPTs와 같은 구조로 바로 펼친다.
// (2026-12-10 개편: 번호 없는 '■ 📍 위치' 소제목 · 모바일 짧은 줄 · 음성 소감을 장면별 에피소드로 분해 ·
//  영수증 리뷰/클립 자막/인스타·스레드 캡션까지 한 번에)
//
// 원칙
// 1) 메모에 있는 말만 사실로 쓴다. 확인되지 않은 값은 [확인 필요]로 남긴다.
// 2) 소감은 '장면(언제·누구와·무엇을)' 단위로 끊어 1인칭 구어체로 풀어 쓴다.
// 3) 한 줄은 11~16자, 한 문단은 3~5줄 — 폰에서 읽기 좋은 리듬을 지킨다.
// 가게·학원 홍보 모드(campaign.mode === 'promo')는 lib/promo.js 가 맡는다.
import { industryLabel } from './templates.js'
import { josa, pick, polite, splitClauses, shortName } from './text.js'
import { mergeTitleCandidates } from './titleGen.js'
import { buildPromoDraft } from './promo.js'
import { lengthChars } from './length.js'
import { toneStyle } from './blogTone.js'
import { suggestKeywords } from './placeInfo.js'
import { sectionHeading, applyHeadingCount, headingCountValue } from './headings.js'
import { applyVoiceStyle } from './voiceStyle.js'
import { nomemoBlocks, nomemoClosing, nomemoSummaryLine, NOMEMO_FLOOR } from './nomemo.js'
import {
  spotPhrase,
  situationOf,
  dongOf,
  longTailLine,
  summaryBlock,
  checkInfoLines,
  normalizeProvide,
  prosConsBlock,
  clipSentence,
  orderNarration,
  menuItems,
  menuLines,
  hashtagLayers,
  hashtagText,
  lastOrderOf,
} from './postBlocks.js'

export { polite, splitClauses }

/* ------------------------------------------------------------------ */
/* 1. 제목 — 검색형 25자, 장식용 특수문자 없이                            */
/* ------------------------------------------------------------------ */

const TITLE_MAX = 25
const TITLE_NOISE = /[“”"'‘’!?~^*_=+|/\\<>[\]{}:;,.·…]/g

export const tidyTitle = (text) =>
  String(text || '')
    .replace(TITLE_NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// 앞에서부터 남기고 뒤의 꼬리를 덜어 25자에 맞춘다. 키워드·상호는 최대한 살린다.
export const fitTitle = (...parts) => {
  const words = parts.filter(Boolean).map((p) => String(p).trim()).filter(Boolean)
  let title = tidyTitle(words.join(' '))
  while (title.length > TITLE_MAX && words.length > 2) {
    words.pop()
    title = tidyTitle(words.join(' '))
  }
  if (title.length > TITLE_MAX) title = title.slice(0, TITLE_MAX).trim()
  return title
}

/* ------------------------------------------------------------------ */
/* 2. 업종별 말감                                                       */
/* ------------------------------------------------------------------ */

const KIND = {
  food: {
    label: '맛집',
    second: '메뉴와 가격',
    opening: '먹어 본 메뉴',
    guide:
      '대표 메뉴부터 주문해 보시면 실패가 적어요. 음식이 나오기 전에 사진을 먼저 찍어 두세요. 메뉴판과 가격도 한 장 남겨 두면 좋아요.',
    epOpen: { first: '이제 메뉴 이야기부터 해 볼게요.', next: '먹어 본 메뉴 다음으로는 가게 분위기예요.' },
    closingDay: '맛있게 먹고 온 날이었어요.',
    video: '먹는 장면',
    unit: '메뉴',
    act: '먹어 보고',
    place: '가게',
    indoor: false,
    space: '가게 분위기와 응대',
    photos: ['대표 메뉴 클로즈업', '가게 외관과 간판', '매장 안내와 입구', '내부 전경', '테이블', '메뉴판', '대표 메뉴 전체컷', '한 상 차림', '먹는 장면', '반찬·곁들임', '사이드 메뉴', '음료', '셀프바', '주차 동선', '영수증', '마무리 한 컷'],
  },
  cafe: {
    label: '카페',
    second: '음료와 디저트',
    opening: '마셔 본 음료',
    guide:
      '대표 음료부터 주문해 보세요. 자리가 붐비는 시간대는 피하는 편이 좋아요. 콘센트와 와이파이는 방문 전에 확인하세요.',
    epOpen: { first: '이제 마셔 본 음료 이야기부터 해 볼게요.', next: '음료 다음으로는 카페 분위기예요.' },
    closingDay: '달콤하게 쉬다 온 날이었어요.',
    video: '음료 마시는 장면',
    unit: '음료',
    act: '마셔 보고',
    place: '카페',
    indoor: true,
    space: '카페 분위기',
    photos: ['대표 음료 클로즈업', '카페 외관과 간판', '입구', '내부 전경', '좌석', '메뉴판', '디저트', '창가 자리', '바 테이블', '컵과 소품', '주차 동선', '마무리 한 컷'],
  },
  activity: {
    label: '놀거리',
    second: '규모와 시설',
    opening: '직접 즐겨 본 게임',
    guide:
      '사람이 많을 때 가면 팀전이 더 재미있어요. 장비는 시작 전에 한 번 확인해 보세요. 예약 시간에 맞춰 도착하면 좋아요.',
    epOpen: { first: '이제 본격적으로 게임을 시작해 볼까요?', next: '첫 게임을 마치고 두 번째 게임도 이어서 진행했어요.' },
    closingDay: '색다른 시간을 보내고 온 날이었어요.',
    video: '게임하는 장면',
    unit: '게임',
    act: '즐기고',
    place: '게임장',
    indoor: true,
    space: '경기장과 시설',
    photos: ['건물 외관과 간판', '매장 안내와 입구', '7층 매장 위치', '경기장 전체 모습', '경기장 내부 전경', '게임 장비', '장비 착용 모습', '게임 시작 전 모습', '게임 중인 모습', '상대를 조준하는 모습', '대기실 전경', '팀전 경기장 모습', '경기 후 모습', '매장 안내문', '주차 동선', '마무리 사진'],
  },
  beauty: {
    label: '뷰티',
    second: '시술 메뉴와 가격',
    opening: '시술 받은 후기',
    guide:
      '예약 시간보다 조금 일찍 도착하면 편해요. 시술 전 상담에서 원하는 정도를 말해 두세요. 시술 후 관리는 안내받은 대로 해 주세요.',
    epOpen: { first: '이제 시술 이야기부터 해 볼게요.', next: '시술 다음으로는 매장 분위기예요.' },
    closingDay: '기분 좋게 다녀온 날이었어요.',
    video: '시술 받는 장면',
    unit: '시술',
    act: '받아 보고',
    place: '매장',
    indoor: true,
    space: '매장 분위기와 응대',
    photos: ['매장 외관', '상담 데스크', '시술실 전경', '사용 제품', '시술 전', '시술 중', '시술 후', '디테일 근접', '대기 공간', '주차 안내', '마무리 한 컷'],
  },
  party: {
    label: '파티룸',
    second: '공간과 시설',
    opening: '공간과 시설',
    guide:
      '주말 저녁은 예약이 빨리 차요. 데코 종류는 예약할 때 미리 말해 두세요. 음식은 미리 준비해 가면 시간이 절약돼요.',
    epOpen: { first: '이제 공간 이야기부터 해 볼게요.', next: '룸 이야기 다음으로는 이용 팁이에요.' },
    closingDay: '편하게 놀다 온 날이었어요.',
    video: '공간을 둘러보는 장면',
    unit: '공간',
    act: '이용하고',
    place: '공간',
    indoor: true,
    space: '분위기와 이용 팁',
    photos: ['건물 외관과 간판', '입구와 복도', '룸 전체', '테이블 세팅', '창가·뷰', '데코 세팅', '데코 근접', '음식 세팅', '음식 근접', '주차장', '마무리 한 컷'],
  },
  product: {
    label: '제품',
    second: '제품 구성',
    opening: '써 본 후기',
    guide:
      '사용 전 설명서를 한 번 읽어 보세요. 첫 사용은 짧게 해 보는 편이 좋아요. 보관은 직사광선을 피해 주세요.',
    epOpen: { first: '이제 써 본 이야기부터 해 볼게요.', next: '사용감 다음으로는 이런 점이에요.' },
    closingDay: '직접 써 보고 온 날이었어요.',
    video: '제품을 쓰는 장면',
    unit: '제품',
    act: '써 보고',
    place: '제품',
    indoor: true,
    space: '이런 점이 좋았어요',
    photos: ['제품 전체컷', '패키지', '구성품', '사용 중', '사용 후', '크기 비교', '디테일', '보관 모습', '마무리 한 컷'],
  },
  edu: {
    label: '학원',
    second: '수업과 교재',
    opening: '수업·교재 이야기',
    guide:
      '상담은 수업 시간이 아닌 때가 좋아요. 시간표는 학기마다 달라질 수 있어요. 교재는 상담 때 한 번 보여 달라고 하세요.',
    epOpen: { first: '이제 수업 이야기부터 해 볼게요.', next: '수업 다음으로는 교실 분위기예요.' },
    closingDay: '다녀온 날이었어요.',
    video: '수업 듣는 장면',
    unit: '수업',
    act: '다녀오고',
    place: '학원',
    indoor: true,
    space: '교실 분위기와 상담',
    photos: ['학원 외관과 간판', '출입구', '교실 전경', '수업 장면', '교재·학습지', '시간표', '상담 데스크', '주차 안내', '마무리 한 컷'],
  },
  shop: {
    label: '가게',
    second: '매장 안내',
    opening: '매장 이야기',
    guide:
      '방문 전에 영업시간을 확인하세요. 인기 상품은 일찍 나갈 수 있어요. 주차는 가게 앞 상황을 먼저 보세요.',
    epOpen: { first: '이제 매장 이야기부터 해 볼게요.', next: '매장 다음으로는 이런 점이에요.' },
    closingDay: '다녀온 날이었어요.',
    video: '매장을 둘러보는 장면',
    unit: '방문',
    act: '다녀오고',
    place: '가게',
    indoor: true,
    space: '매장 분위기',
    photos: ['가게 외관과 간판', '입구', '매장 내부', '대표 상품', '작업 장면', '가격 안내', '주변 풍경', '주차 안내', '마무리 한 컷'],
  },
}

export const kindOf = (industry) => KIND[industry] || KIND.shop

// 분량이 모자랄 때 쓰는 '안내 문장' — 업체에 대한 사실은 말하지 않고, 방문 방법만 안내한다.
// 업종과 상관없이 쓸 수 있는 안내 문장
export const GUIDE_COMMON = [
  '주차는 도착하기 전에 지도로 한 번 확인하시면 좋아요.',
  '예약이 되는 곳이면 시간을 미리 잡아 두시면 편해요.',
  '영업시간과 휴무는 방문 전에 한 번 더 확인하시면 좋아요.',
  '붐비는 시간대는 피해서 가면 여유롭게 이용할 수 있어요.',
  '예약 시간에 늦을 것 같으면 미리 연락해 두세요.',
]

/* ------------------------------------------------------------------ */
/* 3. 메모 다듬기 — 말한 그대로, 존댓말로                                 */
/* ------------------------------------------------------------------ */

// 말로 한 소감에서 자주 나오는 군더더기·말버릇만 정리한다. (뜻은 바꾸지 않는다)
const PHRASE_FIX = [
  [/이기면\s*뭐\s*해[.!?]?$/g, '이기고 나니 조금 미안한 마음도 들었어요.'],
  [/이기면\s*뭐야[.!?]?$/g, '이기고 나니 조금 미안한 마음도 들었어요.'],
  [/하는\s*그거는\s*여전히\s*재밌긴\s*하더라고요?/g, '하는 재미는 여전히 좋더라고요'],
  // '초등학생, 남학생, 초등학생들'처럼 같은 말을 다시 세는 습관
  [/([가-힣]{2,5})들?,\s*([가-힣]{2,5})들?,\s*\1들?(이|가|은|는|을|를|과|랑|이랑|도|만)?/g, '$1 $2$3'],
  // '여학생, 조용한 여학생' → '조용한 여학생'
  [/([가-힣]{2,5}),\s*(조용한|어린|작은|귀여운|예쁜|웃긴)\s+\1/g, '$2 $1'],
]

const VOICE_SWAP = [
  [/(^|\s)나는(\s|$)/g, '$1저는$2'],
  [/(^|\s)내가(\s|$)/g, '$1제가$2'],
  [/(^|\s)내(\s|$)/g, '$1제$2'],
  [/(^|\s)나\s+(?=(쏘|맞|하|가|보|싶|좋|웃|먹|앉|서|걷|있|없|하러|처럼))/g, '$1저 '],
  [/(^|\s)걔네들(이|은|는|을|를|과|랑|이랑)?/g, '$1아이들$2'],
  [/(^|\s)얘네들(이|은|는|을|를|과|랑|이랑)?/g, '$1아이들$2'],
  [/애들이랑/g, '아이들이랑'],
  [/애들(은|는|이|가|을|를|과|랑|에게|한테|도|만)/g, '아이들$1'],
  [/애들(?=\s|[,.]|$)/g, '아이들'],
  [/^자\s*[~,]+\s*/g, ''],
  [/(^|\s)이제\s+/g, '$1'],
  [/(^|\s)막\s+/g, '$1'],
  [/이거\s*(맨\s*처음|처음|는|가|를|에)/g, '이곳 $1'],
  [/좀\s+그\s+(?=[가-힣]+을)/g, '한 번 '],
  [/을\s+좀\s+해야/g, '을 해야'],
]

const VOICE_END = [
  // '재밌어야 돼' 같은 반말 명령·구어체를 존댓말로
  [/([가-힣]+어야)\s*돼$/g, '$1 돼요'],
  [/되어야\s*돼$/g, '되어야 돼요'],
  [/[가-힣]돼$/g, (m) => `${m}요`],
  [/둘이가(?=\s|[,.]|$)/g, '둘이'],
  [/([았었였했겠])음$/, '$1어요'],
  [/줌$/, '줬어요'],
  [/봄$/, '봤어요'],
  [/함$/, '했어요'],
  [/됨$/, '됐어요'],
  [/씀$/, '썼어요'],
  [/더라고(?=[,.])/g, '더라고요'],
  [/거든(?=[,.])/g, '거든요'],
  [/더라$/g, '더라고요'],
  [/(?<!요)더라고$/g, '더라고요'],
  [/([가-힣])거든$/g, '$1거든요'],
  [/잖아$/g, '잖아요'],
  [/었단\s*말이야$/g, '었단 말이에요'],
  [/[었았]단\s*말이야$/g, '었단 말이에요'],
  [/몰라$/g, '몰라요'],
  [/아니야$/g, '아니에요'],
]

// 말한 문장을 블로그 구어체로. 끝맺음만 다듬고 말은 그대로 살린다.
export function toVoice(text) {
  let t = String(text || '').replace(/\s+/g, ' ').trim()
  if (!t) return ''
  VOICE_SWAP.forEach(([re, rep]) => {
    t = t.replace(re, rep)
  })
  t = t.replace(/[.!?]+$/, '')
  t = t.replace(/같음$/, '같아요').replace(/좋음$/, '좋아요').replace(/있음$/, '있어요').replace(/없음$/, '없어요')
  t = t.replace(/([가-힣])음$/, (m, p) => ((p.charCodeAt(0) - 0xac00) % 28 === 20 ? p + '어요' : m))
  PHRASE_FIX.forEach(([re, rep]) => {
    t = t.replace(re, rep)
  })
  // '그거는'은 아쉬운 이야기에서는 군더더기라 빼고, 아니면 '그 부분은'으로
  const hasSorry = /아쉬|불편|고장/.test(t)
  t = t.replace(/하는\s*그거는/g, '하는 재미는')
  t = t.replace(/(^|\s)그 둘이서/g, '$1둘이서')
  // 문장 첫머리의 '그거는'은 군더더기라 빼고, 중간의 '그거는'은 '그 부분은'으로
  if (hasSorry) t = t.replace(/^그거는\s+/, '')
  t = t.replace(/(^|\s)그거는\s+/g, '$1그 부분은 ')
  t = t.replace(/(^|\s)그거\s+/g, '$1그 부분 ')
  VOICE_END.forEach(([re, rep]) => {
    t = t.replace(re, rep)
  })
  if (/,/.test(t)) {
    const items = t.split(/,\s*/)
    const seen = new Set()
    const kept = []
    items.forEach((item) => {
      const stem = item.replace(/[이가을를은는들\s]+$/g, '').replace(/(들이랑|들|이랑|랑)$/, '')
      const key = stem.slice(-3)
      if (seen.has(key) && kept.length) return
      seen.add(key)
      kept.push(item)
    })
    t = kept.join(', ')
  }
  if (/[가-힣]어$/.test(t) && !/어어$/.test(t)) t += '요'
  else if (/[가-힣]지$/.test(t)) t += '요'
  else if (/[가-힣](좋|맛있|재밌|많|없|있|같)[다]$/.test(t)) t += '요'
  else if (/야$/.test(t) && !/이야$/.test(t)) t = t.replace(/야$/, '요')
  if (!/[.!?]$/.test(t)) t += '.'
  return t
}

/* ------------------------------------------------------------------ */
/* 4. 소감 분석 — 문장을 장면·주제별로 나눈다                             */
/* ------------------------------------------------------------------ */

const TAGS = [
  ['past', /맨\s*처음|처음\s*생겼|예전|작년|그때|방문해\s*본\s*적|해\s*본\s*적/],
  ['game2', /두\s*번째|그다음|두번째|팀전|팀을\s*나눠|편을\s*나눠/],
  ['game1', /1\s*대\s*1|일대일|첫\s*번째|둘밖에|둘만|둘이서만/],
  ['issue', /고장|안\s*먹히|먹히질|아쉬|불편|점검|안\s*돼|안됐|문제가|자리가?\s*(몇\s*개\s*)?(없|부족)|주차.{0,12}(없|부족)|웨이팅|대기가?\s*길/],
  ['fear', /무서|비명|심장|놀라|깜짝|긴장/],
  ['win', /\d+\s*점|이겼|승리|졌어|아쉽게|당연히/],
  ['sorry', /미안|일부러|맞아\s*주|맞으러|챙겨/],
  ['crowd', /사람이\s*많|많이\s*(하|모)|여럿|단체|모여|붐비/],
  ['people', /초등학생|여학생|남학생|아이들|친구들|학생/],
  ['companion', /오빠|남자친구|친구|가족|엄마|아빠|언니|동생|남편|와이프/],
  ['weather', /비가|비도|비\s*오|눈이|더워|추워|날씨/],
  ['fun', /재밌|재미|신나|즐거|웃|좋았|만족|뿌듯/],
  ['taste', /맛|향|식감|국물|쫄깃|바삭|고소|담백|달|메뉴|주문|밥|면|탕|찌개|고기|생선|해물|재료|반찬|소스|양이|들어\s*있|특이|커피|음료|디저트|빵|케이크|술/],
  ['revisit', /또\s*가|다시\s*가|재방문|또\s*방문|다음에\s*또/],
  ['service', /친절|사장|직원|응대|설명|추천해|안내/],
  ['place', /주차|위치|찾아|지도|역|버스|골목|건물/],
  ['space', /분위기|인테리어|조명|자리|넓|조용|시끄|깔끔|청결|화장실|룸|테이블/],
]

const CONNECT = /^(근데|그런데|그런데도|그래서|그리고|그러고|결국엔|결국|다만)\s+/

function tagged(text) {
  const hits = new Set()
  TAGS.forEach(([tag, re]) => {
    if (re.test(text)) hits.add(tag)
  })
  return hits
}

// 말로 한 소감을 짧은 문장 단위로 나눈다. '근데' '그리고' 앞에서 한 번 더 끊는다.
export function splitMemo(memo) {
  const raw = String(memo || '').replace(/\r/g, ' ')
  const base = raw
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[\s\-•·*]+/, '').trim())
    .filter(Boolean)
    .filter((s) => !/아쉬운\s*(점|부분)[은는이가]?\s*(따로\s*)?(없|딱히\s*없)/.test(s))
  const parts = []
  base.forEach((chunk) => {
    chunk
      .split(/\s+(?=(?:근데|그런데|그래서|그리고|결국엔|다만)\s)/)
      .forEach((p) => {
        const text = p.trim()
        if (text) parts.push(text)
      })
  })
  // '~했는데' '~니까'처럼 이어져야 말이 되는 조각은 다음 문장과 붙인다.
  const out = []
  parts.forEach((text) => {
    const last = out[out.length - 1]
    if (last && /(는데|지만|니까|면서|라서|더니|다가|며)$/.test(last.replace(/[.!?]+$/, ''))) {
      out[out.length - 1] = `${last.replace(/[.!?]+$/, '')} ${text}`
    } else {
      out.push(text)
    }
  })
  return out
}

/* ------------------------------------------------------------------ */
/* 5-1. 이어지는 조각                                                      */
/* ------------------------------------------------------------------ */

const STOP_END = /(는데|지만|니까|면서|라서|더니|다가|며|고|서)$/

const GLUE_WORD = /^(수|것|게|줄|데|뿐|만큼|듯|채|지|걸|척|대로|때|중|번|적|분|곳)(이|은|는|을|를|에|도|만|과|와|로|의)?$/;

// 한 문장을 폰에서 읽기 좋은 3~4어절 줄로 끊는다. (따옴표 안은 쪼개지 않는다)
// '한 번' '적이' '수 있는'처럼 붙어 읽혀야 하는 말은 앞 낱말과 묶어 둔다.
export function flowLines(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return []
  // "..." 안의 띄어쓰기는 잠시 붙여 두었다가 되돌린다.
  const marked = clean.replace(/"[^"]+"|“[^”]+”/g, (q) => q.replace(/ /g, '\u0001'))
  const rawWords = marked.split(' ')
  // 붙어 읽혀야 하는 말은 앞 낱말과 한 덩어리로 묶는다.
  const units = []
  const MERGE_BEFORE = /^(맨|한|몇|이번|다음|첫)$/
  const MERGE_AFTER = /^(드리|드릴|드려|주|줘|보|보니|나니|가니|오니|하니|있|없|같)/
  rawWords.forEach((word) => {
    const bare = word.replace(/[,.!?]+$/, '').replace(/\u0001/g, ' ')
    const prev = units.length ? units[units.length - 1].replace(/[,.!?]+$/, '') : ''
    const glue =
      GLUE_WORD.test(bare) ||
      MERGE_BEFORE.test(prev) ||
      (/(해|와|가|보|하|지|되|들어)$/.test(prev) && MERGE_AFTER.test(word))
    if (units.length && glue) units[units.length - 1] += `\u0002${word}`
    else units.push(word)
  })
  // '제' '그' '한' 같은 관형어는 다음 낱말과 붙여 둔다.
  const DET = /^(제|내|그|이|저|한|두|세|몇|온)$/
  for (let i = units.length - 2; i >= 0; i -= 1) {
    if (DET.test(units[i]) && !units[i].includes('\u0002')) {
      units[i] += `\u0002${units[i + 1]}`
      units.splice(i + 1, 1)
    }
  }
  const restore = (line) => line.replace(/\u0001/g, ' ').replace(/\u0002/g, ' ')
  if (units.length <= 2) return [restore(units.join(' '))]

  const lines = []
  let line = []
  let target = 3
  units.forEach((unit) => {
    line.push(unit)
    const curLen = line.join(' ').replace(/\u0002/g, ' ').length
    if (curLen >= 16) {
      lines.push(line.join(' '))
      line = []
      target = target === 3 ? 4 : 3
    } else if (/,$/.test(unit) && curLen >= 10) {
      lines.push(line.join(' '))
      line = []
    }
  })
  if (line.length) lines.push(line.join(' '))

  // 이어지는 조각(는데·니까)으로 끝나는 짧은 줄은 다음 줄과 붙인다.
  for (let i = 0; i < lines.length - 1; i += 1) {
    const tail = lines[i].replace(/[,.!?]$/, '').split(' ').pop()
    if (STOP_END.test(tail) && lines[i + 1].split(' ').length <= 2) {
      lines[i] = `${lines[i]} ${lines[i + 1]}`
      lines.splice(i + 1, 1)
      i -= 1
    }
  }
  // 마지막 줄이 한 낱말뿐이면 앞 줄에서 하나 당겨 온다.
  if (lines.length >= 2) {
    const lastWords = lines[lines.length - 1].split(' ')
    const prevWords = lines[lines.length - 2].split(' ')
    if (lastWords.length === 1 && prevWords.length > 2) {
      lastWords.unshift(prevWords.pop())
      lines[lines.length - 2] = prevWords.join(' ')
      lines[lines.length - 1] = lastWords.join(' ')
    }
  }
  return lines.filter(Boolean).map(restore)
}

// 문장들을 모아 1~6줄짜리 문단으로 묶는다. 문장 중간에서 문단을 끊지 않는다.
// 2026 상위 맛집 블로그(꼬마식빵·냠냠 모음집)처럼 1~2줄짜리 짧은 문단을 그대로 둔다.
// 예전처럼 '3줄 미만이면 앞 문단과 붙이기'를 하지 않는다 — 짧은 문단이 모바일 리듬이다.
export function paragraphs(sentences, { max = 6 } = {}) {
  const blocks = []
  let cur = []
  sentences.forEach((sentence) => {
    const text = String(sentence || '').trim()
    if (!text) return
    const lines = flowLines(text)
    if (!lines.length) return
    if (cur.length >= 2 && cur.length + lines.length > max) {
      blocks.push(cur)
      cur = []
    }
    cur.push(...lines)
  })
  if (cur.length) blocks.push(cur)

  // 한 문장이 너무 길어 max 줄을 넘기면 문단 안에서 한 번만 끊어 준다.
  const out = []
  blocks.forEach((block) => {
    if (block.length <= max) {
      out.push(block.join('\n'))
      return
    }
    for (let i = 0; i < block.length; i += max) out.push(block.slice(i, i + max).join('\n'))
  })
  return out
}

/* ------------------------------------------------------------------ */
/* 6. 안내문에서 숫자·건물명·소개문 뽑기                                  */
/* ------------------------------------------------------------------ */

const unique = (list) => Array.from(new Set((list || []).filter(Boolean)))

export function buildingName(address) {
  const m = String(address || '').match(/([가-힣A-Za-z0-9]+(?:호텔|빌딩|타워|프라자|센터|상가|몰|스퀘어))/)
  return m ? m[1] : ''
}

// '현실판 배그 … 105평 경기장. 45평 대기실 22인 동시입장 44인 대관' → 숫자 사실만 뽑는다.
function scaleFacts(text) {
  const t = String(text || '').replace(/\s+/g, ' ')
  const caps = unique((t.match(/(\d{1,3})\s*인(?![가-힣])/g) || []).map((v) => `${v.replace(/[^\d]/g, '')}명`))
  const people = unique((t.match(/(\d{1,3})\s*명/g) || []).map((v) => `${v.replace(/[^\d]/g, '')}명`))
  const areas = unique((t.match(/(\d{1,4})\s*평/g) || []).map((v) => v.replace(/\s/g, '')))
  const areaPairs = []
  const areaRe = /(\d{1,4}\s*평)\s*([가-힣]{2,6})/g
  let m
  while ((m = areaRe.exec(t)) !== null) {
    areaPairs.push([m[1].replace(/\s/g, ''), m[2]])
  }
  return { areas, areaPairs, caps, people }
}

// 안내문 소개 블록에서 그대로 옮겨도 되는 짧은 표현만 고른다.
function introBits(intro) {
  const t = String(intro || '').replace(/[★☆!]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return []
  const bits = []
  const catchM = t.match(/(현실판\s*[가-힣]{2,6}|[가-힣]{2,6}\s*현실판)/)
  if (catchM) bits.push(`안내에는 "${catchM[1]}"라는 말이 먼저 눈에 들어왔어요.`)
  if (/남녀노소/.test(t)) bits.push('남녀노소 누구나 즐길 수 있는 공간이라고 소개하고 있어요.')
  else if (/가족|연인|친구/.test(t)) bits.push('가족·친구와 함께 찾기 좋은 곳이라고 소개하고 있어요.')
  if (/상쾌|쾌적/.test(t)) bits.push('상쾌하고 쾌적한 공간이라는 안내도 있었어요.')
  return bits
}

/* ------------------------------------------------------------------ */
/* 7. 소감 → 에피소드 묶음                                              */
/* ------------------------------------------------------------------ */

function groupMemo(memo) {
  const sentences = splitMemo(memo).map((text) => ({ text, tags: tagged(text) }))
  const buckets = { past: [], game1: [], game2: [], issue: [], crowd: [], other: [] }
  // 말한 순서대로 '지금 어느 장면 이야기인지'를 따라가며 붙인다.
  let scene = 'other'
  sentences.forEach((s) => {
    const t = s.tags
    if (t.has('past')) scene = 'past'
    else if (t.has('game2')) scene = 'game2'
    else if (t.has('game1')) scene = 'game1'
    if (t.has('issue')) buckets.issue.push(s)
    else if (t.has('crowd')) buckets.crowd.push(s)
    else if (t.has('past') && !t.has('game1') && !t.has('game2')) buckets.past.push(s)
    else if (scene === 'past') buckets.past.push(s)
    else if (scene === 'game1') buckets.game1.push(s)
    else if (scene === 'game2') buckets.game2.push(s)
    else buckets.other.push(s)
  })
  const find = (tag) => sentences.find((s) => s.tags.has(tag))
  const pick2 = (tag) => sentences.filter((s) => s.tags.has(tag) && !s.tags.has('past'))
  return {
    sentences,
    taste: pick2('taste'),
    service: pick2('service'),
    space: pick2('space'),
    fun: pick2('fun'),
    buckets,
    companion: (find('companion') || {}).text || '',
    weather: (find('weather') || {}).text || '',
    score: (sentences.map((s) => (s.text.match(/(\d+)\s*점/) || [])[1]).filter(Boolean)[0]) || '',
    hasPast: buckets.past.length > 0,
    hasIssue: buckets.issue.length > 0,
    hasCrowd: buckets.crowd.length > 0,
  }
}

// '오빠' '친구' '가족' — 동행 낱말만 뽑는다.
function companionWord(memo) {
  const m = String(memo || '')
  const candidates = ['남자친구', '오빠', '여자친구', '친구', '남편', '와이프', '엄마', '아빠', '언니', '동생', '가족']
  return candidates.find((c) => m.includes(c)) || ''
}

const REGION_RE = /(포항|경주|대구|부산|울산|서울|경산|영천|구미|안동|김천|창원|전주|광주|대전|인천|수원)/

export function regionOf(address, fallback = '') {
  const hit = String(address || '').match(REGION_RE)
  if (hit) return hit[1]
  const wide = String(address || '').match(/(경북|경남|전북|전남|충북|충남|강원|제주)/)
  return wide ? wide[1] : fallback
}

/* ------------------------------------------------------------------ */
/* 8. 본문 조립                                                         */
/* ------------------------------------------------------------------ */

const josaWith = (word) => josa(word, '과', '와')

export function addressLines(address) {
  const clean = String(address || '').replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const lines = flowLines(clean)
  if (lines.length <= 1) return lines.length ? [`${lines[0]}에 있어요.`, '지도에 주소를 그대로 넣으면 찾아가기 쉬워요.'] : []
  const last = lines.pop().replace(/[.]$/, '')
  const out = [...lines, `${last}에 있어요.`]
  if (out.length < 3) out.push('지도에 주소를 그대로 넣으면 찾아가기 쉬워요.')
  return out
}

export function infoRows(campaign) {
  const c = campaign || {}
  const cond = c.conditions || {}
  const biz = c.business || {}
  const place = c.placeInfo || null
  const rows = [
    ['상호', pick(biz.name || place?.name, '')],
    ['주소', pick(biz.address || cond.place || place?.address, '')],
    ['전화번호', pick(biz.phone || place?.phone, '')],
  ]
  if (cond.visitDays) rows.push(['체험 가능 요일', cond.visitDays])
  if (cond.visitTime) rows.push(['체험 가능 시간', cond.visitTime])
  if (cond.reservation) rows.push(['예약', cond.reservation])
  rows.push(['영업시간', pick(biz.hours || place?.hours, '')])
  if (biz.holiday || place?.holiday) rows.push(['휴무', biz.holiday || place.holiday])
  rows.push(['주차', pick(biz.parking || place?.parking, '')])
  const ICON = { 상호: '🏠', 주소: '📍', 전화번호: '☎️', 영업시간: '⏰', 휴무: '🔒', 주차: '🅿️', 예약: '📌' }
  const now = new Date()
  const out = rows.filter(([label]) => label).map(([label, value]) => {
    const v = value || '[확인 필요]'
    if (ICON[label]) return ICON[label] + ' ' + v
    return (label === '체험 가능 요일' ? '📅 ' : '🕒 ') + label + ' : ' + v
  })
  out.push('(네이버 플레이스 ' + (now.getMonth() + 1) + '월 ' + now.getDate() + '일 조회)')
  out.push('👉 가게 플레이스')
  return out
}

export function missingFields(campaign) {
  const c = campaign || {}
  const cond = c.conditions || {}
  const biz = c.business || {}
  const out = []
  if (!String(biz.parking || '').trim()) out.push('주차 가능 여부와 주차 위치')
  if (!String(biz.hours || '').trim()) out.push('고객용 실제 영업시간')
  if (!String(biz.holiday || '').trim()) out.push('휴무일')
  if (!String(biz.address || cond.place || '').trim()) out.push('정확한 주소')
  if (!String(biz.phone || '').trim()) out.push('전화번호')
  if (cond.needMap) out.push('네이버 지도 첨부')
  if (cond.needVideo) out.push('동영상 또는 GIF 첨부')
  if (cond.photoMin) out.push(`직접 찍은 사진 ${cond.photoMin}장 이상`)
  if (cond.provide) out.push('제공 내역과 실제 체험 내용이 맞는지')
  return out
}

/* ---------- 2026 상위 블로그 장치 — 요약·좋은 점·아쉬운 점 ---------- */

// 소감 문장 하나를 요약 한 줄로 쓸 수 있는 길이로 고른다.
// 문장 중간에서 자르지 않는다 — 마디(쉼표·연결어) 단위로 끊어 완결된 문장만 쓴다.
function memoLine(list, max = 40) {
  const texts = (list || [])
    .map((s) => toVoice(String(s.text || s).replace(CONNECT, '')))
    .filter(Boolean)
  const fit = texts.find((t) => t.length <= max)
  if (fit) return fit.replace(/[.]+$/, '')
  // 긴 문장은 첫 마디가 완결될 때만 자른다.
  for (const t of texts) {
    const clause = t.match(/^.{8,}?(?:요|다|죠|네요)(?=[\s,.])/)
    if (clause && clause[0].length <= max) return clause[0].replace(/[.]+$/, '')
  }
  return ''
}

// 완결된 존댓말 한 문장으로 끝맺었는지 (마디 중간에서 끊긴 문장을 걸러 낸다)
const isWholeSentence = (t) => /(요|다|죠|네요|세요|어요|아요|해요|이다|한다)\.?$/.test(String(t || '').trim())

// 업종별로 '가격'을 부르는 말이 다르다.
function priceLabel(kind, industry) {
  if (industry === 'activity') return '이용 요금은'
  if (industry === 'party') return '대관 요금은'
  if (industry === 'beauty') return '시술 메뉴는'
  if (industry === 'edu') return '수강료는'
  if (industry === 'cafe') return '대표 메뉴는'
  return '대표 메뉴는'
}

// 도입 직후 3줄 요약 — 소감 원문이 아니라 '어디·무엇 / 확인된 사실 / 방문 요약'으로 만든다. (사각사마식)
function summaryBullets({ spot, region, keyword, nameShort, kind, analysis, menuNames = [], biz = {}, facts = null, industry = '', companion = '', price = '', fallback = '' }) {
  const out = []
  // 1) 어디에 있는 무엇인지 (검색어 + 위치 + 규모/업종)
  const kw =
    region && spot.includes(region)
      ? String(keyword).split(region).join(' ').replace(/\s+/g, ' ').trim() || keyword
      : keyword
  const where = [spot, kw, nameShort].filter(Boolean).join(' ').trim()
  const scale = facts?.areas?.length ? `${facts.areas[0]} 규모의 ${kind.place}` : kind.place
  out.push(`${where}, ${scale}`)
  // 2) 확인된 사실 하나 (인원·가격·영업시간)
  if (facts?.caps?.length) out.push(`한 경기에 ${facts.caps[0]}까지 함께 즐길 수 있어요`)
  else if (String(price || '').trim()) out.push(`이용 요금은 ${String(price).trim()}이에요`)
  else if (menuNames[0]) out.push(`${priceLabel(kind, industry)} ${clipSentence(menuNames[0], 30)}이에요`)
  else if (String(biz.hours || '').trim()) out.push(`영업시간은 ${String(biz.hours).trim()}이에요`)
  // 3) 이번 방문을 한 줄로 (점수·동행·인원 감상)
  const score = analysis.score
  if (score) {
    out.push(`${companion ? `${companion}${josa(companion, '과', '와')} ` : ''}첫 판은 1대1로, 다음 판은 팀전으로 즐기고 ${score}점 차로 이겼어요`)
  } else if (analysis.hasCrowd) {
    out.push('사람이 많을수록 더 재미있게 즐길 수 있는 곳이에요')
  } else {
    const said = memoLine([...analysis.space, ...analysis.service, ...analysis.fun], 38)
    if (said) out.push(said)
    // 소감이 없으면 확인된 정보로 세 번째 줄을 채운다. (소개 문구를 비워 두지 않는다)
    else if (fallback) {
      const lines = Array.isArray(fallback) ? fallback : [fallback]
      lines.filter(Boolean).forEach((line) => out.push(String(line).replace(/[.]+$/, '')))
    }
  }
  return out.filter(Boolean)
}

// 좋은 점 3개 — 소감의 태그와 확인된 사실로 완결된 존댓말 문장을 만든다.
// (원문 문장을 그대로 옮기면 반말·중간 끊김이 남으므로, 뜻만 살려 다시 쓴다)
function prosOf({ analysis, kind, industry = '', facts = null, menuNames = [], biz = {}, companion = '', weather = false, noMemo = false, mainKeyword = '' }) {
  const out = []
  const add = (line) => {
    const v = String(line || '').trim()
    // 아쉬움·미안함 문장, 반말이 남은 문장, 너무 긴 문장은 '좋은 점'으로 쓰지 않는다.
    if (!v || out.includes(v)) return
    if (/미안|아쉬|불편|고장|먹히|상대로|뭐해|잖아/.test(v)) return
    if (v.length > 44 || !isWholeSentence(v)) return
    out.push(v)
  }
  const has = (tag) => (analysis.sentences || []).some((s) => s.tags.has(tag))
  if (has('fun')) add(`${kind.unit}은 몇 번을 해도 재미있었어요`)
  if (has('fear')) add('어두운 곳에서 긴장감 있게 즐길 수 있어요')
  const positive = (list) => (list || []).filter((s) => !/미안|아쉬|불편|고장|먹히|안\s*돼|안됐/.test(String(s.text || s)))
  if (has('taste')) add(memoLine(positive(analysis.taste), 40))
  if (has('space') || has('service')) add(memoLine(positive([...analysis.space, ...analysis.service]), 40))
  if (analysis.hasCrowd) add('사람이 많을수록 더 재미있게 즐길 수 있어요')
  if (analysis.score) add('팀을 나누니 점수 차가 나서 더 짜릿했어요')
  if (facts?.caps?.length) add(`한 경기에 ${facts.caps[0]}까지 함께할 수 있어 단체 모임에도 좋아요`)
  if (weather) add('비 오는 날에도 실내에서 즐길 수 있어요')
  if (companion) add(`${companion}${josa(companion, '과', '와')} 가볍게 다녀오기 좋아요`)
  if (String(biz.parking || '').trim()) add(`주차는 ${String(biz.parking).trim()}`)
  if (menuNames[0]) add(`${priceLabel(kind, industry)} ${clipSentence(menuNames[0], 26)}이에요`)
  if (out.length < 3) add(String(biz.hours || '').trim() ? `영업시간은 ${String(biz.hours).trim()}이에요` : '')
  if (out.length < 3 && noMemo && kind.indoor) add('실내 공간이라 날씨가 좋지 않은 날에도 일정을 잡기 좋아요')
  if (out.length < 3) add(noMemo && mainKeyword ? `${mainKeyword}${josa(mainKeyword, '을', '를')} 찾을 때 후보로 놓아 볼 만한 ${kind.place}이에요` : `${kind.label}을 찾을 때 생각나는 곳이에요`)
  return out.slice(0, 3)
}

// 아쉬운 점 1개 — 메모의 아쉬움을 '완결된 존댓말 한 문장'으로 다시 쓴다.
function issueSentence(text) {
  const raw = String(text || '').replace(CONNECT, '').trim()
  if (!raw) return ''
  if (/(고장|먹히질|안\s*먹히|먹히지|작동하지|작동이\s*안)/.test(raw)) {
    const subject =
      (raw.match(/([가-힣]{1,5}?)(?:이|가)?\s*(?:고장|먹히질|안\s*먹히|먹히지)/) || [])[1] || ''
    const bare = subject.replace(/(이|가|은|는|을|를)$/, '')
    const thing = bare && !/^(내|제|그|이|저|처음)$/.test(bare) ? bare : '장비'
    return `처음에 ${thing}${josa(thing, '이', '가')} 제대로 작동하지 않아 아쉬웠어요.`
  }
  const sentence = toVoice(raw)
  if (isWholeSentence(sentence) && sentence.length <= 70) return sentence
  // 마지막 코드로 끊긴 경우: 아쉬움을 한 문장으로 줄인다.
  return '장비 점검이 조금 더 잘 되어 있으면 좋겠다는 생각이 들었어요.'
}

function consOf({ analysis, biz = {}, parkingLine = '' }) {
  const issue = analysis.buckets.issue[0]
  if (issue) return [issueSentence(issue.text)]
  // '주말엔 예약하고 가는 게 좋을 것 같아'처럼 메모에 있던 주의 문장을 살린다.
  const caution = analysis.sentences.find((s) => /예약|웨이팅|대기|주말|붐비|혼잡|늦게/.test(s.text))
  if (caution) {
    const line = toVoice(caution.text.replace(CONNECT, ''))
    if (isWholeSentence(line) && line.length <= 70) return [line]
  }
  if (!String(biz.parking || '').trim() && !parkingLine) {
    return ['주차 정보가 확인되지 않아 방문 전에 한 번 확인이 필요해요.']
  }
  if (!String(biz.hours || '').trim()) {
    return ['영업시간이 확인되지 않아 방문 전에 한 번 확인이 필요해요.']
  }
  return []
}

export function buildQuickDraft(campaign) {
  const c = campaign || {}
  if (c.mode === 'promo') return buildPromoDraft(c)

  const cond = c.conditions || {}
  const biz = c.business || {}
  const place = c.placeInfo || null
  const industry = c.industry || 'food'
  const kind = kindOf(industry)
  const tone = toneStyle(c.blog)
  const length = c.length || 'normal'
  // 소감(메모)이 비어 있으면 노마드 GPTs처럼 안내 블록으로 최소 분량을 채운다.
  // ('짧게(1000자)'를 고른 경우에는 그 선택을 지킨다)
  const noMemo = !String(c.memo || '').trim()
  const floor = noMemo && length !== 'short' ? NOMEMO_FLOOR : 0
  const target = Math.max(lengthChars(length), Number(cond.minChars) || 0, floor)
  const name = pick(biz.name || place?.name || c.name, '이 곳')
  const nameShort = shortName(name) || name
  const keywords = (cond.keywords || []).filter(Boolean)
  const autoKeywords = keywords.length ? keywords : suggestKeywords(place || { name, category: biz.category })
  const mainKeyword = autoKeywords[0] || kind.label
  const analysis = groupMemo(c.memo)
  const companion = companionWord(c.memo)
  const address = pick(biz.address || cond.place || place?.address, '')
  const building = buildingName(address)
  const intro = pick(cond.intro || place?.description || '', '')
  const facts = scaleFacts(intro)
  const region = regionOf(address)
  // 키워드에 이미 지역 이름이 들어 있으면('포항놀거리') 앞에 또 붙이지 않는다.
  const keywordHasRegion = Boolean(region) && mainKeyword.includes(region)
  // 2026 상위 블로그 장치 — 본문 첫 줄 롱테일 문장·3줄 요약·좋은 점/아쉬운 점
  const spot = spotPhrase({ region, address, keyword: mainKeyword })
  const situation = situationOf({ companion, weather: analysis.weather })
  const longTail = longTailLine({
    spot,
    keyword: mainKeyword,
    region,
    name,
    kindLabel: kind.label,
    situation,
  })
  const menuNames = menuItems({ place, menusText: biz.menus })
  const parkingLine = (() => {
    const said = analysis.sentences.find((s) => s.tags.has('place') && /주차/.test(s.text))
    return said ? toVoice(said.text.replace(CONNECT, '')) : ''
  })()

  /* ---------- 제목 ---------- */
  const shortLabel = nameShort
  const keywordInsideLabel = Boolean(shortLabel && mainKeyword && shortLabel.includes(mainKeyword))
  const hook = (() => {
    if (analysis.score && analysis.buckets.game2.length) return `${analysis.score}점 차 승리`
    if (analysis.buckets.game1.length) return '1대1 후기'
    if (companion) return `${companion}${josaWith(companion)} 함께`
    return ''
  })()
  // 제목 25자 자동 추천 — 규칙 5안(추천·검색형·후킹형·지역형·짧은형)과 내장 후보를 합친다.
  const titleCandidates = mergeTitleCandidates(c, [
    keywordInsideLabel ? fitTitle(shortLabel, hook) : fitTitle(mainKeyword, shortLabel, hook),
    keywordInsideLabel ? fitTitle(mainKeyword, hook) : fitTitle(mainKeyword, shortLabel),
    fitTitle(shortLabel, mainKeyword, hook),
  ])
  const title = titleCandidates[0] || fitTitle(mainKeyword, shortLabel)

  /* ---------- 본문 ---------- */
  const lines = []
  const push = (...rows) => lines.push(...rows)
  const gap = () => {
    if (lines[lines.length - 1] !== '') lines.push('')
  }
  // 글쓰기 스타일 — '커스텀 GPTs 원본'은 ■ 1. 번호 소제목, 나머지는 이모지 한 줄.
  const style = c.tone?.referenceStyle || 'custom-gpt'
  const numbered = style === 'gpts'
  const noGreeting = style === 'pohang-food'
  const usedEmoji = new Set()
  let headingNo = 0
  const heading = (slot, text) => {
    headingNo += 1
    return sectionHeading(industry, slot, text, { numbered, index: headingNo, used: usedEmoji })
  }
  // 같은 사진 자리를 두 번 쓰지 않는다.
  const usedPhotos = new Set()
  const photoSlots = (count = 1) => {
    let taken = 0
    for (const label of kind.photos) {
      if (taken >= count) break
      if (usedPhotos.has(label)) continue
      usedPhotos.add(label)
      push(`[사진] ${label}`)
      taken += 1
    }
  }

  // 공정위 문구 — 맨 위. 제공 내역 원문을 그대로 붙이지 않고 자연스러운 말로 다듬는다.
  const provide = normalizeProvide(cond.provide)
  if (cond.needFairTrade !== false) {
    push(
      cond.provide
        ? `이 포스팅은 ${name}에서 ${provide}${josa(provide, '을', '를')} 제공받아 작성했습니다.`
        : `이 포스팅은 ${name}에서 제공받은 체험으로 작성했습니다.`
    )
    gap()
  }

  /* ---------- 도입 ---------- */
  // 인사 다음 줄에 지역+메뉴/업종+방문 상황이 다 들어간 롱테일 문장을 한 줄로 둔다.
  // 제목은 25자를 지키고, 검색어는 이 첫 줄이 넓혔다. (이너피쓰·꼬마식빵식)
  if (!noGreeting) {
    push(tone?.greeting || '안녕하세요 :)')
    gap()
  }
  push(longTail)
  gap()
  const opener = []
  if (analysis.hasPast) opener.push('예전에도 한 번 다녀온 적이 있는 곳이라 이번 방문이 더 반가웠어요.')
  if (analysis.weather) {
    opener.push(
      kind.indoor
        ? '마침 비가 오는 날이라 실내에서 즐길 수 있는 곳을 찾고 있었거든요.'
        : '마침 비가 오는 날이라 따뜻한 한 끼가 생각나던 날이었어요.'
    )
  } else if (companion) {
    opener.push(`${companion}${josaWith(companion)} 가볍게 다녀오기 좋은 날이었어요.`)
  }
  if (analysis.hasIssue) opener.push('아쉬웠던 점은 마지막에 따로 적어 둘게요.')
  paragraphs(opener).forEach((p) => {
    push(p)
    gap()
  })

  /* ---------- ■ ✅ 3줄 요약 + ✔ 매장 정보 (도입 직후) ---------- */
  push(
    ...summaryBlock({
      bullets: summaryBullets({
        spot,
        region,
        keyword: mainKeyword,
        nameShort,
        kind,
        analysis,
        menuNames,
        biz,
        facts,
        industry,
        companion,
        price: provide,
        fallback: noMemo ? nomemoSummaryLine({ biz, place, kind, menuNames, industry }) : '',
      }),
      info: checkInfoLines({
        address,
        hours: biz.hours || place?.hoursText,
        parking: biz.parking || place?.parking,
        parkingSaid: parkingLine,
        industry,
        phone: biz.phone || place?.phone,
        reservation: cond.reservation,
        price: !menuNames.length ? provide : '',
      }),
    })
  )
  gap()

  if (cond.needVideo) {
    push(`[동영상] ${name}에서 ${companion ? `${companion}${josaWith(companion)} ` : ''}${kind.video}`)
    gap()
  }

  /* ---------- ■ 📍 위치 ---------- */
  push(
    heading(
      'place',
      `${keywordHasRegion ? '' : `${region} `}${mainKeyword} ${nameShort} 위치`.replace(/\s+/g, ' ').trim()
    )
  )
  gap()
  paragraphs(['먼저 위치부터 소개해 드릴게요. 어디에 있는지부터 천천히 적어 볼게요.']).forEach((p) => {
    push(p)
    gap()
  })
  if (address) {
    addressLines(address).forEach((line) => push(line))
    gap()
  }
  // 매장 정보(✔)는 위 3줄 요약 블록에서 한 번만 보여 준다. 여기서 또 나열하지 않는다.
  if (String(place?.link || c.placeLink || '').trim()) {
    push(`👉 가게 플레이스: ${String(place?.link || c.placeLink).trim()}`)
    gap()
  }

  if (building) {
    push(`[사진] ${building} 건물 외관`)
    usedPhotos.add(kind.photos[0])
    photoSlots(1)
  } else {
    photoSlots(2)
  }
  gap()

  const placeParas = []
  if (kind.indoor && analysis.weather) {
    placeParas.push('비가 오거나 날씨가 좋지 않은 날에도 실내에서 즐길 수 있다는 점이 마음에 들었어요.')
  }
  introBits(intro).forEach((b) => placeParas.push(b))
  if (!placeParas.length) {
    placeParas.push(`${name}${josa(name, '은', '는')} ${mainKeyword}${josa(mainKeyword, '을', '를')} 찾는 분들이 한 번쯤 들러 볼 만한 ${kind.place}이에요.`)
  }
  paragraphs(placeParas).forEach((p) => {
    push(p)
    gap()
  })

  /* ---------- ■ 🍽️ 규모·시설 (업종에 따라 메뉴·공간 안내) ---------- */
  const isActivity = industry === 'activity' || industry === 'party'
  const scaleTitle = isActivity
    ? facts.areas.length
      ? `${facts.areas[0]} 규모의 ${kind.place}`
      : `${nameShort} ${kind.second}`
    : String(biz.menus || '').trim()
    ? `${nameShort} ${kind.second}`
    : `${nameShort} 이용 안내`
  push(heading('menu', scaleTitle))
  gap()

  const scaleParas = []
  // 메뉴 이름은 빠짐없이 텍스트로, 가격은 본문에 그대로 병기한다. (꼬마식빵·남군식)
  if (!isActivity && menuNames.length >= 2) {
    push(industry === 'cafe' ? '메뉴는 이렇게 준비되어 있어요.' : '메뉴는 이렇게 나와 있어요.')
    push(...menuLines(menuNames))
    gap()
    scaleParas.push('가격은 매장 안내 기준이라 방문 전에 한 번 더 확인하시면 좋아요.')
  }
  if (facts.areaPairs.length >= 2) {
    const [a, b] = facts.areaPairs
    scaleParas.push(`안내에 따르면 ${a[1]}은 ${a[0]}, ${b[1]}은 ${b[0]} 규모라고 해요.`)
  } else if (facts.areas.length) {
    scaleParas.push(`안내에 따르면 ${facts.areas.join(', ')} 규모라고 해요.`)
  }
  if (facts.caps.length) {
    const [first, second] = facts.caps
    scaleParas.push(
      second
        ? `한 경기에 ${first}까지 동시에 입장할 수 있고, 대관은 ${second}까지 가능하다고 합니다.`
        : `한 경기에 ${first}까지 동시에 입장할 수 있다고 해요.`
    )
  }
  if (isActivity) {
    // 확인된 이용 정보(영업시간·휴무·주차·가격)를 이 자리에서 한 번 정리한다.
    infoParagraphs({ campaign, place, name, kind, mainKeyword, only: 'info', industry }).forEach((para) => {
      scaleParas.push(para.replace(/\n/g, ' ').trim())
    })
  } else if (String(biz.menus || '').trim() && !menuNames.length) {
    scaleParas.push(`가격은 ${biz.menus}${josa(String(biz.menus).split(' ').pop(), '으로', '로')} 안내되어 있어요. 자세한 금액과 구성은 방문 전에 매장에 한 번 더 확인하시면 좋아요.`)
  } else if (!isActivity && menuNames.length >= 2) {
    // 메뉴 줄은 위에 이름·가격으로 이미 적었다. 여기서는 고르는 팁만 짧게 둔다.
    scaleParas.push('처음이라면 대표 메뉴부터 주문해 보시면 실패가 적어요.')
  } else {
    introBits(intro).forEach((b) => scaleParas.push(b))
    infoParagraphs({ campaign, place, name, kind, mainKeyword, only: 'info', industry }).forEach((para) => {
      scaleParas.push(para.replace(/\n/g, ' ').trim())
    })
    if (!scaleParas.length) scaleParas.push(`메뉴와 가격은 방문 전에 매장 안내로 한 번 더 확인하시면 좋아요.`)
  }
  if (!scaleParas.length) {
    scaleParas.push(`${nameShort}${josa(nameShort, '은', '는')} ${mainKeyword}${josa(mainKeyword, '을', '를')} 찾는 분들이 한 번쯤 들러 볼 만한 ${kind.place}이에요.`)
  }
  // 처음 방문했던 이야기 — 메모에 있을 때만
  analysis.buckets.past.forEach((s) => {
    scaleParas.push(toVoice(s.text.replace(CONNECT, '')))
  })
  paragraphs(scaleParas).forEach((p) => {
    push(p)
    gap()
  })
  photoSlots(3)
  gap()

  /* ---------- ■ 🎯 에피소드 ---------- */
  const ep1 = analysis.buckets.game1
  const ep2 = analysis.buckets.game2
  const others = analysis.buckets.other

  const episodeSources = []
  if (isActivity) {
    if (ep1.length) episodeSources.push({ id: 'ep1', list: ep1 })
    if (ep2.length) episodeSources.push({ id: 'ep2', list: ep2 })
    // 게임 갈래가 없으면 남은 소감을 앞에서부터 두 덩어리로 나눈다.
    if (episodeSources.length < 2 && others.length >= 2) {
      if (!episodeSources.length) {
        const mid = Math.ceil(others.length / 2)
        episodeSources.push({ id: 'ep1', list: others.slice(0, mid) })
        episodeSources.push({ id: 'ep2', list: others.slice(mid) })
      } else {
        episodeSources.push({ id: 'ep2', list: others })
      }
    }
  } else {
    // 맛집·뷰티·공간처럼 '무엇을 / 어땠는지' 갈래로 나눈다.
    const menuList = [...analysis.taste, ...ep1, ...ep2, ...others.filter((s) => s.tags.has('taste'))]
    const spaceList = [...analysis.service, ...analysis.space].filter((s) => !menuList.includes(s))
    const restList = others.filter((s) => !menuList.includes(s) && !spaceList.includes(s))
    const seen = new Set()
    const dedupe = (list) =>
      list.filter((s) => {
        if (seen.has(s.text)) return false
        seen.add(s.text)
        return true
      })
    if (menuList.length) episodeSources.push({ id: 'menu', list: dedupe(menuList) })
    if (spaceList.length) episodeSources.push({ id: 'space', list: dedupe(spaceList) })
    if (!episodeSources.length && restList.length) episodeSources.push({ id: 'menu', list: dedupe(restList) })
  }
  if (!isActivity && episodeSources.length) {
    const used = new Set(episodeSources.flatMap((ep) => ep.list.map((s) => s.text)))
    const left = analysis.buckets.other.filter(
      (s) =>
        !used.has(s.text) &&
        !s.tags.has('revisit') &&
        // '오빠랑 갔어'처럼 동행만 말한 짧은 문장은 도입에서 이미 다뤘다.
        !(s.tags.has('companion') && s.text.replace(/\s/g, '').length < 20)
    )
    if (left.length) episodeSources[episodeSources.length - 1].list.push(...left)
  }
  const maxEpisodes = length === 'short' ? 1 : 2
  const episodes = episodeSources.slice(0, maxEpisodes)

  episodes.forEach((ep, index) => {
    const people = ep.list.find((s) => s.tags.has('people'))
    const titleText = (() => {
      if (ep.id === 'space') return kind.space
      if (ep.id === 'menu' && !isActivity) return kind.opening
      if (ep.id === 'ep2') {
        if (analysis.score) return `두 번째 ${kind.unit}은 ${analysis.score}점 차 승리`
        return `두 번째 ${kind.unit}, ${people ? '새로 만난 사람들과' : '이어서'}`
      }
      if (ep.list.some((s) => s.tags.has('fear'))) {
        return `${companion ? `${companion}${josaWith(companion)} ` : ''}단둘이, 심장 뛰던 첫 ${kind.unit}`
      }
      return `첫 번째 ${kind.unit} 이야기`
    })()
    push(heading(ep.id === 'space' ? 'mood' : 'menu', titleText))
    gap()

    const body = [index === 0 ? kind.epOpen.first : kind.epOpen.next]
    const spoken = ep.list
      .filter((s) => !s.tags.has('issue'))
      .map((s) => toVoice(s.text.replace(CONNECT, '')))
    // 맛집·카페 메뉴 이야기는 먹는 순서(첫 입 → 곁들임 → 조화 → 마무리)로 풀어 쓴다.
    const ordered = (industry === 'food' || industry === 'cafe') && ep.id === 'menu' && spoken.length >= 2
    if (ordered) {
      orderNarration(spoken).forEach(({ lead, text }) => {
        body.push(lead)
        body.push(text)
      })
    } else {
      spoken.forEach((text) => body.push(text))
    }
    // 아쉬운 점은 본문 중간이 아니라 마무리 '좋은 점/아쉬운 점' 블록에 한 번만 적는다.
    if (length !== 'short' && index === 0) body.push('사진으로 그때 분위기를 함께 보실게요.')
    paragraphs(body).forEach((p) => {
      push(p)
      gap()
    })
    photoSlots(2)
    gap()
  })

  // 에피소드가 하나도 없을 때도 소감이 사라지지 않게
  if (!episodes.length) {
    const rest = [...analysis.buckets.crowd, ...others].map((s) => toVoice(s.text.replace(CONNECT, '')))
    if (rest.length) {
      push(heading('menu', kind.opening))
      gap()
      paragraphs(rest).forEach((p) => {
        push(p)
        gap()
      })
    }
  }

  /* ---------- ■ 🙌 추천 ---------- */
  push(heading('recommend', `${mainKeyword}${josa(mainKeyword, '으로', '로')} 추천하는 이유`))
  gap()
  const recParas = []
  if (analysis.hasCrowd) {
    recParas.push('개인적으로는 사람이 많을수록 더 재미있게 즐길 수 있는 곳이라는 생각이 들었어요.')
  }
  if (facts.caps.length) {
    recParas.push(`한 경기에 ${facts.caps[0]}까지 입장할 수 있다고 하니 여럿이 함께 가도 좋을 것 같아요.`)
  }
  if (analysis.buckets.game2.some((s) => s.tags.has('sorry'))) {
    recParas.push('아이들과 팀을 나눠 하면 어른도 아이도 같이 웃을 수 있어요.')
  }
  if (!recParas.length) {
    recParas.push(
      noMemo
        ? `${nameShort}${josa(nameShort, '은', '는')} ${mainKeyword}${josa(mainKeyword, '을', '를')} 처음 찾는 분도 비교해 보기 좋은 ${kind.place}이에요. 예약과 주차만 미리 확인해 두시면 됩니다.`
        : `${nameShort}${josa(nameShort, '은', '는')} ${mainKeyword}${josa(mainKeyword, '을', '를')} 찾을 때 먼저 떠오르는 곳이에요. 다음에도 또 들러 보고 싶어요.`
    )
  }
  paragraphs(recParas).forEach((p) => {
    push(p)
    gap()
  })
  const recList = [
    `- ${mainKeyword}${josa(mainKeyword, '을', '를')} 찾고 있는 분`,
    companion ? `- ${companion}${josaWith(companion)} 가볍게 다녀오고 싶은 분` : '- 가볍게 다녀오고 싶은 분',
    industry === 'activity' || industry === 'party' ? '- 날씨 상관없이 실내에서 놀 곳을 찾는 분' : '',
    analysis.hasCrowd ? '- 여럿이 모여 팀을 나눠 즐기고 싶은 분' : '',
  ].filter(Boolean)
  push(...recList)
  gap()
  photoSlots(2)
  gap()

  /* ---------- 소감이 없을 때: 이용 안내 블록을 목표 분량까지 채운다 ---------- */
  let nomemoReserve = []
  if (noMemo) {
    const guide = nomemoBlocks({
      industry,
      kind,
      name,
      nameShort,
      mainKeyword,
      region,
      biz,
      place,
      cond,
      companion,
      bodyText: lines.join('\n'),
    })
    const sections = guide.sections || []
    const tail = 160 // 마무리 '좋은 점/아쉬운 점' + 총평 몫을 남겨 둔다
    const remaining = () => target - charsNoSpace(lines.join('\n')) - tail
    let next = 0
    for (; next < sections.length; next += 1) {
      if (remaining() <= 0) break
      const sec = sections[next]
      push(heading(sec.slot, sec.title))
      gap()
      paragraphs(sec.sentences).forEach((p) => {
        push(p)
        gap()
      })
    }
    // 넣지 못한 안내 문장은 뒤에서 분량이 모자랄 때 한 문장씩 쓴다.
    nomemoReserve = [...sections.slice(next).flatMap((sec) => sec.sentences), ...(guide.extra || [])]
  }

  /* ---------- ■ ✅ 좋은 점 1·2·3 / 아쉬운 점 1 (마무리 앞) ---------- */
  push(
    ...prosConsBlock({
      pros: prosOf({ analysis, kind, industry, facts, menuNames, biz, companion, weather: analysis.weather, noMemo, mainKeyword }),
      cons: consOf({ analysis, biz, parkingLine }),
    })
  )
  gap()

  /* ---------- ■ 💬 총평 ---------- */
  push(heading('review', `${nameShort} 총평`))
  gap()
  const closingParas = []
  // 소감이 없으면 '맛있게/달콤하게'처럼 느낀 점을 단정하지 않고, 한 일만 적는다.
  const neutralDay =
    industry === 'product'
      ? '처음 써 본 날이었어요'
      : kind.act === '다녀오고'
      ? '다녀온 날이었어요'
      : `${kind.act} 온 날이었어요`
  closingParas.push(
    `이번 ${keywordHasRegion || !region ? '' : `${region} `}${mainKeyword} ${nameShort} 방문은 ${noMemo ? neutralDay : kind.closingDay}`
  )
  if (analysis.buckets.past.length && analysis.buckets.game2.length) {
    closingParas.push('예전에 처음 왔을 때의 재미가 이번에도 그대로 남아 있었어요.')
  }
  if (analysis.hasIssue) {
    closingParas.push('아쉬웠던 부분도 있었지만, 다시 와도 좋겠다는 생각이 들었어요.')
  }
  const revisit = analysis.sentences.find((s) => s.tags.has('revisit'))
  closingParas.push(
    analysis.hasCrowd
      ? '다음에 다시 온다면 이번처럼 둘이서보다 여럿이 함께 와 보고 싶어요.'
      : revisit
      ? toVoice(revisit.text.replace(CONNECT, ''))
      : '다음에도 생각나면 한 번 더 들러야겠어요.'
  )
  closingParas.push(`${mainKeyword} 찾으신다면 ${nameShort}도 한번 살펴보셔도 좋을 것 같아요.`)
  if (noMemo) {
    // 소감이 없을 때 총평은 확인된 정보 위주로 한두 문장만 덧붙인다.
    const closing = nomemoClosing({ nameShort, mainKeyword, kind })
    if (!String(c.memo || '').trim()) {
      closingParas.push(closing[0])
    }
  }
  paragraphs(closingParas).forEach((p) => {
    push(p)
    gap()
  })

  /* ---------- 분량 채우기 (확인된 정보만) — 마무리 문단 뒤, 지도·사진 앞 ---------- */
  const needChars = () => target - charsNoSpace(lines.join('\n'))
  if (needChars() > 0 && !noMemo) {
    const already = new Set(lines.map((l) => l.trim()))
    const bodyText = lines.join(' ')
    // 이미 ✔ 블록·본문에서 다룬 이야기(주차·예약·영업시간)를 또 쓰지 않는다.
    const guideParas = []
    const topics = [
      [/주차/, /주차/],
      [/예약/, /예약/],
      [/영업\s*시간|휴무/, /영업\s*시간|휴무/],
    ]
    const guideLines = GUIDE_COMMON.filter((line) => {
      const topic = topics.find(([re]) => re.test(line))
      return !(topic && topic[1].test(bodyText))
    })
    for (let i = 0; i < guideLines.length; i += 2) {
      const para = paragraphs(guideLines.slice(i, i + 2))[0]
      if (para) guideParas.push(para)
    }
    const candidates = [
      ...infoParagraphs({ campaign, place, name, kind, mainKeyword, industry }),
      ...guideParas,
    ].filter((para) => para && !already.has(para.trim()))
    let headed = false
    let added = 0
    const maxAdd = noMemo ? 6 : 4
    for (const para of candidates) {
      if (needChars() <= 0 || added >= maxAdd) break
      if (!headed) {
        push(heading('check', noMemo ? '하나 더 챙기면 좋은 점' : '방문 전에 알면 좋은 점'))
        gap()
        headed = true
      }
      push(para)
      gap()
      added += 1
    }
  }

  /* ---------- 소감이 없을 때: 남은 안내 문장으로 목표 분량을 채운다 ---------- */
  if (noMemo && (nomemoReserve.length || GUIDE_COMMON.length)) {
    const already = new Set(lines.map((l) => l.trim()))
    let headed = false
    while (charsNoSpace(lines.join('\n')) < target && (nomemoReserve.length || GUIDE_COMMON.length)) {
      const line = nomemoReserve.length ? nomemoReserve.shift() : GUIDE_COMMON.shift()
      const para = line ? paragraphs([line])[0] : ''
      if (!para || already.has(para.trim())) continue
      already.add(para.trim())
      if (!headed) {
        push(heading('check', '하나 더 챙기면 좋은 점'))
        gap()
        headed = true
      }
      push(para)
      gap()
    }
  }

  /* ---------- 지도·사진·배너 ---------- */
  if (cond.needMap) {
    push(`[지도] 네이버 지도 ${name} 첨부`)
    gap()
  }
  push(`[사진] ${nameShort} 마무리 사진`)
  gap()

  // 조건 사진 장수를 채울 자리를 남긴다. (같은 자리는 다시 쓰지 않는다)
  const slotCount = lines.filter((l) => /^\[사진/.test(l)).length
  const remain = Math.max(0, (Number(cond.photoMin) || 0) - slotCount)
  if (remain > 0) {
    photoSlots(remain)
    gap()
  }
  if (cond.needBanner) {
    push('[배너] 디너의여왕 배너 코드복사 자리')
    gap()
  }

  /* ---------- 해시태그 ---------- */
  const tags = hashtagsOf({ campaign, region, kind, mainKeyword, autoKeywords, nameShort })

  /* ---------- 부가 산출물 ---------- */
  const receipt = buildReceipt({ companion, analysis, nameShort, kind })
  const clip = buildClip({ companion, analysis, nameShort, kind })
  const caption = buildCaption({ companion, analysis, nameShort, kind, tags })
  const thread = buildThread({ companion, analysis, nameShort, kind })

  const body = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()

  // 말툼·소제목 개수 칩 반영 — 소제목 개수를 고르면 넘치는 소제목 표시만 벖기고,
  // 말툼을 고르면(담백한 ~다체·전문가 톤 등) 끝맺을만 바꿔 준다. (기본은 원문 그대로)
  const styledBody = applyVoiceStyle(applyHeadingCount(body, headingCountValue(c)), c.tone?.voice)

  /* ---------- 안내 ---------- */
  const tips = [
    `첫 사진은 ${building ? `${building} 건물 외관` : kind.photos[0]} — 썸네일로 쓰면 좋아요.`,
    cond.needVideo ? '동영상은 도입 직후, 시작 장면에 넣어 주세요.' : '동영상 조건은 안내문에 없어요.',
    cond.needMap ? '네이버 지도는 글 아래 [지도] 자리에 넣고, 위치 추가는 모바일 앱에서 해 주세요.' : '지도 조건은 안내문에 없어요.',
    cond.needBanner ? '배너는 사진이 아니라 코드복사 주소를 앱의 링크 기능으로 붙여넣어 주세요.' : '',
    '사람 얼굴이 나온 사진은 모자이크해 주세요.',
  ]
    .filter(Boolean)
    .map((t, i) => `${i + 1}. ${t}`)

  const postCheck = [
    `마감일 ${pick(cond.deadline, '안내문 확인')} · 제공 내역 ${pick(cond.provide, '안내문 확인')}`,
    `사진 ${cond.photoMin || '[확인 필요]'}장 이상 · ${target.toLocaleString('ko-KR')}자 목표 · 공정위 문구 넣기 · 필수 해시태그 그대로`,
    `제목은 공백 포함 ${title.length}자(25자 이내) · 특수문자 없이`,
  ].join('\n')

  return {
    title,
    titleCandidates,
    body: styledBody,
    hashtags: tags,
    receipt,
    clip,
    caption,
    thread,
    tips: tips.join('\n'),
    postCheck,
    needs: missingFields(campaign),
    short: analysis.sentences.length < 3,
    length,
    target,
  }
}

// 초안과 함께 나온 부가 산출물(영수증·클립·인스타·스레드·확인 필요)을 캠페인 extras 로 옮긴다.
export function quickExtras(q) {
  if (!q) return {}
  return {
    tips: q.tips || '',
    postCheck: q.postCheck || '',
    receipt: q.receipt || '',
    clip: q.clip || '',
    caption: q.caption || '',
    thread: q.thread || '',
    checkList: (q.needs || []).join('\n'),
  }
}

/* ------------------------------------------------------------------ */
/* 9. 채우기·부가 산출물                                                */
/* ------------------------------------------------------------------ */

export function charsNoSpace(text) {
  return String(text || '')
    .replace(/^\[(사진|동영상|지도|배너)[^\]]*\]\s*.*$/gm, '')
    .replace(/^\s*■\s*\d*\.?[^\n]*$/gm, '')
    .replace(/^- .*$/gm, '')
    .replace(/\s/g, '').length
}

// 확인된 정보로만 분량을 채운다. 지어낸 이야기는 넣지 않는다.
function infoParagraphs({ campaign, place, name, kind, mainKeyword, only = '', industry = '' }) {
  const biz = campaign.business || {}
  const out = []
  const first = []
  if (biz.hours) first.push(`영업시간은 ${biz.hours}예요. 방문 전에 한 번 더 확인하시면 좋아요.`)
  if (biz.holiday) first.push(`휴무는 ${biz.holiday}이에요.`)
  if (first.length) out.push(paragraphs(first)[0])
  if (only === 'info') {
    if (biz.parking) out.push(`주차는 ${biz.parking}${josa(biz.parking, '이라고', '라고')} 안내되어 있어요.`)
    if (biz.menus) out.push(`${priceLabel(kind, industry)} ${biz.menus}${josa(biz.menus, '으로', '로')} 안내되어 있어요.`)
    return out.filter(Boolean)
  }

  if (biz.parking) {
    out.push(
      paragraphs([`주차는 ${biz.parking}${josa(biz.parking, '이라고', '라고')} 안내되어 있어요. 차로 오신다면 도착 전에 한 번 더 확인해 주세요.`])[0]
    )
  }
  if (biz.menus) {
    const items = menuItems({ campaign, menusText: biz.menus })
    out.push(
      paragraphs([
        items.length
          ? `${priceLabel(kind, industry)} ${items.slice(0, 3).join(', ')} 등이 있어요. 자세한 금액은 현장에서 한 번 더 확인해 주세요.`
          : '가격은 방문 전에 매장 안내로 한 번 더 확인해 주세요.',
      ])[0]
    )
  }
  out.push(paragraphs([kind.guide])[0])
  if (place?.conveniences?.length) {
    out.push(paragraphs([`이용 가능한 항목은 ${place.conveniences.join('·')}이에요. 필요한 게 있으면 방문 전에 한 번 문의해 보세요.`])[0])
  }
  const biz2 = campaign.business || {}
  if (biz2.phone) {
    out.push(
      paragraphs([
        `예약이나 문의는 ${biz2.phone}${josa(biz2.phone, '으로', '로')} 하시면 돼요. 방문 전에 몇 시가 한산한지, 주차가 되는지 물어보시면 좋아요. 전화 한 통이면 대부분 해결돼요.`,
      ])[0]
    )
  }
  return out.filter(Boolean)
}

export function hashtagsOf({ campaign, region, kind, mainKeyword, autoKeywords, nameShort }) {
  const cond = campaign.conditions || {}
  // 캐프인이 필수 해시태그를 줬으면 한 글자도 바꾸지 않는다.
  const mandatory = Array.from(new Set(cond.hashtags || [])).filter(Boolean)
  const biz = campaign.business || {}
  const place = campaign.placeInfo || null
  const menu = menuItems({ place, menusText: biz.menus })[0] || ''
  // 3층 구조: 지역+업종 / 지역+메뉴 / 상황(데이트·모임·주차·실내)
  const layers = hashtagLayers({
    region,
    dong: dongOf(biz.address || place?.address || ''),
    keyword: mainKeyword,
    nameShort,
    kindLabel: kind.label,
    menu,
    companion: companionWord(campaign.memo),
    parking: biz.parking || place?.parking || '',
    conveniences: [...(place?.conveniences || []), ...(place?.payment || [])],
    indoor: kind.indoor,
  })
  const keywords = autoKeywords.map((k) => `#${k.replace(/\s+/g, '')}`)
  const all = Array.from(new Set([...mandatory, ...layers, ...keywords]))
  // '#데이트'와 '#포항데이트'처럼 짧은 태그가 긴 태그에 들어 있으면 긴 것만 남긴다.
  const isDup = (tag) => {
    const body = tag.replace('#', '')
    return all.some((other) => other !== tag && other.length > tag.length && other.replace('#', '').endsWith(body))
  }
  const pruned = all.filter((tag) => !isDup(tag))
  // 그래도 8개가 안 되면 겹쳤던 태그를 뒤에서부터 채운다. (태그는 8~12개)
  if (pruned.length < 8) {
    all.filter(isDup).forEach((tag) => {
      if (pruned.length < 8 && !pruned.includes(tag)) pruned.push(tag)
    })
  }
  return hashtagText(pruned, 12)
}

function buildReceipt({ companion, analysis, nameShort, kind }) {
  const who = companion ? `${companion}와 함께 ` : ''
  const lines = []
  lines.push(`${who}${nameShort}에 다녀왔어요.`)
  if (analysis.buckets.game1.length) lines.push('처음엔 둘이서 1대1로 진행했는데 생각보다 훨씬 재미있었네요.')
  if (analysis.buckets.game2.length) {
    lines.push(
      analysis.score
        ? `두 번째 게임은 팀전으로 해서 ${analysis.score}점 차이로 이겼어요.`
        : '두 번째 게임은 팀을 나눠서 했어요.'
    )
  }
  if (analysis.buckets.issue.length) lines.push('게임 장비만 조금만 점검해 주시면 더 좋을 것 같아요.')
  lines.push('다음에는 사람을 더 모아서 다시 가 보고 싶어요.')
  return lines.join(' ')
}

function buildClip({ companion, analysis, nameShort, kind }) {
  const out = []
  const first = analysis.buckets.game1.length ? `1대1 ${kind.unit}` : kind.unit
  out.push(companion ? `${companion}랑 ${first} 도전!` : `${nameShort} ${first} 도전!`)
  if (analysis.buckets.game1.some((s) => s.tags.has('fear'))) out.push('어두운 곳에서 갑자기 나타나면 진짜 무서워요')
  else if (analysis.sentences.some((s) => s.tags.has('taste'))) out.push('첫 한 입에서 바로 느껴지는 그 맛')
  else out.push(`${nameShort}에서 직접 겪은 장면`)
  if (analysis.score) out.push(`다음 판은 팀전! ${analysis.score}점 차이 승리`)
  else out.push('다음에 또 오고 싶은 곳')
  return out.map((t, i) => `${i + 1}. ${t}`).join('\n')
}

function buildCaption({ companion, analysis, nameShort, kind, tags }) {
  const lines = []
  lines.push(companion ? `[협찬] ${companion}랑 ${nameShort} 다녀왔어요!` : `[협찬] ${nameShort} 다녀왔어요!`)
  if (analysis.buckets.game1.some((s) => s.tags.has('fear'))) lines.push('어두운 곳에서 갑자기 마주치면 심장 철렁!')
  if (analysis.score) lines.push(`팀전에서는 ${analysis.score}점 차이로 이겼어요`)
  lines.push('다음에는 사람 많이 모아서 다시 도전하고 싶네요.')
  const tagLine = tags.split(' ').slice(0, 6).join(' ')
  return `${lines.join('\n')}\n\n${tagLine}`
}

function buildThread({ companion, analysis, nameShort, kind }) {
  const parts = []
  parts.push(
    companion
      ? `${companion}랑 ${nameShort}에서 ${kind.unit}을 했는데 생각보다 훨씬 재미있었어요.`
      : `${nameShort}에서 ${kind.unit}을 하고 왔어요.`
  )
  if (analysis.buckets.game1.some((s) => s.tags.has('fear'))) {
    parts.push('어두운 곳에서 갑자기 나타나니까 진짜 무섭더라고요.')
  }
  if (analysis.score) parts.push(`두 번째 판은 팀전으로 했는데 ${analysis.score}점 차이 승리!`)
  parts.push('다음에는 사람 많이 모아서 제대로 해보고 싶어요.')
  return parts.join(' ')
}
