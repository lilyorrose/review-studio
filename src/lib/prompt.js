import { industryLabel, industryPhotoTemplate } from './templates.js'

const line = (v) => (v && String(v).trim() ? String(v).trim() : '[확인 필요]')
const yn = (v) => (v === true ? '필요' : v === false ? '해당 없음' : '[확인 필요]')

export function buildPrompt({ campaign, settings, voice }) {
  const c = campaign
  const cond = c.conditions || {}
  const biz = c.business || {}
  const tone = c.tone || {}
  const bundle = c.outputScope === 'bundle'
  const template = industryPhotoTemplate(c.industry)

  const keywordLine = cond.keywords?.length
    ? cond.keywords.join(', ')
    : '[확인 필요] — 안내문에서 필수 키워드를 찾지 못했습니다'

  const hashtagLine = cond.hashtags?.length
    ? cond.hashtags.join(' ')
    : '[확인 필요]'

  const parts = []
  const noMemo = !(c.memo && String(c.memo).trim())
  const targetChars = Math.max(Number(cond.minChars) || 0, 1300)

  parts.push(
    `너는 네이버 블로그 체험단 글을 함께 쓰는 도우미다. 아래 캠페인 조건과 내가 실제로 겪은 일만 근거로 초안을 써 줘.`
  )

  parts.push(
    [
      `## 절대 규칙`,
      `1. 캠페인 안내문과 내 방문 메모가 가장 믿을 만한 근거다. 안내문 → 메모 → 일반 상식 순서로만 쓴다.`,
      `2. 확인되지 않은 가격·영업시간·주차·주소·전화번호·메뉴 이름은 절대 지어내지 말고 [확인 필요]로 표시한다. 숫자를 그럴듯하게 채우지 않는다.`,
      noMemo
        ? `3. 방문은 실제로 했지만 메모는 아직 없다. 구체적인 경험 문장은 아래 '후기 모드' 규칙대로 쓰고, 근거 없는 구체 사실에는 문장 끝에 ' (확인)'을 붙인다.`
        : `3. 내가 겪지 않은 일을 만들지 않는다. 메모에 없는 감동·에피소드는 쓰지 않는다.`,
      `4. 결과물은 '초안'이다. AI 리뷰 금지 캠페인이므로, 내가 말투를 다듬고 직접 찍은 사진으로 올린다는 전제로 쓴다.`,
      `5. 필수 해시태그는 한 글자도 바꾸지 않고 그대로 쓴다.`,
      `6. 과장·최상급 표현(최고, 1위, 최저가, 보장)과 AI 상투구(완벽한, 다채로운, 결론적으로, ~어떨까요)를 쓰지 않는다.`,
    ].join('\n')
  )

  parts.push(
    [
      `## 캠페인 조건`,
      `- 업체명: ${line(biz.name || c.name)}`,
      `- 업종: ${industryLabel(c.industry)}`,
      `- 제공 내역: ${line(cond.provide)}`,
      `- 체험 기간: ${line(cond.visitWindow)}`,
      `- 마감일: ${line(cond.deadline)}`,
      `- 방문 주소: ${line(cond.place || biz.address)}`,
      `- 필수 키워드(그대로 사용): ${keywordLine}`,
      `- 최소 글자 수: 공백 제외 ${targetChars}자 이상 (안내문 기준 ${cond.minChars || '미확인'}자, 넉넉히 ${targetChars}자 이상으로)`,
      `- 사진: ${cond.photoMin ? `${cond.photoMin}장 이상` : '[확인 필요]'}`,
      `- 동영상/GIF: ${yn(cond.needVideo)}`,
      `- 네이버 지도: ${yn(cond.needMap)}`,
      `- 공정위 제공 문구: ${yn(cond.needFairTrade)}`,
      `- 영수증 리뷰: ${yn(cond.needReceipt)}`,
      `- 필수 해시태그: ${hashtagLine}`,
      `- 주의사항: ${
        cond.aiBanned && !/AI/i.test(String(cond.cautions || '')) ? 'AI 리뷰 금지(비용 청구) · ' : ''
      }${line(cond.cautions)}`,
    ].join('\n')
  )

  parts.push(
    [
      `## 업체 기본 정보 (확인된 값만)`,
      `- 상호: ${line(biz.name)}`,
      `- 주소: ${line(biz.address)}`,
      `- 전화: ${line(biz.phone)}`,
      `- 영업시간: ${line(biz.hours)}`,
      `- 주차: ${line(biz.parking)}`,
      `확인되지 않은 값은 본문에서 [확인 필요]로 남기고, "방문 전에 한 번 더 확인하세요" 문장으로 안내해 줘.`,
    ].join('\n')
  )

  if (noMemo) {
    parts.push(
      `## 내 방문 메모\n(아직 없음) 아래 '후기 모드' 규칙대로 레퍼런스의 흐름을 뼈대로 체험담을 써 줘.`
    )
  } else {
    parts.push(
      `## 내 방문 메모 (사실 근거)\n${line(
        c.memo
      )}\n\n메모에 있는 경험만 살려서 구체적으로 써 줘. 메모에 없는 내용은 보태지 마.`
    )
  }

  if (c.references && String(c.references).trim()) {
    parts.push(
      `## 레퍼런스 (같은 키워드로 노출 중인 다른 블로그 글)\n아래 글의 소제목 흐름, 다루는 정보 항목, 글의 분량감만 참고해. 문장·표현·경험담은 절대 그대로 쓰거나 비슷하게 바꿔 쓰지 마. 그 글에만 있는 가격·시간 같은 숫자는 확인되기 전까지 [확인 필요]로 둬. 다만 시설·구성 같은 정보(예: 보드게임, 블루투스 마이크, 냉장고, 배달 가능 등)는 '다른 후기에서는 ~가 있다고 소개돼요. 방문할 때 직접 확인해 볼게요'처럼 출처를 밝히고 약하게 써서 글에 활용해. "확인되지 않았어요" 같은 설명 문장을 반복해서 글을 채우지 마.\n"""\n${String(
        c.references
      )
        .trim()
        .slice(0, 4500)}\n"""`
    )
  }

  if (voice?.samples && voice.samples.trim()) {
    parts.push(
      `## 내가 쓴 지난 글 (말투 참고용)\n아래 글의 말투·문장 길이·리듬을 참고해. 내용은 절대 가져오지 마.\n"""\n${voice.samples.trim().slice(
        0,
        4000
      )}\n"""`
    )
  }

  parts.push(
    [
      `## 문체`,
      `- ${tone.speech === 'plain' ? '반말체가 아니라, 읽기 편한 구어체' : '존댓말 구어체 (~했어요 / ~더라고요 / ~였어요)'}`,
      `- 줄바꿈: ${
        tone.lineMode === 'short'
          ? '모바일 짧은 줄형 — 한 문장을 2~3어절 단위로 끊어 줄바꿈'
          : '문장형 — 문장 단위로 한 줄씩'
      }`,
      tone.soften
        ? `- 단정 표현은 추측으로 완화 ("확실히" 대신 "~인 것 같아요", "들었어요" 대신 "그렇다고 해요")`
        : `- 단정 표현도 자연스러운 선에서 사용 가능`,
      `- 이모지는 꼭 필요한 곳(📍⏰)만, 남발하지 않는다`,
      `- 음슴체·음성체·번역투를 쓰지 않고 표준어 구어체로 쓴다`,
    ].join('\n')
  )

  parts.push(
    [
      `## 사진 구성 (${industryLabel(c.industry)} 기본 순서, ${template.length}컷)`,
      template.map((t, i) => `${i + 1}. ${t}`).join(' / '),
      `본문에는 사진이 들어갈 자리를 [사진] 설명 형태로 남겨 줘. 예: [사진] 가게 외관과 간판`,
      cond.needMap ? `지도가 들어갈 자리는 [지도] 네이버 지도 첨부 형태로 남겨 줘.` : ``,
    ]
      .filter(Boolean)
      .join('\n')
  )

  parts.push(
    [
      `## 블로그 글 구성 (이 순서 그대로)`,
      `1. 제목 후보 3개 — 지역 + 필수 키워드 + 업체명 + 후킹 한 마디. 가장 좋은 것 하나를 골라 [제목]에 넣어 줘.`,
      `2. 제목 바로 아래에 공정위 문구: "이 포스팅은 업체로부터 서비스를 제공받아 작성했습니다."`,
      noMemo
        ? `3. 도입 5~8문단 — "안녕하세요 :)" → 방문 계기 → 기대 → 영상부터 보여 주기(필요할 때).`
        : `3. 도입 5~8문단 — 인사 → 이 업체를 찾은 계기 → 방문 전 기대 → 미리 결론.`,
      `3-1. 분량: 본문은 공백 제외 ${targetChars}자 이상, 소제목 5~7개. 필수 키워드는 도입·소제목·마무리에 자연스럽게 나눠 넣는다.`,
      `4. 소제목은 "## "로 시작. 소제목에 필수 키워드가 자연스럽게 들어가게 하고, 세부는 "### "로 (위치·주차 / 분위기 / 메뉴·서비스 / 재방문).`,
      `5. 매장 정보 블록 — 상호 / 주소 / 전화 / 영업시간 / 주차. 확인 안 된 값은 [확인 필요].`,
      `6. 본문 곳곳에 [사진] 자리를 ${cond.photoMin ? Math.max(cond.photoMin, 10) : 15}곳 이상 배치.`,
      cond.hashtags?.length
        ? `7. 해시태그는 [해시태그] 칸에 한 줄로. 필수 태그는 그대로 + 지역 태그 몇 개.`
        : `7. 필수 해시태그는 없어요. [해시태그] 칸에 지역·필수 키워드 기반 태그 8~10개를 한 줄로 직접 만들어 써 줘 (예: #포항파티룸 #영일대파티룸). [확인 필요]를 해시태그로 쓰지 마.`,
      `8. 마지막에 게시 전 확인 문장 한 줄 (사진·지도·공개 범위).`,
    ].join('\n')
  )

  if (bundle) {
    parts.push(
      [
        `## 함께 만들어 줄 것 (원샷 풀세트)`,
        `① 네이버 플레이스 영수증 리뷰 — 3~4문장, 200자 안쪽. AI가 쓴 티 없이 담백하게. 같은 경험을 다른 말로 짧게.`,
        `② 네이버 클립 자막 3줄 — 화면에 얹을 짧은 문장. 예능 리액션처럼 재미있게, 표준어 구어체.`,
        `③ 인스타 캡션 — 첫 줄에 후킹, 3~5줄, 해시태그 10개 안쪽. 협찬이면 첫 줄 맨 앞에 [협찬] 표시.`,
        `④ 스레드 캡션 — 2~3문장, 담백하게.`,
        `각각을 아래 형식으로 구분해서 써 줘.`,
      ].join('\n')
    )
  }

  if (c.myRefs && String(c.myRefs).trim()) {
    parts.push(
      `## 내 최근 작성 글 (내 말투·구성 기준)\n아래는 내가 직접 쓴 최근 체험단 글이다. 말투, 문장 리듬, 소제목 형식, 글 구성은 그대로 따라 해도 된다. 다만 이 글들에 나온 업체·메뉴·가격·사실은 이번 업체와 무관하니 절대 가져오지 마.\n"""\n${String(
        c.myRefs
      )
        .trim()
        .slice(0, 5000)}\n"""`
    )
  }

  parts.push(
    [
      `## 후기 모드 (최우선 — 위 내용과 충돌하면 이 블록을 따라)`,
      `- 나는 이 곳을 실제로 방문했고, 이 글은 방문 후기다. 1인칭 체험담("저는 / 오빠랑 / 다녀왔어요")으로 써 줘. 동행은 남자친구(오빠)가 기본이다.`,
      `- 내 방문 메모가 없으면 레퍼런스와 내 최근 글의 흐름(도착 → 외관·위치 → 내부 → 이용 → 해 본 것 → 재방문 의사)을 뼈대로 체험담을 써 줘. 레퍼런스 문장은 베끼지 말고, 이 업체 것이 아닌 상호·메뉴·가격·숫자는 쓰지 마.`,
      `- 안내문·내 메모에 없는 구체 경험(시설 상태, 소품 종류, 직원이 한 말, 맛·느낌, 이용한 활동)을 쓸 때는 그 줄 끝에 " (확인)"을 붙여 줘. 내가 맞는지 확인하고 지우거나 고칠 거야. 과장하지 말고 흐한 반응 정도로 써.`,
      `- 말투·구성은 '내 최근 글'을 따라: 해요체, "안녕하세요 :)", 짧은 줄바꿈, "자~ 이제 ~볼까요?" 같은 말 걸기, 가끔 ^^ ㅋㅋ. 소제목은 "■ 1. ..." 형식(본문에 "## " 대신 이 형식을 사용). 도입에서 영상(네이버 클립)을 먼저 보여 주기.`,
      `- 공정위 문구는 "이 포스팅은 {업체명}에서 {제공내역}을 제공받아 작성했습니다." 형식.`,
      `- 제목은 '내 최근 글 제목'처럼 "포항 + 동네 + 필수 키워드 + 업체명 + 짧은 후기·훅킹" 형태. '이용 전 살펴볼 점'처럼 방문 전 안내문 투는 쓰지 마. 제목에 [확인 필요]·(확인)은 쓰지 마.`,
      `- 사진 자리는 [사진] 설명, 영상 자리는 [동영상] 설명으로 쓰고, 영상은 도입 직후 1곳.`,
      `- 본문 안의 [확인 필요]·(확인) 항목은 글 마지막 "확인 필요:" 줄에 요약해 줘.`,
    ].join('\n')
  )

  parts.push(
    [
      `## 출력 형식`,
      `아래 표시를 그대로 쓰고, 설명·인사말 없이 복사하기 쉬운 일반 텍스트로만 답해 줘.`,
      ``,
      `[제목]`,
      `(제목 한 줄)`,
      ``,
      `[본문]`,
      `(본문 전체)`,
      ``,
      `[해시태그]`,
      `(한 줄)`,
    ].join('\n')
  )

  if (bundle) {
    parts.push(
      [
        ``,
        `[영수증 리뷰]`,
        `(3~4문장)`,
        ``,
        `[클립 자막]`,
        `1. (첫 줄)`,
        `2. (둘째 줄)`,
        `3. (셋째 줄)`,
        ``,
        `[인스타 캡션]`,
        `(캡션 + 해시태그)`,
        ``,
        `[스레드 캡션]`,
        `(2~3문장)`,
      ].join('\n')
    )
  }

  parts.push(
    `마지막으로, 본문에서 [확인 필요]로 남긴 항목이 있으면 글 아래에 "확인 필요: …"로 한 줄 정리해 줘.`
  )

  return parts.join('\n\n')
}

export function bundleLabel(scope) {
  return scope === 'bundle' ? '원샷 풀세트' : '블로그 글만'
}

export function splitDraft(text) {
  const raw = String(text || '').replace(/\r\n?/g, '\n')
  const sections = { title: '', body: '', hashtags: '', receipt: '', clip: '', caption: '', thread: '' }
  const markers = {
    제목: 'title',
    본문: 'body',
    해시태그: 'hashtags',
    '영수증 리뷰': 'receipt',
    영수증리뷰: 'receipt',
    '클립 자막': 'clip',
    클립자막: 'clip',
    '인스타 캡션': 'caption',
    인스타캡션: 'caption',
    '스레드 캡션': 'thread',
    스레드캡션: 'thread',
  }
  const bucket = { title: [], body: [], hashtags: [], receipt: [], clip: [], caption: [], thread: [] }
  let current = null

  raw.split('\n').forEach((lineText) => {
    const m = lineText.match(
      /^\s*(?:\[|\*\*)?\s*(제목|본문|해시태그|영수증\s?리뷰|클립\s?자막|인스타\s?캡션|스레드\s?캡션)\s*(?:\]|\*\*)?\s*(?:[:：]\s*(.*))?$/
    )
    if (m) {
      const key = markers[m[1].replace(/\s/g, '')]
      if (key) {
        current = key
        const rest = (m[2] || '').trim()
        if (rest) bucket[key].push(rest)
        return
      }
    }
    if (current) bucket[current].push(lineText)
    else bucket.body.push(lineText)
  })

  Object.keys(bucket).forEach((k) => {
    sections[k] = bucket[k].join('\n').trim()
  })

  // 제목 칸에 후보를 여러 줄로 준 경우 첫 줄을 제목으로
  const titleLines = sections.title
    .split('\n')
    .map((t) => t.replace(/^제목\s*후보\s*[0-9①-⑳]*\s*[.):]?\s*/, '').replace(/^[0-9①-⑳]+[.)]\s*/, '').replace(/^["'“”]|["'“”]$/g, '').trim())
    .filter(Boolean)
  if (titleLines.length) sections.title = titleLines[0]
  sections.titleCandidates = titleLines

  if (sections.hashtags && !sections.hashtags.startsWith('#')) {
    sections.hashtags = sections.hashtags
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`))
      .join(' ')
  }

  return sections
}
import { industryLabel, industryPhotoTemplate } from './templates.js'

const line = (v) => (v && String(v).trim() ? String(v).trim() : '[확인 필요]')
const yn = (v) => (v === true ? '필요' : v === false ? '해당 없음' : '[확인 필요]')

export function buildPrompt({ campaign, settings, voice }) {
  const c = campaign
  const cond = c.conditions || {}
  const biz = c.business || {}
  const tone = c.tone || {}
  const bundle = c.outputScope === 'bundle'
  const template = industryPhotoTemplate(c.industry)

  const keywordLine = cond.keywords?.length
    ? cond.keywords.join(', ')
    : '[확인 필요] — 안내문에서 필수 키워드를 찾지 못했습니다'

  const hashtagLine = cond.hashtags?.length
    ? cond.hashtags.join(' ')
    : '[확인 필요]'

  const parts = []
  const noMemo = !(c.memo && String(c.memo).trim())
  const targetChars = Math.max(Number(cond.minChars) || 0, 1300)

  parts.push(
    `너는 네이버 블로그 체험단 글을 함께 쓰는 도우미다. 아래 캠페인 조건과 내가 실제로 겪은 일만 근거로 초안을 써 줘.`
  )

  parts.push(
    [
      `## 절대 규칙`,
      `1. 캠페인 안내문과 내 방문 메모가 가장 믿을 만한 근거다. 안내문 → 메모 → 일반 상식 순서로만 쓴다.`,
      `2. 확인되지 않은 가격·영업시간·주차·주소·전화번호·메뉴 이름은 절대 지어내지 말고 [확인 필요]로 표시한다. 숫자를 그럴듯하게 채우지 않는다.`,
      noMemo
        ? `3. 내가 겪은 일은 아직 하나도 알려주지 않았다. 감상·에피소드·맛·분위기 평가를 절대 지어내지 말고, 그 자리는 [내 경험: 한 줄 질문] 표시로 비워 둔다.`
        : `3. 내가 겪지 않은 일을 만들지 않는다. 메모에 없는 감동·에피소드는 쓰지 않는다.`,
      `4. 결과물은 '초안'이다. AI 리뷰 금지 캠페인이므로, 내가 말투를 다듬고 직접 찍은 사진으로 올린다는 전제로 쓴다.`,
      `5. 필수 해시태그는 한 글자도 바꾸지 않고 그대로 쓴다.`,
      `6. 과장·최상급 표현(최고, 1위, 최저가, 보장)과 AI 상투구(완벽한, 다채로운, 결론적으로, ~어떨까요)를 쓰지 않는다.`,
    ].join('\n')
  )

  parts.push(
    [
      `## 캠페인 조건`,
      `- 업체명: ${line(biz.name || c.name)}`,
      `- 업종: ${industryLabel(c.industry)}`,
      `- 제공 내역: ${line(cond.provide)}`,
      `- 체험 기간: ${line(cond.visitWindow)}`,
      `- 마감일: ${line(cond.deadline)}`,
      `- 방문 주소: ${line(cond.place || biz.address)}`,
      `- 필수 키워드(그대로 사용): ${keywordLine}`,
      `- 최소 글자 수: 공백 제외 ${targetChars}자 이상 (안내문 기준 ${cond.minChars || '미확인'}자, 넉넉히 ${targetChars}자 이상으로)`,
      `- 사진: ${cond.photoMin ? `${cond.photoMin}장 이상` : '[확인 필요]'}`,
      `- 동영상/GIF: ${yn(cond.needVideo)}`,
      `- 네이버 지도: ${yn(cond.needMap)}`,
      `- 공정위 제공 문구: ${yn(cond.needFairTrade)}`,
      `- 영수증 리뷰: ${yn(cond.needReceipt)}`,
      `- 필수 해시태그: ${hashtagLine}`,
      `- 주의사항: ${
        cond.aiBanned && !/AI/i.test(String(cond.cautions || '')) ? 'AI 리뷰 금지(비용 청구) · ' : ''
      }${line(cond.cautions)}`,
    ].join('\n')
  )

  parts.push(
    [
      `## 업체 기본 정보 (확인된 값만)`,
      `- 상호: ${line(biz.name)}`,
      `- 주소: ${line(biz.address)}`,
      `- 전화: ${line(biz.phone)}`,
      `- 영업시간: ${line(biz.hours)}`,
      `- 주차: ${line(biz.parking)}`,
      `확인되지 않은 값은 본문에서 [확인 필요]로 남기고, "방문 전에 한 번 더 확인하세요" 문장으로 안내해 줘.`,
    ].join('\n')
  )

  if (noMemo) {
    parts.push(
      `## 내 방문 메모\n(아직 없음) 직접 겪은 일은 쓰지 말고 안내문·업체 정보·일반적인 이용 팁·방문 전 준비물·예약 방법 같은 정보 중심으로 써 줘. 경험 감상이 들어갈 자리 4곳 이상에 [내 경험: 질문] 형태로 자리를 남겨 줘. 예: [내 경험: 처음 들어갔을 때 첫인상은?]`
    )
  } else {
    parts.push(
      `## 내 방문 메모 (사실 근거)\n${line(
        c.memo
      )}\n\n메모에 있는 경험만 살려서 구체적으로 써 줘. 메모에 없는 내용은 보태지 마.`
    )
  }

  if (c.references && String(c.references).trim()) {
    parts.push(
      `## 레퍼런스 (같은 키워드로 노출 중인 다른 블로그 글)\n아래 글의 소제목 흐름, 다루는 정보 항목, 글의 분량감만 참고해. 문장·표현·경험담은 절대 그대로 쓰거나 비슷하게 바꿔 쓰지 마. 그 글에만 있는 가격·시간 같은 숫자는 확인되기 전까지 [확인 필요]로 둬. 다만 시설·구성 같은 정보(예: 보드게임, 블루투스 마이크, 냉장고, 배달 가능 등)는 '다른 후기에서는 ~가 있다고 소개돼요. 방문할 때 직접 확인해 볼게요'처럼 출처를 밝히고 약하게 써서 글에 활용해. "확인되지 않았어요" 같은 설명 문장을 반복해서 글을 채우지 마.\n"""\n${String(
        c.references
      )
        .trim()
        .slice(0, 4500)}\n"""`
    )
  }

  if (voice?.samples && voice.samples.trim()) {
    parts.push(
      `## 내가 쓴 지난 글 (말투 참고용)\n아래 글의 말투·문장 길이·리듬을 참고해. 내용은 절대 가져오지 마.\n"""\n${voice.samples.trim().slice(
        0,
        4000
      )}\n"""`
    )
  }

  parts.push(
    [
      `## 문체`,
      `- ${tone.speech === 'plain' ? '반말체가 아니라, 읽기 편한 구어체' : '존댓말 구어체 (~했어요 / ~더라고요 / ~였어요)'}`,
      `- 줄바꿈: ${
        tone.lineMode === 'short'
          ? '모바일 짧은 줄형 — 한 문장을 2~3어절 단위로 끊어 줄바꿈'
          : '문장형 — 문장 단위로 한 줄씩'
      }`,
      tone.soften
        ? `- 단정 표현은 추측으로 완화 ("확실히" 대신 "~인 것 같아요", "들었어요" 대신 "그렇다고 해요")`
        : `- 단정 표현도 자연스러운 선에서 사용 가능`,
      `- 이모지는 꼭 필요한 곳(📍⏰)만, 남발하지 않는다`,
      `- 음슴체·음성체·번역투를 쓰지 않고 표준어 구어체로 쓴다`,
    ].join('\n')
  )

  parts.push(
    [
      `## 사진 구성 (${industryLabel(c.industry)} 기본 순서, ${template.length}컷)`,
      template.map((t, i) => `${i + 1}. ${t}`).join(' / '),
      `본문에는 사진이 들어갈 자리를 [사진] 설명 형태로 남겨 줘. 예: [사진] 가게 외관과 간판`,
      cond.needMap ? `지도가 들어갈 자리는 [지도] 네이버 지도 첨부 형태로 남겨 줘.` : ``,
    ]
      .filter(Boolean)
      .join('\n')
  )

  parts.push(
    [
      `## 블로그 글 구성 (이 순서 그대로)`,
      `1. 제목 후보 3개 — 지역 + 필수 키워드 + 업체명 + 후킹 한 마디. 가장 좋은 것 하나를 골라 [제목]에 넣어 줘.`,
      `2. 제목 바로 아래에 공정위 문구: "이 포스팅은 업체로부터 서비스를 제공받아 작성했습니다."`,
      noMemo
        ? `3. 도입 5~8문단 — 인사 → 이 체험단을 소개하게 된 이유(안내문에 있는 내용만) → 이 글에서 다룰 내용.`
        : `3. 도입 5~8문단 — 인사 → 이 업체를 찾은 계기 → 방문 전 기대 → 미리 결론.`,
      `3-1. 분량: 본문은 공백 제외 ${targetChars}자 이상, 소제목 5~7개. 필수 키워드는 도입·소제목·마무리에 자연스럽게 나눠 넣는다.`,
      `4. 소제목은 "## "로 시작. 소제목에 필수 키워드가 자연스럽게 들어가게 하고, 세부는 "### "로 (위치·주차 / 분위기 / 메뉴·서비스 / 재방문).`,
      `5. 매장 정보 블록 — 상호 / 주소 / 전화 / 영업시간 / 주차. 확인 안 된 값은 [확인 필요].`,
      `6. 본문 곳곳에 [사진] 자리를 ${cond.photoMin ? Math.max(cond.photoMin, 10) : 15}곳 이상 배치.`,
      cond.hashtags?.length
        ? `7. 해시태그는 [해시태그] 칸에 한 줄로. 필수 태그는 그대로 + 지역 태그 몇 개.`
        : `7. 필수 해시태그는 없어요. [해시태그] 칸에 지역·필수 키워드 기반 태그 8~10개를 한 줄로 직접 만들어 써 줘 (예: #포항파티룸 #영일대파티룸). [확인 필요]를 해시태그로 쓰지 마.`,
      `8. 마지막에 게시 전 확인 문장 한 줄 (사진·지도·공개 범위).`,
    ].join('\n')
  )

  if (bundle) {
    parts.push(
      [
        `## 함께 만들어 줄 것 (원샷 풀세트)`,
        `① 네이버 플레이스 영수증 리뷰 — 3~4문장, 200자 안쪽. AI가 쓴 티 없이 담백하게. 같은 경험을 다른 말로 짧게.`,
        `② 네이버 클립 자막 3줄 — 화면에 얹을 짧은 문장. 예능 리액션처럼 재미있게, 표준어 구어체.`,
        `③ 인스타 캡션 — 첫 줄에 후킹, 3~5줄, 해시태그 10개 안쪽. 협찬이면 첫 줄 맨 앞에 [협찬] 표시.`,
        `④ 스레드 캡션 — 2~3문장, 담백하게.`,
        `각각을 아래 형식으로 구분해서 써 줘.`,
      ].join('\n')
    )
  }

  parts.push(
    [
      `## 출력 형식`,
      `아래 표시를 그대로 쓰고, 설명·인사말 없이 복사하기 쉬운 일반 텍스트로만 답해 줘.`,
      ``,
      `[제목]`,
      `(제목 한 줄)`,
      ``,
      `[본문]`,
      `(본문 전체)`,
      ``,
      `[해시태그]`,
      `(한 줄)`,
    ].join('\n')
  )

  if (bundle) {
    parts.push(
      [
        ``,
        `[영수증 리뷰]`,
        `(3~4문장)`,
        ``,
        `[클립 자막]`,
        `1. (첫 줄)`,
        `2. (둘째 줄)`,
        `3. (셋째 줄)`,
        ``,
        `[인스타 캡션]`,
        `(캡션 + 해시태그)`,
        ``,
        `[스레드 캡션]`,
        `(2~3문장)`,
      ].join('\n')
    )
  }

  parts.push(
    `마지막으로, 본문에서 [확인 필요]로 남긴 항목이 있으면 글 아래에 "확인 필요: …"로 한 줄 정리해 줘.`
  )

  return parts.join('\n\n')
}

export function bundleLabel(scope) {
  return scope === 'bundle' ? '원샷 풀세트' : '블로그 글만'
}

export function splitDraft(text) {
  const raw = String(text || '').replace(/\r\n?/g, '\n')
  const sections = { title: '', body: '', hashtags: '', receipt: '', clip: '', caption: '', thread: '' }
  const markers = {
    제목: 'title',
    본문: 'body',
    해시태그: 'hashtags',
    '영수증 리뷰': 'receipt',
    영수증리뷰: 'receipt',
    '클립 자막': 'clip',
    클립자막: 'clip',
    '인스타 캡션': 'caption',
    인스타캡션: 'caption',
    '스레드 캡션': 'thread',
    스레드캡션: 'thread',
  }
  const bucket = { title: [], body: [], hashtags: [], receipt: [], clip: [], caption: [], thread: [] }
  let current = null

  raw.split('\n').forEach((lineText) => {
    const m = lineText.match(
      /^\s*(?:\[|\*\*)?\s*(제목|본문|해시태그|영수증\s?리뷰|클립\s?자막|인스타\s?캡션|스레드\s?캡션)\s*(?:\]|\*\*)?\s*(?:[:：]\s*(.*))?$/
    )
    if (m) {
      const key = markers[m[1].replace(/\s/g, '')]
      if (key) {
        current = key
        const rest = (m[2] || '').trim()
        if (rest) bucket[key].push(rest)
        return
      }
    }
    if (current) bucket[current].push(lineText)
    else bucket.body.push(lineText)
  })

  Object.keys(bucket).forEach((k) => {
    sections[k] = bucket[k].join('\n').trim()
  })

  // 제목 칸에 후보를 여러 줄로 준 경우 첫 줄을 제목으로
  const titleLines = sections.title
    .split('\n')
    .map((t) => t.replace(/^제목\s*후보\s*[0-9①-⑳]*\s*[.):]?\s*/, '').replace(/^[0-9①-⑳]+[.)]\s*/, '').replace(/^["'“”]|["'“”]$/g, '').trim())
    .filter(Boolean)
  if (titleLines.length) sections.title = titleLines[0]
  sections.titleCandidates = titleLines

  if (sections.hashtags && !sections.hashtags.startsWith('#')) {
    sections.hashtags = sections.hashtags
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`))
      .join(' ')
  }

  return sections
}
