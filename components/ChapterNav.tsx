'use client'

import type { ChapterThumb } from '@/lib/thumbnails'

interface Props {
  chapters: ChapterThumb[]
  currentTime: number
  onSeek: (time: number) => void
}

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60)
  const s = Math.floor(secs % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function ChapterNav({ chapters, currentTime, onSeek }: Props) {
  const activeIndex = chapters.reduce((best, ch, i) => (currentTime >= ch.time ? i : best), 0)

  return (
    <nav aria-label="Video chapters" className="chapter-nav">
      <h2>Chapters</h2>
      <ol className="chapter-list" role="list">
        {chapters.map((ch, i) => (
          <li key={ch.time} className={`chapter-item ${i === activeIndex ? 'active' : ''}`}>
            <button
              className="chapter-btn"
              onClick={() => onSeek(ch.time)}
              aria-current={i === activeIndex ? 'true' : undefined}
              aria-label={`Jump to chapter: ${ch.label} at ${formatTime(ch.time)}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ch.url} alt={`Thumbnail for ${ch.label}`} className="chapter-thumb" width={160} height={90} loading="lazy" />
              <div className="chapter-meta">
                <span className="chapter-time">{formatTime(ch.time)}</span>
                <span className="chapter-label">{ch.label}</span>
              </div>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}
