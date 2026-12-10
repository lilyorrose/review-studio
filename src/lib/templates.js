export const INDUSTRIES = [
  { id: 'food', label: '맛집·카페' },
  { id: 'beauty', label: '뷰티·네일' },
  { id: 'party', label: '파티룸·숙소' },
  { id: 'activity', label: '놀거리·체험' },
  { id: 'product', label: '제품·기타' },
  { id: 'edu', label: '학원·교습소' },
  { id: 'shop', label: '가게·매장' },
]

// 가게·학원 홍보 모드에서 고르는 글 성격
// (체험단 리뷰 모드의 '업종'과 별개로, 글의 목적을 정한다)
export const PROMO_KINDS = [
  {
    id: 'story',
    label: '수업·시술 기록',
    desc: '오늘 수업·시술·매장에서 있었던 일을 기록처럼',
    section: '오늘 수업은 이렇게',
    shopSection: '오늘 매장에서는',
  },
  {
    id: 'recruit',
    label: '신규 원생·고객 모집',
    desc: '새로 여는 반·시간표·새 메뉴를 알리는 글',
    section: '새로 시작하는 반 안내',
    shopSection: '새로 시작하는 안내',
  },
  {
    id: 'notice',
    label: '이벤트·공지',
    desc: '휴무·시간 변경·이벤트처럼 꼭 알려야 하는 소식',
    section: '이번 주 안내',
    shopSection: '이번 주 안내',
  },
  {
    id: 'tip',
    label: '정보성 꿀팁',
    desc: '지역 학부모·고객이 검색할 만한 정보 글',
    section: '알아두시면 좋은 점',
    shopSection: '알아두시면 좋은 점',
  },
]

export const promoKind = (id) => PROMO_KINDS.find((k) => k.id === id) || PROMO_KINDS[0]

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
      '번호 없는 "■ 📍 위치" 소제목 (이모지 1개)',
      '메뉴마다 3단계 입체 묘사',
      '매장 정보 블록 · 추천 대상 · 재방문 의사',
      '사진·영상 배치 팁',
    ],
  },
  {
    id: 'gpts',
    label: '커스텀 GPTs 원본',
    short: 'GPTs 원본',
    desc: '노마케터스 체험단 GPTs가 뽑던 그대로 — ■ 1.~■ 6. 번호 소제목, 짧은 모바일 줄, 음성 소감을 장면별로 풀어내고 영수증·클립·인스타·스레드까지',
    points: [
      '■ 1.~■ 6. 번호 소제목',
      '한 줄 2~3어절 짧은 호흡',
      '음성 소감을 장면별 에피소드로',
      '[동영상]·[지도]·[사진] 자리',
      '영수증·클립·인스타·스레드까지',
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
export const isGptsStyle = (id) => referenceStyle(id).id === 'gpts'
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
  activity: [
    '건물 외관·간판',
    '매장 안내와 입구',
    '7층 매장 위치',
    '경기장 전체 모습',
    '경기장 내부 전경',
    '게임 장비',
    '장비 착용 모습',
    '게임 시작 전 모습',
    '게임 중인 모습',
    '상대를 조준하는 모습',
    '대기실 전경',
    '팀전 경기장 모습',
    '경기 후 모습',
    '매장 안내문',
    '주차 동선',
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
  edu: [
    '학원 외관·간판',
    '출입구·층 안내',
    '교실 전경',
    '칠판·수업 장면',
    '교재·학습지',
    '시간표·반 편성표',
    '학생 자리 (얼굴은 모자이크)',
    '상담 데스크',
    '게시판·안내문',
    '주차·오시는 길',
    '마무리 한 컷',
  ],
  shop: [
    '가게 외관·간판',
    '입구',
    '매장 내부',
    '대표 상품·서비스',
    '작업·진행 장면',
    '가격·안내 표지',
    '직원·사장님 한 컷',
    '주변 풍경',
    '주차 안내',
    '영업시간 표시',
    '마무리 한 컷',
  ],
}

// 가게·학원 홍보 글에서 [사진] 자리로 쓰는 기본 순서
// (체험단처럼 '영수증·메뉴판'을 요구하지 않고, 손님이 궁금해할 장면을 고른다)
export const PROMO_PHOTO_TEMPLATES = {
  activity: ['매장 외관', '경기장 전체', '게임 장비', '게임 중인 모습', '대기실', '주차 안내'],
  food: ['대표 메뉴 클로즈업', '가게 외관·간판', '매장 내부', '메뉴판', '한 상 차림', '주차·오시는 길'],
  beauty: ['매장 외관', '시술실', '작업 장면', '사용 제품', '완성 모습'],
  party: ['공간 전체', '테이블 세팅', '창가·뷰', '주차장'],
  product: ['제품 전체컷', '사용 장면', '구성품', '상세 컷'],
  edu: ['학원 외관·간판', '교실 전경', '수업 장면 (얼굴은 모자이크)', '교재·학습지', '시간표', '상담 데스크'],
  shop: ['가게 외관·간판', '매장 내부', '대표 상품·서비스', '작업 장면', '가격·안내 표지'],
}

export const promoPhotoTemplate = (id) =>
  PROMO_PHOTO_TEMPLATES[id] || PROMO_PHOTO_TEMPLATES.shop

export const industryPhotoTemplate = (id) => PHOTO_TEMPLATES[id] || PHOTO_TEMPLATES.product

// 홍보 모드에서 '가게'인지 '학원'인지에 따라 부르는 말이 달라진다.
export const isEdu = (id) => id === 'edu'
export const promoSubject = (id) => (isEdu(id) ? '학원' : '가게')
export const promoCustomer = (id) => (isEdu(id) ? '학생·학부모' : '손님')
