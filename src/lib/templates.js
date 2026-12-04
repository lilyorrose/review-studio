export const INDUSTRIES = [
  { id: 'food', label: '맛집·카페' },
  { id: 'beauty', label: '뷰티·네일' },
  { id: 'party', label: '파티룸·숙소' },
  { id: 'product', label: '제품·기타' },
]

export const industryLabel = (id) =>
  (INDUSTRIES.find((i) => i.id === id) || INDUSTRIES[3]).label

// 글쓰기 스타일 — 프롬프트의 '글의 뼈대' 블록과 사진 구성표를 바꾼다.
// 기본값은 노마케터스 커스텀 GPTs('체험단 포스팅 딸깍')가 내던 출력 골격을 그대로 옮긴 '커스텀 GPT 스타일'이다.
export const DEFAULT_STYLE = 'custom-gpt'

export const REFERENCE_STYLES = [
  {
    id: 'custom-gpt',
    label: '커스텀 GPT 스타일',
    short: '커스텀 GPT',
    desc: '노마케터스 체험단 GPT처럼 인사로 시작해 방문 계기·반전까지 스토리텔링하고, 메뉴마다 입체 묘사와 추천 대상·사진 배치 팁까지 담는 풍성한 후기 (기본값)',
    points: [
      '인사 + 방문 계기·반전 도입 5~8문단',
      '필수 키워드가 들어간 H2 + 세부 H3',
      '메뉴마다 3단계 입체 묘사',
      '매장 정보 블록 · 추천 대상 · 재방문 의사',
      '사진·영상 배치 팁',
    ],
  },
  {
    id: 'pohang-food',
    label: '포항 맛집 (ph_theflower)',
    short: '포항 맛집',
    desc: 'ph_theflower(뚜벅뚜벅 육아여행) 형식 — 인사말 없이 현장 장면부터, 짧고 담백하게',
    points: [
      '인사말 없이 장면 한 줄로 시작',
      '번호 없는 장점·가격 소제목',
      '📍⏰📅📞🚘 매장 정보 5~7줄',
      '사진 1장당 100~120자',
      '해시태그 3~7개',
    ],
  },
  {
    id: 'basic',
    label: '기본 형식',
    short: '기본',
    desc: '인사말로 시작하고 소제목에 번호를 붙이는 예전 일반 체험단 형식',
    points: ['"안녕하세요 :)" 도입', '"■ 1." 번호 소제목', '해시태그 8~10개'],
  },
]

export const referenceStyle = (id) =>
  REFERENCE_STYLES.find((s) => s.id === id) || REFERENCE_STYLES[0]

export const referenceStyleLabel = (id) => referenceStyle(id).label

export const isPohangStyle = (id) => referenceStyle(id).id === 'pohang-food'
export const isCustomGptStyle = (id) => referenceStyle(id).id === 'custom-gpt'
export const isBasicStyle = (id) => referenceStyle(id).id === 'basic'

export const PHOTO_TEMPLATES = {
  // 포항 맛집 레퍼런스 순서 — 대표 메뉴 클로즈업으로 시작해 22컷
  food: [
    '썸네일용 대표 메뉴 클로즈업',
    '외관·간판',
    '입구',
    '내부 전경',
    '테이블·좌석',
    '메뉴판 전체',
    '대표 메뉴 전체컷',
    '대표 메뉴 근접',
    '반찬·곁들임',
    '먹는 장면',
    '사이드·추가 메뉴',
    '음료·디저트',
    '창가·뷰',
    '셀프바·비품',
    '화장실',
    '주차 동선',
    '가격·이벤트 안내',
    '영수증',
    '함께 먹은 사람과 한 컷 (얼굴은 모자이크)',
    '매장 안내문·영업시간 표시',
    '지도·위치 화면 캡처',
    '마무리 한 컷',
  ],
  beauty: [
    '외관·간판',
    '입구',
    '상담 데스크',
    '시술실 전경',
    '시술대·기구',
    '사용 제품',
    '시술 전',
    '시술 중',
    '시술 후',
    '디테일 근접',
    '대기 공간',
    '화장실·세면대',
    '주차 안내',
    '영수증',
    '마무리 한 컷',
  ],
  party: [
    '건물 외관·간판',
    '입구와 복도',
    '룸 내부 인테리어',
    '테이블 세팅 전체',
    '창가·뷰',
    '데코 세팅',
    '데코 근접',
    '케이크·소품',
    '음식 세팅',
    '음식 근접',
    '디저트 접시',
    '음료 잔',
    '메뉴판·요금 안내',
    '주차장',
    '단체·마무리',
  ],
  product: [
    '제품 전체컷',
    '패키지·박스',
    '구성품 펼친 컷',
    '제품 근접',
    '사용 전',
    '사용 중',
    '사용 후',
    '질감·디테일',
    '크기 비교',
    '사용 설명서',
    '보관 모습',
    '함께 쓰는 모습',
    '배송 박스',
    '영수증·주문 내역',
    '마무리 한 컷',
  ],
}

export const industryPhotoTemplate = (id) => PHOTO_TEMPLATES[id] || PHOTO_TEMPLATES.product
