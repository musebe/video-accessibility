'use client'

import { useEffect, useRef, useState } from 'react'
import type { TranscriptLine } from '@/app/actions'

export type TranscriptStatus = 'idle' | 'pending' | 'ready' | 'no-speech' | 'error'

interface Props {
  lines:          TranscriptLine[]
  status:         TranscriptStatus
  currentTime?:   number
  onLinesChange?: (lines: TranscriptLine[]) => void
  onSeek?:        (time: number) => void
  applying?:      boolean
}

function fmtTime(secs: number): string {
  const m = Math.floor(secs / 60)
  const s = Math.floor(secs % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function getActiveIdx(lines: TranscriptLine[], t: number): number {
  for (let i = lines.length - 1; i >= 0; i--) {
    const w = lines[i].words
    if (w.length && w[0].start_time <= t) return i
  }
  return -1
}

export function TranscriptPanel({
  lines, status, currentTime = 0, onLinesChange, onSeek, applying,
}: Props) {
  const [editing, setEditing] = useState(false)
  const [draft,   setDraft]   = useState<TranscriptLine[]>([])
  const lineRefs  = useRef<(HTMLDivElement | null)[]>([])
  const prevIdx   = useRef(-1)

  const avgConf = lines.length
    ? Math.round(lines.reduce((s, l) => s + l.confidence, 0) / lines.length * 100)
    : 0
  const canEdit  = status === 'ready' && !!onLinesChange
  const activeIdx = (!editing && status === 'ready') ? getActiveIdx(lines, currentTime) : -1

  // Auto-scroll active line into view when it changes
  useEffect(() => {
    if (activeIdx !== prevIdx.current && activeIdx >= 0) {
      prevIdx.current = activeIdx
      lineRefs.current[activeIdx]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [activeIdx])

  function startEdit() {
    setDraft(lines.map(l => ({ ...l })))
    setEditing(true)
  }
  function cancelEdit() { setDraft([]); setEditing(false) }
  function saveEdit()   { onLinesChange?.(draft); setEditing(false); setDraft([]) }
  function updateLine(i: number, text: string) {
    setDraft(d => d.map((l, idx) => idx === i ? { ...l, transcript: text } : l))
  }

  return (
    <section className="transcript-panel" aria-label="AI-generated transcript">

      <div className="transcript-header">
        <h3 className="transcript-title">Transcription</h3>
        <div className="transcript-header-actions">
          {status === 'ready' && avgConf > 0 && (
            <span className="transcript-confidence">{avgConf}%</span>
          )}
          {canEdit && !editing && (
            <button className="transcript-action-btn" onClick={startEdit}>Edit</button>
          )}
          {editing && (
            <>
              <button
                className="transcript-action-btn transcript-save-btn"
                onClick={saveEdit}
                disabled={applying}
              >
                {applying ? 'Applying…' : 'Save & apply'}
              </button>
              <button className="transcript-action-btn transcript-cancel-btn" onClick={cancelEdit}>
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {status === 'idle' && (
        <p className="transcript-hint">Upload a video with speech to generate a live transcript.</p>
      )}

      {status === 'pending' && (
        <div className="transcript-pending" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Generating transcript — this may take a minute…
        </div>
      )}

      {status === 'no-speech' && (
        <p className="transcript-empty">No speech detected in this video.</p>
      )}

      {status === 'error' && (
        <p className="transcript-empty">Transcript generation failed.</p>
      )}

      {/* Synced line-by-line view */}
      {status === 'ready' && !editing && (
        <div className="transcript-sync-list" role="list">
          {lines.map((line, i) => {
            const startSec = line.words[0]?.start_time ?? 0
            const isActive = i === activeIdx
            const isPast   = i < activeIdx
            return (
              <div
                key={i}
                ref={el => { lineRefs.current[i] = el }}
                role="listitem"
                className={`transcript-sync-line${isActive ? ' active' : ''}${isPast ? ' past' : ''}`}
                onClick={() => onSeek?.(startSec)}
                aria-current={isActive ? 'true' : undefined}
                title={`Seek to ${fmtTime(startSec)}`}
              >
                <span className="transcript-sync-time" aria-hidden="true">
                  {fmtTime(startSec)}
                </span>
                <span className="transcript-sync-text">{line.transcript}</span>
              </div>
            )
          })}
        </div>
      )}

      {/* Edit mode */}
      {status === 'ready' && editing && (
        <div className="transcript-edit-area" role="region" aria-label="Edit transcript lines">
          {draft.map((line, i) => {
            const startSec = line.words[0]?.start_time ?? 0
            return (
              <div key={i} className="transcript-edit-row">
                <span className="transcript-edit-time" aria-hidden="true">
                  {fmtTime(startSec)}
                </span>
                <textarea
                  className="transcript-edit-input"
                  value={line.transcript}
                  onChange={e => updateLine(i, e.target.value)}
                  rows={2}
                  aria-label={`Line ${i + 1} at ${fmtTime(startSec)}`}
                />
              </div>
            )
          })}
          <p className="transcript-edit-hint">
            Edit text then &ldquo;Save &amp; apply&rdquo; to upload corrected captions.
          </p>
        </div>
      )}
    </section>
  )
}
