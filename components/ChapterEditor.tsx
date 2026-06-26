'use client'

import type { ChapterDef } from '@/lib/thumbnails'

interface Props {
  chapters: ChapterDef[]
  onChange: (chapters: ChapterDef[]) => void
  onApply: () => void
  isApplying: boolean
}

function secsToStr(secs: number): string {
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = Math.floor(secs % 60)
  if (h > 0) {
    return [h, m, s].map(v => v.toString().padStart(2, '0')).join(':')
  }
  return [m, s].map(v => v.toString().padStart(2, '0')).join(':')
}

function strToSecs(str: string): number {
  const parts = str.split(':').map(v => parseInt(v, 10) || 0)
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return 0
}

export function ChapterEditor({ chapters, onChange, onApply, isApplying }: Props) {
  function updateLabel(i: number, label: string) {
    onChange(chapters.map((ch, idx) => idx === i ? { ...ch, label } : ch))
  }

  function handleTimeBlur(i: number, value: string) {
    const time = strToSecs(value)
    onChange(chapters.map((ch, idx) => idx === i ? { ...ch, time } : ch))
  }

  function addChapter() {
    const lastTime = chapters.length ? chapters[chapters.length - 1].time + 60 : 0
    onChange([...chapters, { time: lastTime, label: 'New Chapter' }])
  }

  function removeChapter(i: number) {
    onChange(chapters.filter((_, idx) => idx !== i))
  }

  return (
    <div className="chapter-editor">
      <h3 className="chapter-editor-title">Update Chapters</h3>

      <div className="chapter-editor-list">
        {chapters.map((ch, i) => (
          <div key={i} className="chapter-editor-row">
            <input
              className="chapter-time-input"
              defaultValue={secsToStr(ch.time)}
              onBlur={e => handleTimeBlur(i, e.currentTarget.value)}
              aria-label={`Chapter ${i + 1} start time`}
              placeholder="00:00"
            />
            <span className="chapter-sep" aria-hidden="true">|</span>
            <input
              className="chapter-label-input"
              value={ch.label}
              onChange={e => updateLabel(i, e.target.value)}
              aria-label={`Chapter ${i + 1} label`}
              placeholder="Chapter label"
            />
            <button
              className="chapter-delete-btn"
              onClick={() => removeChapter(i)}
              aria-label={`Remove chapter: ${ch.label}`}
              title="Remove chapter"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="chapter-editor-actions">
        <button className="chapter-add-btn" onClick={addChapter}>
          + ADD CHAPTER
        </button>
        <button
          className="chapter-apply-btn"
          onClick={onApply}
          disabled={isApplying || chapters.length === 0}
        >
          {isApplying ? 'Applying…' : 'APPLY TO UPDATE'}
        </button>
      </div>
    </div>
  )
}
