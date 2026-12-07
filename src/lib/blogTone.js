// 내 블로그 세 곳의 말투 프리셋 — 0단계에서 원클릭으로 고른다.
// tonePrompt 는 AI 프롬프트에, style 은 내장 생성기(quickdraft)에 쓰인다.
// 글쓰기 창 주소는 블로그마다 다르므로 blogId 로 만든다.

export const BLOG_PRESETS = [
  {
    id: 'perfume7942',
    blogId: 'perfume7942',
    label: 'perfume7942',
    tag: '맛집·체험단',
    desc: '먹어 본 느낌을 장면처럼 풀어 쓰는 후기 말투',
    points: ['해요체 짧은 줄', '방문 계기·반전', '메뉴 3단 묘사', '아쉬운 점 1줄'],
    tonePrompt: [
      '내 블로그(perfume7942)는 맛집·체험단 후기 블로그다. 말투는 해요체 구어체이고, 한 문장을 2~3어절에서 끊어 모바일에서 읽기 좋게 쓴다.',
      '인사("안녕하세요!")로 시작해 그날의 상황·방문 계기를 한두 문단 두고, 메뉴는 ① 첫인상(비주얼·향) ② 식감·맛 ③ 곁들임·주문 팁 순서로 입체적으로 쓴다.',
      '"솔직히", "개인적으로", "그런데 여기서 반전!" 같은 연결어는 글 전체에 2~3곳만 쓴다.',
      '아쉬운 점은 사실만 1줄 넣고, 마무리는 재방문 의사로 닫는다. 감탄만 있는 문장, "힐링", "바쁜 일상" 같은 상투구는 쓰지 않는다.',
    ].join(' '),
    style: {
      greeting: '안녕하세요!',
      opening: (name, keyword) => [
        '오늘은 다녀온 곳 이야기를 들고 왔어요.',
        `${keyword} 찾다가 ${name}에 들렀습니다.`,
        '사진과 함께 천천히 적어 볼게요.',
      ],
      sectionStory: '직접 먹어 본 메뉴',
      sectionSpace: '가게 분위기와 응대',
      sectionAgain: '다시 찾고 싶은 이유',
      closing: (name) => `${name}은 다음에 또 생각날 것 같아요.`,
      checkLine: '방문 전에 영업시간만 한 번 확인하고 가시면 좋아요.',
    },
    sample: '안녕하세요! 오늘은 포항 죽도시장 떡갈비 집에 다녀왔어요. 결론부터 말하면 재방문 의사 100%예요.',
  },
  {
    id: 'mathpohang',
    blogId: 'mathpohang',
    label: 'mathpohang',
    tag: '정보·IT·교육',
    desc: '결론부터 담백하게 정리하는 정보 글 말투',
    points: ['결론 먼저', '질문형 소제목', '단계·비교 정리', '과장 없음'],
    tonePrompt: [
      '내 블로그(mathpohang)는 교육·IT 정보를 정리하는 블로그다. 말투는 담백한 설명체 존댓말이고, 감탄·과장 없이 근거와 숫자로 쓴다.',
      '첫 문단에서 결론을 먼저 말하고, 소제목은 사람들이 실제로 검색하는 질문형("~은 어떻게 준비하나요?")으로 1~2개 둔다.',
      '방법은 1·2·3 단계나 비교 목록으로 정리하고, 확인되지 않은 숫자·기간은 [확인 필요]로 남긴다.',
      '마무리는 한 줄 요약과 다음에 할 일로 닫는다. "무조건", "완벽", "대박" 같은 표현은 쓰지 않는다.',
    ].join(' '),
    style: {
      greeting: '이 글에서는 한눈에 정리해 드릴게요.',
      opening: (name, keyword) => [
        `결론부터 말하면 ${keyword}는 ${name} 기준으로 확인하면 됩니다.`,
        '확인한 내용과 확인이 필요한 내용을 나눠 적었습니다.',
        '필요한 부분만 골라 보셔도 됩니다.',
      ],
      sectionStory: '확인한 내용',
      sectionSpace: '이용 전에 알아둘 점',
      sectionAgain: '정리',
      closing: (name) => `${name} 정보는 방문 전에 한 번 더 확인하시면 됩니다.`,
      checkLine: '정확한 운영 시간과 비용은 방문 전에 매장에 확인해 주세요.',
    },
    sample: '결론부터 말하면, 예약 없이 방문하면 대기 시간이 길어질 수 있습니다. 아래에 시간대별로 정리했습니다.',
  },
  {
    id: 'pohangblogpro',
    blogId: 'pohangblogpro',
    label: 'pohangblogpro (써니랩)',
    tag: '써니랩 홍보',
    desc: '사장님이 직접 설명하는 신뢰형 홍보 말투',
    points: ['문제 → 해결', '구체적 숫자', '사례 중심', '상담 안내'],
    tonePrompt: [
      '내 블로그(pohangblogpro, 써니랩)는 학원·교습소·가게 홍보 글을 쓰는 블로그다. 말투는 사장님이 직접 설명하는 1인칭 존댓말이다.',
      '문제 제기 → 원인 → 해결 방식 → 사례 → 안내 순서로 쓰고, 구체적인 숫자·기간·조건을 넣는다.',
      '감탄·과장 대신 담백하게 쓰고, 우리가 하는 일과 하지 않는 일을 나눠 적는다. 마지막은 상담 안내(연락처 자리)로 닫는다.',
      '확인되지 않은 실적·수치는 쓰지 않고 [확인 필요]로 남긴다.',
    ].join(' '),
    style: {
      greeting: '안녕하세요, 써니랩입니다.',
      opening: (name, keyword) => [
        `${keyword}를 준비하면서 가장 많이 받는 질문이 있습니다.`,
        `${name}에서 실제로 진행한 내용을 기준으로 정리했습니다.`,
        '필요한 분께 도움이 되면 좋겠습니다.',
      ],
      sectionStory: '이렇게 진행했습니다',
      sectionSpace: '안내드릴 점',
      sectionAgain: '상담 안내',
      closing: () => '궁금한 점은 댓글이나 문의로 남겨 주시면 확인해 드리겠습니다.',
      checkLine: '일정과 비용은 상담 때 확정해 드립니다.',
    },
    sample: '안녕하세요, 써니랩입니다. 학원 홈페이지를 만들 때 가장 먼저 정하는 것은 "상담을 받을 화면"입니다.',
  },
  {
    id: 'custom',
    blogId: '',
    label: '직접 넣기',
    tag: '내 블로그 주소·샘플',
    desc: '블로그 주소를 넣거나 샘플 문체를 붙여넣어 말투를 맞춰요',
    points: ['블로그 URL', '샘플 문체', '그대로 따라 쓰기'],
    tonePrompt:
      '내 블로그의 샘플 문체를 그대로 따른다. 문장 길이, 말투(해요체/합니다체), 소제목 형식, 이모티콘 사용 여부를 샘플과 같게 쓴다. 샘플의 내용·업체·숫자는 가져오지 않는다.',
    style: null,
    sample: '',
  },
]

export const DEFAULT_BLOG_ID = 'perfume7942'

export const blogPreset = (id) =>
  BLOG_PRESETS.find((p) => p.id === id) || BLOG_PRESETS[0]

export const blogIdOf = (blog) => {
  const preset = blogPreset(blog?.presetId)
  if (preset.id !== 'custom') return preset.blogId
  const url = String(blog?.customUrl || '')
  const m = url.match(/blog\.naver\.com\/([A-Za-z0-9_-]+)/)
  return m ? m[1] : ''
}

// PC는 블로그별 글쓰기 주소, 모바일은 앱/모바일 글쓰기 창으로 연다.
export const blogWriteUrl = (blog, { mobile = false } = {}) => {
  const blogId = blogIdOf(blog)
  if (mobile) return 'https://m.blog.naver.com/PostWriteForm.naver'
  if (blogId) return `https://blog.naver.com/${blogId}?Redirect=Write`
  return 'https://blog.naver.com/GoWriteForm.naver'
}

export const isMobileDevice = () => {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true
  return typeof window !== 'undefined' && window.matchMedia?.('(max-width: 820px)')?.matches
}

// 내장 생성기가 쓸 말투 묶음 — 커스텀은 기본(맛집) 말투를 그대로 쓴다.
export const toneStyle = (blog) => {
  const preset = blogPreset(blog?.presetId)
  return preset.style || BLOG_PRESETS[0].style
}

export const tonePromptOf = (blog) => {
  const preset = blogPreset(blog?.presetId)
  if (preset.id !== 'custom') return preset.tonePrompt
  const sample = String(blog?.customSample || '').trim()
  const url = String(blog?.customUrl || '').trim()
  return [
    preset.tonePrompt,
    url ? `블로그 주소: ${url}` : '',
    sample ? `샘플 문체:\n"""\n${sample.slice(0, 2500)}\n"""` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
