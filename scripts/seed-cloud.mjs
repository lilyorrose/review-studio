/**
 * 서버에 첫 작업공간을 올린다. (지선 님 백업 JSON → 클라우드)
 *   node scripts/seed-cloud.mjs ../../downloads/review-studio-backup-2026-12-10.json
 *
 * - 개인 API 키는 지운다. (sanitizeDoc)
 * - 샘플 캠페인은 지운다.
 * - 캠페인의 updatedAt은 savedAt으로 채운다.
 */
import { readFileSync } from 'node:fs'
import { sanitizeDoc } from '../src/lib/syncMerge.js'

const SYNC_API = 'https://sunnylab-site.vercel.app/api/review-sync'
const WS = 'ws_taey817kpujuu7pj11apc1x30u'

const file = process.argv[2]
if (!file) {
  console.error('백업 JSON 경로를 넣어 주세요.')
  process.exit(1)
}

const backup = JSON.parse(readFileSync(file, 'utf8'))
const clean = sanitizeDoc(backup)
if (!clean) {
  console.error('백업 파일을 읽지 못했어요.')
  process.exit(1)
}

clean.activeId = clean.campaigns.some((c) => c.id === backup.activeId)
  ? backup.activeId
  : clean.campaigns[0]?.id || ''
clean.versions = (backup.versions || []).slice(0, 60)
clean.voice = backup.voice || {}
clean.voiceUpdatedAt = backup.exportedAt || new Date().toISOString()
clean.settingsUpdatedAt = backup.exportedAt || new Date().toISOString()

const res = await fetch(SYNC_API, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ ws: WS, doc: clean }),
})
const text = await res.text()
let data = null
try {
  data = JSON.parse(text)
} catch {
  data = null
}
if (!res.ok || !data?.ok) {
  console.error(`✗ 올리지 못했어요 (${res.status})`, text.slice(0, 300))
  process.exit(1)
}

console.log(`✓ 올렸어요 — rev ${data.rev}, 캠페인 ${data.doc.campaigns.length}개, 저장 글 ${data.doc.versions.length}편`)
for (const c of data.doc.campaigns) {
  console.log(`  · ${c.name} (${c.mode}) — ${(c.draft?.body || '').replace(/\s/g, '').length}자`)
}
