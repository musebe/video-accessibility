'use server'

import { v2 as cloudinary } from 'cloudinary'

// ── Server-side logging ────────────────────────────────────────────
// These print in the terminal where `npm run dev` is running.
const LOG = (...a: unknown[]) => console.log('[Server]', new Date().toISOString(), ...a)
const ERR = (...a: unknown[]) => console.error('[Server ERROR]', new Date().toISOString(), ...a)

// ── Cloudinary SDK config ──────────────────────────────────────────
const CLOUD       = process.env.CLOUDINARY_CLOUD_NAME
const PRESET      = process.env.CLOUDINARY_UPLOAD_PRESET
const API_KEY     = process.env.CLOUDINARY_API_KEY
const API_SECRET  = process.env.CLOUDINARY_API_SECRET

// Warn early if credentials are missing — makes debugging obvious
if (!CLOUD)      ERR('CLOUDINARY_CLOUD_NAME is not set in .env.local')
if (!PRESET)     ERR('CLOUDINARY_UPLOAD_PRESET is not set in .env.local')
if (!API_KEY)    ERR('CLOUDINARY_API_KEY is not set — triggerTranscriptionAction will fail')
if (!API_SECRET) ERR('CLOUDINARY_API_SECRET is not set — triggerTranscriptionAction will fail')

cloudinary.config({
  cloud_name: CLOUD!,
  api_key:    API_KEY!,
  api_secret: API_SECRET!,
  secure:     true,
})

LOG(`SDK configured — cloud: ${CLOUD}, preset: ${PRESET}, api_key: ${API_KEY ? '✓ set' : '✗ MISSING'}`)

// ── In-process VTT cache ───────────────────────────────────────────
const vttCache = new Map<string, string>()

export interface TranscriptWord {
  word: string
  start_time: number
  end_time: number
}

export interface TranscriptLine {
  transcript: string
  confidence: number
  words: TranscriptWord[]
}

// ─────────────────────────────────────────────────────────────────
// triggerTranscriptionAction
// Calls the Cloudinary explicit API to start native auto-transcription.
// Creates {publicId}.transcript (JSON) and {publicId}.vtt on the CDN.
// ─────────────────────────────────────────────────────────────────
export async function triggerTranscriptionAction(publicId: string): Promise<void> {
  LOG(`triggerTranscriptionAction(${publicId}) — calling explicit API…`)
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await cloudinary.uploader.explicit(publicId, {
      resource_type: 'video',
      type: 'upload',
      auto_transcription: true,
      auto_chaptering:    true,
    } as any)
    LOG(`triggerTranscriptionAction OK — public_id: ${result.public_id}, status: ${result.status ?? 'n/a'}, top-level keys: ${Object.keys(result).join(', ')}`)
    if (result.info) LOG(`  result.info:`, JSON.stringify(result.info).slice(0, 400))
  } catch (err) {
    ERR(`triggerTranscriptionAction FAILED for ${publicId}:`, err)
    throw err
  }
}

// ─────────────────────────────────────────────────────────────────
// getTranscriptAction
// Polls for the .transcript JSON on the CDN (created by auto_transcription).
// When found, also confirms the .vtt sidecar URL (same timing as .transcript).
// Returns null when not ready yet.
// ─────────────────────────────────────────────────────────────────
export interface TranscriptResult {
  lines: TranscriptLine[]
  vttUrl: string
}

export async function getTranscriptAction(publicId: string): Promise<TranscriptResult | null> {
  const transcriptId = `${publicId}.transcript`

  LOG(`getTranscriptAction(${publicId}) — Admin API check for ${transcriptId}`)

  try {
    // Use the Admin API — CDN URLs without version numbers return 404 for raw files on this cloud.
    // The Admin API returns secure_url with the version baked in.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const resource = await (cloudinary.api as any).resource(transcriptId, {
      resource_type: 'raw',
      type: 'upload',
    })

    const transcriptUrl = resource.secure_url as string
    LOG(`  .transcript found — ${transcriptUrl}`)

    const res = await fetch(transcriptUrl, { cache: 'no-store' })
    if (!res.ok) { ERR(`  content fetch failed: ${res.status}`); return null }

    const data = await res.json()
    if (!Array.isArray(data)) { ERR(`  not an array: ${typeof data}`); return null }

    // Get the VTT URL via the Admin API too — it may have a different version number
    // than the transcript even though both come from the same transcription job.
    let vttUrl = transcriptUrl.replace(/\.transcript$/, '.vtt')
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const vttResource = await (cloudinary.api as any).resource(`${publicId}.vtt`, {
        resource_type: 'raw',
        type: 'upload',
      })
      vttUrl = vttResource.secure_url as string
      LOG(`  .vtt confirmed via Admin API — ${vttUrl}`)
    } catch {
      LOG(`  .vtt not found via Admin API, using derived: ${vttUrl}`)
    }

    LOG(`  ready — ${data.length} line(s), vttUrl: ${vttUrl}`)
    return { lines: data as TranscriptLine[], vttUrl }
  } catch (err: unknown) {
    const code = (err as { http_code?: number; error?: { http_code?: number } })?.http_code
               ?? (err as { error?: { http_code?: number } })?.error?.http_code
    if (code === 404) {
      LOG(`  not ready yet (Admin API 404)`)
    } else {
      ERR(`  Admin API error:`, err)
    }
    return null
  }
}

// ─────────────────────────────────────────────────────────────────
// getAiChaptersAction
// Polls the Admin API for the .chapters raw asset created by auto_chaptering.
// Returns null until the file is ready.
// ─────────────────────────────────────────────────────────────────

export interface AiChapter {
  headline:   string
  summary:    string
  start_time: number  // seconds
  end_time:   number  // seconds
}

export async function getAiChaptersAction(publicId: string): Promise<AiChapter[] | null> {
  const chaptersId = `${publicId}.chapters`
  LOG(`getAiChaptersAction(${publicId}) — Admin API check for ${chaptersId}`)

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const resource = await (cloudinary.api as any).resource(chaptersId, {
      resource_type: 'raw',
      type: 'upload',
    })

    const url = resource.secure_url as string
    LOG(`  .chapters found — ${url}`)

    const res = await fetch(url, { cache: 'no-store' })
    if (!res.ok) { ERR(`  content fetch failed: ${res.status}`); return null }

    const data = await res.json()
    LOG(`  .chapters raw:`, JSON.stringify(data).slice(0, 500))

    // Cloudinary may return an array or { chapters: [...] } or { data: [...] }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const arr: any[] = Array.isArray(data) ? data : (data?.chapters ?? data?.data ?? [])

    if (!arr.length) { LOG(`  empty chapters array`); return null }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chapters: AiChapter[] = arr.map((ch: any) => ({
      headline:   ch.headline ?? ch.title ?? ch.name ?? 'Chapter',
      summary:    ch.summary  ?? ch.description ?? '',
      start_time: typeof ch.start_time  === 'number' ? ch.start_time  :
                  typeof ch.start_offset === 'number' ? ch.start_offset / 1000 : 0,
      end_time:   typeof ch.end_time    === 'number' ? ch.end_time    :
                  typeof ch.end_offset   === 'number' ? ch.end_offset / 1000   : 0,
    }))

    LOG(`  parsed ${chapters.length} chapter(s):`, chapters.map(c => c.headline).join(', '))
    return chapters
  } catch (err: unknown) {
    const code = (err as { http_code?: number; error?: { http_code?: number } })?.http_code
               ?? (err as { error?: { http_code?: number } })?.error?.http_code
    if (code === 404) LOG(`  not ready yet (Admin API 404)`)
    else ERR(`  Admin API error:`, err)
    return null
  }
}

// ─────────────────────────────────────────────────────────────────
// uploadChaptersVttAction
// Signed SDK upload — overwrites in place so re-applying chapters works.
// Content-keyed cache avoids duplicate uploads for identical content.
// ─────────────────────────────────────────────────────────────────


export async function uploadChaptersVttAction(
  vttContent: string,
  vttPublicId: string,
): Promise<string> {
  const cacheKey = `${vttPublicId}::${vttContent.length}::${vttContent.slice(0, 80)}`
  const cached   = vttCache.get(cacheKey)
  if (cached) { LOG(`uploadChaptersVttAction cache hit → ${cached}`); return cached }

  LOG(`uploadChaptersVttAction(${vttPublicId}) — SDK signed upload…`)

  return new Promise<string>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: 'raw', public_id: vttPublicId, overwrite: true },
      (err, result) => {
        if (err || !result) {
          ERR(`uploadChaptersVttAction FAILED for ${vttPublicId}:`, err)
          return reject(err ?? new Error('Chapter VTT upload failed'))
        }
        vttCache.set(cacheKey, result.secure_url)
        LOG(`uploadChaptersVttAction OK → ${result.secure_url}`)
        resolve(result.secure_url)
      },
    )
    stream.end(Buffer.from(vttContent, 'utf-8'))
  })
}

// ─────────────────────────────────────────────────────────────────
// uploadVttAction
// Unsigned preset upload — no API credentials required.
// In-process cache avoids re-uploads within the same server process.
// ─────────────────────────────────────────────────────────────────


export async function uploadVttAction(content: string, vttPublicId: string): Promise<string> {
  const cached = vttCache.get(vttPublicId)
  if (cached) { LOG(`uploadVttAction cache hit → ${cached}`); return cached }

  LOG(`uploadVttAction(${vttPublicId}) — uploading via preset "${PRESET}"…`)
  const blob = new Blob([content], { type: 'text/vtt' })
  const form = new FormData()
  form.append('file', blob, `${vttPublicId}.vtt`)
  form.append('upload_preset', PRESET!)
  form.append('public_id', vttPublicId)

  const res  = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/raw/upload`, { method: 'POST', body: form })
  LOG(`  upload API → ${res.status}`)
  if (!res.ok) {
    const body = await res.text()
    ERR(`  upload failed: ${res.status} — ${body}`)
    throw new Error(`VTT upload failed: ${res.status}`)
  }

  const data = await res.json() as { secure_url: string }
  vttCache.set(vttPublicId, data.secure_url)
  LOG(`  uploaded → ${data.secure_url}`)
  return data.secure_url
}
