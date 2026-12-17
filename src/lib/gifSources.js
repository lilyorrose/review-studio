// 움짤 구간을 다시 고르려면 '원본 동영상'이 있어야 한다.
//
// 왜 이 파일이 있나
//  1) 올린 동영상 파일은 서버로 보내지도, 보관함(localStorage)에 담지도 않는다.
//     (영상 한 개가 수십 MB라 5MB 저장소에 들어가지 않는다)
//  2) 그래서 원본 File은 **이 화면(탭)을 쓰는 동안의 메모리**에만 들고 있는다.
//     새로고침하면 사라지는 것이 정상이고, 그때는 카드에 "다시 올려야 해요"를 적어 혼란을 막는다.
//  3) 파일은 media의 id로 찾는다. 화면(Step2)이 아닌 곳에서도 같은 파일을 쓸 수 있게
//     컴포넌트 밖(모듈 메모리)에 둔다. 시험도 여기에 가짜 파일을 넣어 슬라이더를 그려 본다.
//
// 담는 것은 '파일'뿐이다 — 영상 내용을 복사하지 않으므로 메모리를 거의 쓰지 않는다.

const files = new Map()

// 아주 오래 화면을 켜 둬도 메모리가 무한히 늘지 않게 하는 선 (한 글의 사진·영상은 20개까지)
const MAX_KEPT = 40

/** 올린 동영상 원본을 이 화면 메모리에 둔다. */
export function rememberVideoFile(id, file) {
  const key = String(id || '')
  if (!key || !file) return false
  if (files.size >= MAX_KEPT && !files.has(key)) {
    // 가장 먼저 담은 것부터 밀어낸다 (그 동영상은 다시 올려야 구간을 바꿀 수 있다)
    const oldest = files.keys().next().value
    if (oldest !== undefined) files.delete(oldest)
  }
  files.set(key, file)
  return true
}

/** 이 화면 메모리에 있는 원본 동영상 (없으면 null — 새로고침 뒤) */
export const videoFileOf = (id) => files.get(String(id || '')) || null

/** 화면 메모리에 원본이 남아 있는지 */
export const hasVideoFile = (id) => files.has(String(id || ''))

/** 사진 목록에서 빠진 동영상의 원본을 버린다 */
export function forgetVideoFile(id) {
  return files.delete(String(id || ''))
}

/** 이 화면 메모리에 남은 원본 수 (시험·안내용) */
export const keptVideoCount = () => files.size

/** 전부 버린다 (보관함 비우기·시험 정리) */
export function clearVideoFiles() {
  files.clear()
}
