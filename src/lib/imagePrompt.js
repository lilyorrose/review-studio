// 가게·학원 홍보 모드의 '[선택] 소제목별 AI 그림 프롬프트 뽑기'.
// 완성된 홍보 글의 소제목(■ …)마다 ChatGPT·Gemini 그림 생성에 바로 붙여넣을
// 자연스러운 한국어 이미지 프롬프트를 만든다. (체험단 리뷰 모드는 실제 사진을 쓰므로 기본 숨김)
import { industryLabel } from './templates.js'
import { isEduCampaign } from './promo.js'

export const IMAGE_RATIOS = [
  { id: '1:1', label: '1:1', desc: '정사각 · 피드·대표 썸네일' },
  { id: '3:4', label: '3:4', desc: '세로 · 블로그 대표사진' },
  { id: '16:9', label: '16:9', desc: '가로 · 배너·썸네일' },
]

export const DEFAULT_RATIO = '1:1'

export const RATIO_PHRASE = {
  '1:1': '정사각형(1:1) 구도',
  '3:4': '세로형(3:4) 구도',
  '16:9': '가로형(16:9) 구도',
}

// 같은 사람·같은 장소 유지 — 여러 장을 이어 만들 때 인물·공간이 바뀌지 않게 붙이는 문장
export const KEEP_SAME_LINE =
  '같은 사람·같은 장소 유지: 앞서 만든 이미지와 같은 인물(얼굴·머리·옷), 같은 공간, 같은 조명과 색감으로 이어지게.'

export const ratioPhrase = (id) => RATIO_PHRASE[id] || RATIO_PHRASE[DEFAULT_RATIO]

const HEAD_RE = /^\s*■\s+/

/** 본문에서 소제목만 뽑는다 — '■' 표시·이모지·번호를 떼고 글자만 */
export function headingsOfDraft(body) {
  return String(body || '')
    .split('\n')
    .filter((l) => HEAD_RE.test(l))
    .map((l) =>
      l
        .replace(HEAD_RE, '')
        .replace(/^\d+\.\s*/, '')
        .replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '')
        .trim()
    )
    .filter(Boolean)
}

// 홍보 글 성격에 맞는 분위기
const KIND_MOOD = {
  story: '차분하고 따뜻한 기록 사진 분위기',
  recruit: '밝고 활기찬, 새 시작을 알리는 분위기',
  notice: '깔끔하고 정돈된 안내 사진 분위기',
  tip: '차분하고 신뢰감 있는 설명 사진 분위기',
}

// 업종에 맞는 공간·소재
const INDUSTRY_SCENE = {
  edu: '자연광이 드는 밝은 학원 교실과 깔끔한 교재',
  food: '따뜻한 자연광이 드는 깔끔한 식당 인테리어',
  beauty: '은은한 조명의 깨끗한 뷰티샵 공간',
  shop: '아늑하고 정돈된 매장 진열 공간',
  party: '부드러운 조명의 넓은 공간',
  product: '깔끔한 배경의 제품 사진 세팅',
}

const regionOf = (campaign) => {
  const addr = String(campaign?.business?.address || campaign?.conditions?.place || '')
  return (addr.match(/(포항|경주|대구|부산|울산|서울|경산|영천|구미|안동|김천|창원|전주|광주|대전|인천|수원)/) || [''])[0]
}

/** 소제목 하나 → 장면 설명 (한국어) */
function sceneFor(heading, campaign, index = 0) {
  const edu = isEduCampaign(campaign)
  const subject = edu ? '학생과 선생님' : '손님과 사장님'
  const name = String(campaign?.business?.name || campaign?.name || '').trim()
  const h = String(heading || '')
  if (index === 0 || (name && h.includes(name))) {
    return `${name ? `${name} ` : ''}외관과 간판, 입구가 보이는 낮 풍경`
  }
  if (/(위치|오시는|주소|찾아오|문의)/.test(h)) {
    return `${name ? `${name} ` : ''}외관과 간판, 입구가 보이는 낮 풍경`
  }
  if (/(이용 안내|수업 안내|상담|FAQ|자주 묻는|질문)/.test(h)) {
    return `${edu ? '상담 데스크와 교실 안내판' : '매장 안내 표지와 메뉴·가격 안내판'}을 차분히 보여 주는 장면`
  }
  if (/(메뉴|가격|수업·교재|수강료|상품|시술)/.test(h)) {
    return `${edu ? '교재와 학습지가 정리된 책상' : '대표 메뉴와 가격표가 보이는 테이블 세팅'}`
  }
  if (/(추천|이런 분)/.test(h)) {
    return `${edu ? '수업을 마치고 웃으며 인사하는 학생과 선생님' : '매장을 찾은 손님이 편안하게 머무는 모습'}`
  }
  if (/(마무리|총평|소감)/.test(h)) {
    return `${name ? `${name} ` : ''}${edu ? '간판 앞을 지나가는 학생들' : '매장 앞 거리 풍경'}`
  }
  if (/(오늘|수업|매장|시술|작업|이야기|이번 주|새로 시작|알아두|꿀팁)/.test(h)) {
    return edu
      ? `밝은 교실에서 ${subject}이 함께 수업에 집중하는 자연스러운 장면`
      : `매장 안에서 ${subject}이 따뜻하게 맞이하며 이야기 나누는 자연스러운 장면`
  }
  return `${h} 내용을 담은 ${edu ? '학원' : '가게'} 사진 장면`
}

/**
 * 소제목별 AI 그림 프롬프트를 만든다.
 * @returns [{ index, heading, prompt }]
 */
export function buildImagePrompts(campaign, { ratio = DEFAULT_RATIO, keepSame = true } = {}) {
  const c = campaign || {}
  const headingList = headingsOfDraft(c.draft?.body)
  const edu = isEduCampaign(c)
  const name = String(c.business?.name || c.name || '').trim()
  const kind = c.promo?.kind || 'story'
  const mood = KIND_MOOD[kind] || KIND_MOOD.story
  const scene = INDUSTRY_SCENE[c.industry] || INDUSTRY_SCENE.shop
  const region = regionOf(c)
  const keyword = (c.conditions?.keywords || [])[0] || ''
  const rPhrase = ratioPhrase(ratio)

  return headingList.map((heading, i) => {
    const lines = [
      `한국 블로그용 사진처럼 자연스러운 실사 이미지를 만들어 줘.`,
      `- 장면: ${sceneFor(heading, c, i)}`,
      `- 분위기: ${mood}. ${scene}.`,
      `- 업종: ${edu ? '학원·교습소' : industryLabel(c.industry)}${region ? ` · 지역: ${region}` : ''}${name ? ` · 상호: ${name}` : ''}${keyword ? ` · 키워드: ${keyword}` : ''}`,
      `- 구도: ${rPhrase}. 사진처럼 사실적인 질감, 자연스러운 실내 조명, 과한 필터 없이.`,
      `- 소제목 "${heading}"에 어울리는 한 장면.`,
      `- 글자·로고·워터마크는 넣지 마. 얼굴이 나오면 자연스럽게, 과장된 표정은 피해.`,
    ]
    if (keepSame) lines.push(`- ${KEEP_SAME_LINE}`)
    return { index: i, heading, prompt: lines.join('\n') }
  })
}

/** 목록 전체를 한 번에 복사할 때 쓰는 글 */
export function imagePromptsText(list) {
  return (list || [])
    .map((item, i) => `[${i + 1}. ${item.heading}]\n${item.prompt}`)
    .join('\n\n')
}
