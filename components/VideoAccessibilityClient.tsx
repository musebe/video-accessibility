'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  uploadChaptersVttAction,
  triggerTranscriptionAction,
  getTranscriptAction,
  type TranscriptLine,
} from '@/app/actions'
import { VideoPlayer } from './VideoPlayer'
import { TranscriptPanel, type TranscriptStatus } from './TranscriptPanel'
import { WcagAuditPanel } from './WcagAuditPanel'
import { CaptionStylePicker, CAPTION_PRESETS } from './CaptionStylePicker'
import { type ChapterDef } from '@/lib/thumbnails'
import { runWcagAudit } from '@/lib/wcagAudit'

const LOG = (...a: unknown[]) => console.log('[VA]', ...a)

const CLOUD_NAME    = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME!
const UPLOAD_PRESET = 'ai-vision-demo-unsigned'
// Talking-head demo video — has audio narration, used as the preloaded example.
// auto_transcription + auto_chaptering were triggered on 2026-06-26.
const INITIAL_PID   = 'governance/uploads/b4pe9nqlkdpbnvokqepf'

const SINGLE_CHAPTER: ChapterDef[] = [{ time: 0, label: 'Full Video' }]

function fmtVttTime(secs: number): string {
  const h = Math.floor(secs / 3600).toString().padStart(2, '0')
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, '0')
  const s = Math.floor(secs % 60).toString().padStart(2, '0')
  return `${h}:${m}:${s}.000`
}

function generateUploadId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

function folderOf(pid: string): string {
  if (pid === INITIAL_PID) return 'video-accessibility/default'
  const parts = pid.split('/')
  return parts.slice(0, -1).join('/')
}

async function uploadVideoToCld(file: File, destPublicId: string): Promise<{ publicId: string }> {
  const form = new FormData()
  form.append('file', file)
  form.append('upload_preset', UPLOAD_PRESET)
  form.append('public_id', destPublicId)
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`, { method: 'POST', body: form })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Upload failed: ${res.status} — ${body}`)
  }
  const data = await res.json() as { public_id: string }
  return { publicId: data.public_id }
}

export function VideoAccessibilityClient() {
  const [publicId,         setPublicId]         = useState(INITIAL_PID)
  const [activeChapters,   setActiveChapters]   = useState<ChapterDef[]>(SINGLE_CHAPTER)
  const [chaptersUrl,      setChaptersUrl]      = useState<string | null>(null)
  const [transcriptionOn,  setTranscriptionOn]  = useState(true)
  const [chaptersOn,       setChaptersOn]       = useState(true)
  const [transcriptLines,  setTranscriptLines]  = useState<TranscriptLine[]>([])
  const [transcriptStatus, setTranscriptStatus] = useState<TranscriptStatus>('idle')
  const [captionUrl,       setCaptionUrl]       = useState<string | null>(null)
  const [currentChapter,   setCurrentChapter]   = useState(0)
  const [playerReady,      setPlayerReady]      = useState(false)
  const [uploading,        setUploading]        = useState(false)
  const [uploadError,      setUploadError]      = useState('')
  const [transcriptReady,  setTranscriptReady]  = useState(false)
  const [applyingCaptions, setApplyingCaptions] = useState(false)
  const [captionStyleId,   setCaptionStyleId]   = useState('default')
  const [currentTime,      setCurrentTime]      = useState(0)

  const isDefault = publicId === INITIAL_PID
  const pollRef   = useRef<ReturnType<typeof setInterval> | null>(null)
  const seekRef   = useRef<((time: number) => void) | null>(null)

  const auditResult = runWcagAudit({
    hasCaptions:         transcriptionOn && transcriptStatus === 'ready',
    captionUrl:          transcriptionOn && transcriptStatus === 'ready' ? `cld:${publicId}` : null,
    hasChapters:         chaptersOn && !!chaptersUrl,
    hasKeyboardControls: true,
    hasAudioDescription: transcriptStatus === 'ready',
    hasTranscript:       transcriptStatus === 'ready' || isDefault,
    playerLabel:         'Cloudinary video player',
    noAutoplay:          true,
    hasPauseControl:     true,
    hasVolumeControl:    true,
    hasContrastTheme:    true,
  })

  useEffect(() => {
    LOG('=== publicId changed ===', publicId)

    setActiveChapters(SINGLE_CHAPTER)
    setChaptersUrl(null)
    setTranscriptLines([])
    setTranscriptStatus('idle')
    setCaptionUrl(null)
    setTranscriptReady(false)
    setCurrentChapter(0)
    setPlayerReady(false)
    setCurrentTime(0)

    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }

    let cancelled = false

    // Poll for transcript for every video — default and uploaded alike.
    // Cloudinary generates .transcript + .vtt asynchronously after explicit() is called.
    setTranscriptStatus('pending')
    let elapsed = 0
    pollRef.current = setInterval(async () => {
      elapsed += 4_000
      if (elapsed > 300_000) {
        clearInterval(pollRef.current!); pollRef.current = null
        if (!cancelled) setTranscriptStatus('no-speech')
        return
      }
      try {
        const result = await getTranscriptAction(publicId)
        if (result && !cancelled) {
          clearInterval(pollRef.current!); pollRef.current = null
          LOG('transcript ready — lines:', result.lines.length)
          setTranscriptLines(result.lines)
          setTranscriptReady(true)
          setTranscriptStatus('ready')
        }
      } catch (err) { LOG('poll error:', err) }
    }, 4_000)

    // Trigger transcription for uploaded videos — the default video was pre-triggered.
    if (!isDefault) {
      triggerTranscriptionAction(publicId)
        .then(() => LOG('transcription triggered'))
        .catch(err => LOG('transcription trigger warn:', err))
    }

    return () => {
      cancelled = true
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicId])

  const handleChapterChange = useCallback((idx: number) => setCurrentChapter(idx), [])
  const handlePlayerReady   = useCallback(() => setPlayerReady(true), [])
  const handleTimeUpdate    = useCallback((t: number) => setCurrentTime(t), [])

  const handleChaptersDiscovered = useCallback((discovered: { time: number; label: string }[]) => {
    if (discovered.length === 0) return
    LOG('chapters from player textTracks:', discovered.map(c => c.label).join(', '))
    setActiveChapters(discovered)
  }, [])

  async function handleTranscriptLinesChange(edited: TranscriptLine[]) {
    setTranscriptLines(edited)
    setApplyingCaptions(true)
    try {
      let vtt = 'WEBVTT\n\n'
      edited.forEach(line => {
        const words = line.words
        if (!words.length) return
        const start = fmtVttTime(words[0].start_time)
        const end   = fmtVttTime(words[words.length - 1].end_time)
        vtt += `${start} --> ${end}\n${line.transcript}\n\n`
      })
      const captionId = `${folderOf(publicId)}/captions-corrected`
      const url = await uploadChaptersVttAction(vtt, captionId)
      setCaptionUrl(url)
      LOG('corrected captions applied:', url)
    } catch (err) {
      LOG('corrected captions upload error:', err)
    } finally {
      setApplyingCaptions(false)
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const uid     = generateUploadId()
    const destPid = `video-accessibility/${uid}/source`
    LOG(`upload start — ${file.name} | uid: ${uid}`)

    setUploading(true)
    setUploadError('')
    try {
      const { publicId: pid } = await uploadVideoToCld(file, destPid)
      LOG('upload complete — publicId:', pid)
      setPublicId(pid)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed'
      LOG('upload error:', msg)
      setUploadError(msg)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  return (
    <main className="page" aria-label="AI Transcription &amp; Chaptering Demo">

      {/* ── Header ─────────────────────────────────────────────────── */}
      <header className="page-header">
        <span className="page-eyebrow">Cloudinary AI · Native Transcription</span>
        <h1>AI Transcription &amp; Chaptering</h1>
        <p className="subtitle">
          Upload a video — Cloudinary generates a native transcript, serves paced subtitles
          with word highlighting, and gives you a live synced transcript panel.
        </p>
      </header>

      {/* ── Upload bar + toggles ────────────────────────────────────── */}
      <div className="upload-bar" role="region" aria-label="Video upload and settings">
        <label className="upload-btn">
          <svg className="upload-icon" width="15" height="15" viewBox="0 0 24 24"
               fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
          </svg>
          {uploading ? 'Uploading…' : 'Upload Video'}
          <input
            type="file" accept="video/*"
            className="upload-input"
            onChange={handleFileChange}
            disabled={uploading}
            aria-label="Upload video to Cloudinary"
          />
        </label>

        <div className="upload-now-playing">
          <span className="upload-now-label">Now playing</span>
          <code className="upload-pid">{publicId}</code>
        </div>

        <div className="feature-toggles" role="group" aria-label="Feature toggles">
          <button
            className={`toggle-btn${transcriptionOn ? ' active' : ''}`}
            onClick={() => setTranscriptionOn(p => !p)}
            aria-pressed={transcriptionOn}
          >
            Transcription {transcriptionOn ? 'On' : 'Off'}
          </button>
          <button
            className={`toggle-btn${chaptersOn ? ' active' : ''}`}
            onClick={() => setChaptersOn(p => !p)}
            aria-pressed={chaptersOn}
          >
            Chaptering {chaptersOn ? 'On' : 'Off'}
          </button>
        </div>

        {uploadError && <p className="upload-error" role="alert">{uploadError}</p>}
      </div>

      {/* ── Main layout ─────────────────────────────────────────────── */}
      <div className="layout">

        {/* Left: player */}
        <section className="player-section" aria-label="Video player">

          <VideoPlayer
            key={publicId}
            cloudName={CLOUD_NAME}
            publicId={publicId}
            chaptersUrl={chaptersUrl}
            captionUrl={transcriptionOn ? captionUrl : null}
            transcriptReady={transcriptionOn && transcriptReady}
            transcriptionOn={transcriptionOn}
            chaptersOn={chaptersOn}
            activeChapters={activeChapters}
            seekRef={seekRef}
            onChapterChange={handleChapterChange}
            onReady={handlePlayerReady}
            onChaptersDiscovered={handleChaptersDiscovered}
            onTimeUpdate={handleTimeUpdate}
          />

          {playerReady && (
            <div className="now-playing-bar" aria-live="polite" aria-atomic="true">
              <span className="now-chapter">{activeChapters[currentChapter]?.label}</span>
              <div className="now-playing-badges">
                <span className={`caption-badge status-${transcriptStatus}`}>
                  {transcriptStatus === 'pending'      ? '⏳ Transcribing…'
                    : transcriptStatus === 'ready'     ? '✓ Captions ready'
                    : transcriptStatus === 'no-speech' ? '— No speech'
                    : ''}
                </span>
              </div>
            </div>
          )}

          {/* Caption style injection */}
          {(() => {
            const s = CAPTION_PRESETS.find(p => p.id === captionStyleId) ?? CAPTION_PRESETS[0]
            const hasBg = s.bgColor !== 'transparent'
            return (
              <style>{`
                .player-wrapper .vjs-text-track-display {
                  font-size: ${s.fontSize} !important;
                  font-weight: ${s.fontWeight} !important;
                }
                .player-wrapper .vjs-text-track-cue,
                .player-wrapper .vjs-text-track-cue > *,
                .player-wrapper .vjs-text-track-cue-p {
                  background-color: ${s.bgColor} !important;
                  color: ${s.textColor} !important;
                  font-weight: ${s.fontWeight} !important;
                  border-radius: ${hasBg ? '4px' : '0'} !important;
                  text-shadow: 0 1px 5px rgba(0,0,0,0.95), 0 0 12px rgba(0,0,0,0.85) !important;
                  padding: ${hasBg ? '.1em .4em' : '0'} !important;
                }
              `}</style>
            )
          })()}

          {/* Caption style picker — visible when transcript ready */}
          {transcriptionOn && transcriptReady && (
            <CaptionStylePicker
              selected={captionStyleId}
              onChange={setCaptionStyleId}
            />
          )}

        </section>

        {/* Right: live synced transcript */}
        <aside className="sidebar" aria-label="Live transcript">
          <div className="transcript-sidebar-card">
            <TranscriptPanel
              lines={transcriptLines}
              status={transcriptStatus}
              currentTime={currentTime}
              onLinesChange={handleTranscriptLinesChange}
              onSeek={t => seekRef.current?.(t)}
              applying={applyingCaptions}
            />
          </div>

          {transcriptionOn && transcriptReady && (
            <div className="caption-style-card">
              <CaptionStylePicker
                selected={captionStyleId}
                onChange={setCaptionStyleId}
              />
            </div>
          )}
        </aside>
      </div>

      {/* ── WCAG Audit ──────────────────────────────────────────────── */}
      <WcagAuditPanel result={auditResult} />
    </main>
  )
}
