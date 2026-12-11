// 규제 업종 금지 표현·허위 체험담 — 발행 전 1차 필터.
//
// 왜 필요한가: 체험단에는 두피·탈모, 피부과·시술, 화장품, 건강기능식품이 섞인다.
// "탈모 치료", "여드름 개선", "부작용 없음" 같은 문장은 사장님 가게가 행정처분을 받는 문장이고,
// 글을 쓴 블로그도 같이 위험해진다. AI 원고는 그런 문장을 아주 그럴듯하게 지어낸다.
//
// 원고AI_라이트 core/compliance.py(작성자 입장 + 규제 업종 3종)를 옮기고, 두피·탈모와 뷰티를 더했다.
// 법률 판정이 아니라 '흔한 위반 유형을 거르는 1차 필터'다 — 최종 확인은 사람이 한다.
// 지적은 문장 인용만 하고 글을 자동으로 지우지 않는다.

/** @type {Record<string, {detect: RegExp, note: string, ban: {re: RegExp, label: string}[]}>} */
export const REGULATED = {
  '두피·탈모': {
    detect: /(탈모|두피|모발|모근|헤어라인|가르마|정수리|비듬|지루성|샴푸|육모|발모|비오틴|맥주효모|맥주효모샴푸)/,
    note: '탈모·두피 제품·시술은 의약품 효능(치료·발모·재생)을 쓸 수 없어요. 사장님 매장이 행정처분을 받을 수 있는 표현이에요.',
    ban: [
      { re: /치료/, label: '치료' },
      { re: /완치/, label: '완치' },
      { re: /발모|육모/, label: '발모·육모' },
      { re: /재생/, label: '재생' },
      { re: /탈모\s*(?:방지|예방|치유)/, label: '탈모 방지·예방' },
      { re: /탈모\S{0,8}(?:멈췄|멈춤|개선|사라|치유)/, label: '탈모가 멈췄다·개선됐다' },
      { re: /(?:머리카락|모발|머리).{0,8}(?:났|자랐|새로\s*나|굵어|빠지지\s*않)/, label: '머리카락이 났다·덜 빠진다' },
      { re: /(?:개선|효과)(?:됐|되었|되|봤|느꼈)/, label: '개선·효과를 느꼈다' },
      { re: /부작용\s*(?:이\s*)?(?:없|제로)/, label: '부작용 없음' },
      { re: /약\s*대신|병원\s*(?:에\s*)?안\s*가도|처방\s*없이/, label: '약·병원 대체' },
      { re: /100\s*%|무조건|확실히\s*(?:낫|좋아)/, label: '100%·단정' },
    ],
  },
  '피부·화장품': {
    detect: /(화장품|세럼|앰플|크림|토너|선크림|클렌징|마스크팩|코스메틱|여드름|기미|잡티|모공|아토피|수분크림|피부과|에스테틱)/,
    note: '화장품은 의약품으로 오인되는 효능(치료·재생·여드름 개선)을 쓸 수 없어요(화장품법).',
    ban: [
      { re: /치료/, label: '치료' },
      { re: /아토피/, label: '아토피' },
      { re: /여드름\s*(?:치료|개선|없어|사라)/, label: '여드름 치료·개선' },
      { re: /기미\s*(?:제거|개선)/, label: '기미 제거' },
      { re: /재생|세포\s*재생/, label: '재생' },
      { re: /(?:피부|트러블)\s*(?:재생|치유)/, label: '피부 재생·치유' },
      { re: /염증|항균|살균/, label: '염증·항균·살균' },
      { re: /피부과\s*(?:에\s*)?안\s*가도/, label: '피부과 대체' },
    ],
  },
  '의료·시술': {
    detect: /(피부과|의원|한의원|치과|성형외과|정형외과|클리닉|시술|수술|필러|보톡스|리프팅|레이저|탈모치료)/,
    note: '의료광고는 치료 효과 보장·전후 비교·환자 치료 후기를 쓸 수 없어요(의료법 제56조).',
    ban: [
      { re: /완치/, label: '완치' },
      { re: /100\s*%/, label: '100%' },
      { re: /부작용\s*(?:이\s*)?(?:없|제로)/, label: '부작용 없음' },
      { re: /전후\s*비교|비포\s*애프터|비포애프터/, label: '전후 비교' },
      { re: /통증이\s*사라/, label: '통증이 사라졌다' },
      { re: /확실히\s*(?:낫|좋아)/, label: '확실히 나았다' },
      { re: /최고의\s*병원|유일한/, label: '최고·유일 단정' },
      { re: /재발\s*(?:없|안\s*해)/, label: '재발 없음' },
    ],
  },
  건강기능식품: {
    detect: /(영양제|건강기능식품|유산균|프로바이오틱|비타민|오메가|홍삼|루테인|콜라겐|밀크씨슬|다이어트\s*보조|체지방|위\s*건강|장\s*건강|면역)/,
    note: '건강기능식품은 질병 치료·개선 표현과 체험담으로 효능을 암시하는 문장이 금지예요(식품표시광고법).',
    ban: [
      { re: /치료|완치/, label: '치료·완치' },
      { re: /(?:개선|완화|해소|정상화)(?:됐|되었|되|했|된)/, label: '개선·완화·해소' },
      { re: /사라(?:졌|지|진)|없어(?:졌|지)|나아졌|좋아졌|편해졌/, label: '증상이 사라졌다·좋아졌다' },
      { re: /부작용\s*(?:이\s*)?(?:없|제로)/, label: '부작용 없음' },
      { re: /약\s*대신|약을\s*끊|병용|제균/, label: '약 대체·병용' },
      { re: /위염|궤양|역류성|헬리코박터|질환|당뇨|고혈압|암\s*예방/, label: '질병명' },
      { re: /효과를\s*(?:봤|느꼈)|체감/, label: '효과 체감' },
    ],
  },
  '뷰티·미용': {
    detect: /(미용실|헤어샵|네일|왁싱|속눈썹|반영구|눈썹문신|피부관리|경락|체형관리|두피관리|헤드스파)/,
    note: '미용·피부관리 서비스는 의학적 효능(치료·재생·부작용 없음)을 단정할 수 없어요.',
    ban: [
      { re: /치료/, label: '치료' },
      { re: /재생/, label: '재생' },
      { re: /부작용\s*(?:이\s*)?(?:없|제로)/, label: '부작용 없음' },
      { re: /100\s*%/, label: '100%' },
      { re: /의학적|의사가?\s*인정/, label: '의학적 효능' },
      { re: /피부과\s*(?:에\s*)?안\s*가도/, label: '피부과 대체' },
    ],
  },
}

// 식약처 인정 기능성 문구 형태("~에 도움을 줄 수 있음")는 규제 단어 검사에서 뺀다.
const OFFICIAL_CLAIM = /도움을\s*줄\s*수\s*있/

// 메모 없이 쓴 1인칭 체험담 (원고AI_라이트 core/compliance.py FIRST_PERSON_EXP 이식)
const FIRST_PERSON =
  /(먹어\s*(?:봤|보니)|복용\s*(?:해\s*보|하면서|하니|한\s*지|후)|써\s*(?:봤|보니)|사용해\s*(?:봤|보니)|발라\s*(?:봤|보니)|받아\s*(?:봤|보니)|다녀\s*(?:왔|와\s*봤)|시술\s*받|관리\s*받|\d+\s*(?:주|개월|달)\s*(?:차|째|동안|간)|제가\s*(?:직접\s*)?(?:써|발라|먹|받|가|다녀))/

// 체감 변화 묶음 — 원고의 변화 표현과 메모의 표현이 같은 묶음이면 실제 경험으로 본다.
// (예: 원고 "머리카락이 났어요" ↔ 메모 "머리카락이 난 것 같아요")
const EFFECT_GROUPS = [
  { inPost: /(났|자랐|새로\s*나|굵어|윤기)/, inMemo: /(났|난|나(?![가-힣])|자랐|자란|굵|윤기|새로)/ },
  { inPost: /(빠지지|덜\s*빠|빠졌)/, inMemo: /(빠지|빠져|덜)/ },
  { inPost: /(개선|좋아졌|나아졌|편해졌|정상화)/, inMemo: /(개선|좋아|나아|편해|정상)/ },
  { inPost: /(사라|없어졌|가라앉)/, inMemo: /(사라|없어|가라앉)/ },
  { inPost: /(매끈|촉촉|탄력|붉|진정|흉터|모공|각질|재생)/, inMemo: /(매끈|촉촉|탄력|붉|가라앉|진정|흉터|모공|각질|재생)/ },
  { inPost: /(변했|달라졌|체감|효과|차이)/, inMemo: /(변했|변한|달라|체감|효과|차이)/ },
]

const groundedInMemo = (memo, sentence) =>
  Boolean(memo) && EFFECT_GROUPS.some((g) => g.inPost.test(sentence) && g.inMemo.test(memo))

const SENT_SPLIT = /(?<=[.!?。])\s+|\n+/
const SLOT_LINE = /^\s*\[(사진|지도|배너|동영상|영상|GIF)/

const sentencesOf = (text) =>
  String(text || '')
    .split(SENT_SPLIT)
    .map((s) => s.trim())
    .filter(Boolean)

const norm = (s) => String(s || '').replace(/\s+/g, '')

/** 업종·상호·제공 내역·키워드·메모·원고에서 규제 업종을 찾는다. */
export function detectRegulated({ industry = '', business = {}, conditions = {}, memo = '', title = '', body = '' } = {}) {
  const text = [
    industry === 'beauty' ? '뷰티 피부관리' : '',
    business?.name,
    conditions?.provide,
    conditions?.intro,
    (conditions?.keywords || []).join(' '),
    memo,
    title,
    body,
  ]
    .filter(Boolean)
    .join(' ')
  return Object.entries(REGULATED)
    .filter(([, rule]) => rule.detect.test(text))
    .map(([name]) => name)
}

/**
 * 발행 전 규제 검수.
 * @returns {{categories: string[], issues: {quote: string, category: string, label: string, why: string}[], firstPerson: {quote: string, why: string}[]}}
 */
export function regulatedIssues({ industry = '', business = {}, conditions = {}, memo = '', title = '', body = '', hashtags = '' } = {}) {
  const categories = detectRegulated({ industry, business, conditions, memo, title, body })
  const issues = []
  const byKey = new Map()
  if (categories.length) {
    for (const line of String(body || '').split('\n')) {
      if (!line.trim() || SLOT_LINE.test(line)) continue
      for (const sentence of sentencesOf(line)) {
        if (sentence.length < 4) continue
        if (OFFICIAL_CLAIM.test(sentence)) continue
        // 한 문장에 여러 위반이 섞이면(부작용 없음 + 전후 비교) 한 카드에 모아 보여 준다.
        const labels = []
        const cats = []
        for (const category of categories) {
          for (const rule of REGULATED[category].ban) {
            if (!rule.re.test(sentence)) continue
            if (!labels.includes(rule.label)) labels.push(rule.label)
            if (!cats.includes(category)) cats.push(category)
          }
        }
        if (!labels.length) continue
        const key = norm(sentence)
        if (byKey.has(key)) continue
        const issue = { quote: sentence, labels, categories: cats }
        byKey.set(key, issue)
        issues.push(issue)
      }
    }
  }

  // 메모에 없는 1인칭 체험담 — 규제 업종에서 특히 위험하다.
  const firstPerson = []
  if (categories.length) {
    const memoText = norm(memo)
    for (const sentence of sentencesOf(`${title}\n${body}\n${hashtags}`)) {
      if (SLOT_LINE.test(sentence) || OFFICIAL_CLAIM.test(sentence)) continue
      if (!FIRST_PERSON.test(sentence)) continue
      if (!EFFECT_GROUPS.some((g) => g.inPost.test(sentence))) continue
      // 메모에 같은 체감 변화가 있으면 실제 경험으로 본다.
      if (groundedInMemo(memo, sentence)) continue
      firstPerson.push({
        quote: sentence,
        why: '방문 메모에 없는 1인칭 체험담이에요. 규제 업종에서는 체험담으로 효능을 보이는 것도 광고 위반이 될 수 있어요.',
      })
    }
  }

  return {
    categories,
    issues: issues.slice(0, 12).map((i) => ({
      quote: i.quote,
      labels: i.labels,
      label: i.labels.join(' · '),
      categories: i.categories,
      category: i.categories.join('·'),
      why: i.categories.map((c) => REGULATED[c].note).join(' '),
    })),
    firstPerson: firstPerson.slice(0, 8),
  }
}

/** 규제 업종 안내 문구(검수 카드 아래에 붙인다) */
export const regulatedNote = (categories = []) =>
  categories.map((c) => REGULATED[c]?.note).filter(Boolean).join(' ')
