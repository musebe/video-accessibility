'use client'

import { useEffect, useRef } from 'react'
import 'cloudinary-video-player/cld-video-player.min.css'
import type { ChapterDef } from '@/lib/thumbnails'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Player = any

const LOG = (...a: unknown[]) => console.log('[Player]', ...a)

interface Props {
  cloudName:            string
  publicId:             string
  chaptersUrl:          string | null
  captionUrl:           string | null    // corrected captions URL set after user edits; null = use native
  transcriptReady:      boolean          // .transcript confirmed ready via Admin API
  transcriptionOn:      boolean
  chaptersOn:           boolean
  activeChapters:       ChapterDef[]
  seekRef?:             React.MutableRefObject<((time: number) => void) | null>
  onChapterChange:      (idx: number) => void
  onReady:              () => void
  onChaptersDiscovered?: (chapters: { time: number; label: string }[]) => void
  onTimeUpdate?:         (time: number) => void
}

function chapterIdx(time: number, chapters: ChapterDef[]): number {
  let idx = 0
  for (let i = 0; i < chapters.length; i++) {
    if (time >= chapters[i].time) idx = i
  }
  return idx
}

export function VideoPlayer({
  cloudName, publicId, chaptersUrl, captionUrl, transcriptReady, transcriptionOn, chaptersOn,
  activeChapters, seekRef, onChapterChange, onReady, onChaptersDiscovered, onTimeUpdate,
}: Props) {
  const videoRef    = useRef<HTMLVideoElement>(null)
  const playerRef   = useRef<Player>(null)
  const chIdxRef    = useRef(0)
  const chaptersRef = useRef(activeChapters)

  useEffect(() => { chaptersRef.current = activeChapters }, [activeChapters])

  // Refs so the init closure always reads the latest prop values without stale captures
  const transcRef         = useRef(transcriptionOn)
  const transRdyRef       = useRef(transcriptReady)
  const chOnRef           = useRef(chaptersOn)
  const chUrlRef          = useRef(chaptersUrl)
  const capUrlRef         = useRef(captionUrl)
  const onChapsDiscRef    = useRef(onChaptersDiscovered)
  const onTimeUpdateRef   = useRef(onTimeUpdate)
  const lastTimeCallRef   = useRef(0)

  useEffect(() => { onChapsDiscRef.current  = onChaptersDiscovered }, [onChaptersDiscovered])
  useEffect(() => { onTimeUpdateRef.current = onTimeUpdate },         [onTimeUpdate])

  function buildSource(
    transOn:    boolean,
    transReady: boolean,
    chOn:       boolean,
    chUrl:      string | null,
    capUrl:     string | null,
  ): Record<string, unknown> {
    const opts: Record<string, unknown> = {}

    if (transOn) {
      if (capUrl) {
        // User applied corrected captions — explicit versioned VTT URL
        opts.textTracks = {
          subtitles: [{ label: 'English', default: true, url: capUrl }],
        }
      } else if (transReady) {
        // Transcript confirmed ready: player discovers {publicId}.transcript natively.
        // maxWords enables paced subtitles; wordHighlight adds karaoke-style timing.
        opts.textTracks = {
          subtitles: [{ label: 'English', default: true, maxWords: 5, wordHighlight: true }],
          options:   { wordHighlightStyle: { color: '#818cf8' } },
        }
      }
    }

    if (chOn) {
      // With URL: explicit chapters VTT (default video or user-applied).
      // Without URL: player discovers {publicId}-chapters.vtt or triggers AI generation.
      opts.chapters = chUrl ? { url: chUrl } : true
    }

    LOG('buildSource →', JSON.stringify(opts, null, 2))
    return opts
  }

  // Init player once on mount — parent remounts via key={publicId} on video change
  useEffect(() => {
    let cancelled = false

    const doInit = (mod: { videoPlayer?: Player; default?: Player }) => {
      if (cancelled) return
      const cldVideoPlayer = mod.videoPlayer ?? mod.default

      const el = videoRef.current
      if (!el || !document.body.contains(el)) { LOG('element not in DOM'); return }

      LOG(`init — publicId: ${publicId}`)
      const p: Player = cldVideoPlayer(el, {
        cloud_name:     cloudName,
        controls:       true,
        fluid:          true,
        aspectRatio:    '16:9',
        seekThumbnails: true,
        showLogo:       false,
        chaptersButton: true,
        colors: { base: '#1e293b', accent: '#6366f1', text: '#f8fafc' },
      }, () => { LOG('player ready'); onReady() })

      p.on('timeupdate', () => {
        const t   = p.currentTime() as number
        const idx = chapterIdx(t, chaptersRef.current)
        if (idx !== chIdxRef.current) {
          chIdxRef.current = idx
          onChapterChange(idx)
        }
        // Throttle transcript sync to ~4 Hz — enough to feel real-time, avoids flooding
        const now = Date.now()
        if (now - lastTimeCallRef.current >= 250) {
          lastTimeCallRef.current = now
          onTimeUpdateRef.current?.(t)
        }
      })

      if (seekRef) {
        seekRef.current = (t: number) => { try { p.currentTime(t) } catch (_) {} }
      }

      // Poll the player's textTracks every 3 s until a chapters track with cues appears.
      // The Cloudinary player adds the AI-generated chapters track asynchronously —
      // using textTracks() is more reliable than polling the Admin API for a raw file.
      let chapsAttempts = 0
      const discoverChapters = () => {
        if (cancelled) return
        chapsAttempts++
        if (chapsAttempts > 120) return // stop after ~6 min
        try {
          const trackList = (p.textTracks?.() as TextTrackList | undefined)
          if (trackList) {
            for (let i = 0; i < trackList.length; i++) {
              const track = trackList[i]
              if (track.kind === 'chapters') {
                const cues = track.cues
                if (cues && cues.length > 0) {
                  const chaps: { time: number; label: string }[] = []
                  for (let j = 0; j < cues.length; j++) {
                    chaps.push({
                      time:  cues[j].startTime,
                      label: (cues[j] as VTTCue).text ?? `Chapter ${j + 1}`,
                    })
                  }
                  LOG(`textTracks: discovered ${chaps.length} chapter(s)`)
                  onChapsDiscRef.current?.(chaps)
                  return
                }
              }
            }
          }
        } catch (_) {}
        setTimeout(discoverChapters, 3000)
      }
      setTimeout(discoverChapters, 2000)

      playerRef.current = p
      const src = buildSource(
        transcRef.current, transRdyRef.current,
        chOnRef.current,  chUrlRef.current, capUrlRef.current,
      )
      LOG(`initial source(${publicId})`)
      p.source(publicId, src)
    }

    import('cloudinary-video-player/full').then(doInit).catch(LOG)

    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // empty — parent controls remount via key={publicId}

  // Re-source when any source-affecting prop changes
  useEffect(() => {
    transcRef.current   = transcriptionOn
    transRdyRef.current = transcriptReady
    chOnRef.current     = chaptersOn
    chUrlRef.current    = chaptersUrl
    capUrlRef.current   = captionUrl

    const p = playerRef.current
    if (!p) return

    LOG(`re-source — transOn:${transcriptionOn} transReady:${transcriptReady} capUrl:${captionUrl} chOn:${chaptersOn} chUrl:${chaptersUrl}`)
    p.source(publicId, buildSource(transcriptionOn, transcriptReady, chaptersOn, chaptersUrl, captionUrl))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transcriptionOn, transcriptReady, chaptersOn, chaptersUrl, captionUrl])

  // Dispose on unmount
  useEffect(() => {
    return () => { try { playerRef.current?.dispose(); LOG('disposed') } catch (_) {} }
  }, [])

  return (
    <div className="player-wrapper">
      <video
        ref={videoRef}
        id="video-player"
        className="cld-video-player cld-video-player-skin-dark"
        aria-label="Cloudinary video player"
      />
    </div>
  )
}
