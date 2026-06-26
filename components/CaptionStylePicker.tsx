'use client'

export interface CaptionStyle {
  id:         string
  label:      string
  bgColor:    string
  textColor:  string
  fontSize:   string
  fontWeight: string
}

export const CAPTION_PRESETS: CaptionStyle[] = [
  { id: 'default',      label: 'Default',       bgColor: 'transparent',      textColor: '#ffffff', fontSize: '1.05em', fontWeight: '600' },
  { id: 'subtle',       label: 'Subtle bg',     bgColor: 'rgba(0,0,0,0.55)', textColor: '#ffffff', fontSize: '1.05em', fontWeight: '600' },
  { id: 'yellow',       label: 'Yellow',        bgColor: 'transparent',      textColor: '#fde047', fontSize: '1.05em', fontWeight: '700' },
  { id: 'cyan',         label: 'Cyan',          bgColor: 'transparent',      textColor: '#22d3ee', fontSize: '1.05em', fontWeight: '700' },
  { id: 'large',        label: 'Large',         bgColor: 'rgba(0,0,0,0.6)',  textColor: '#ffffff', fontSize: '1.5em',  fontWeight: '700' },
  { id: 'highcontrast', label: 'High contrast', bgColor: '#000000',          textColor: '#ffff00', fontSize: '1.2em',  fontWeight: '700' },
]

interface Props {
  selected:  string
  onChange:  (id: string) => void
  disabled?: boolean
}

export function CaptionStylePicker({ selected, onChange, disabled }: Props) {
  return (
    <div className="caption-style-picker" role="group" aria-label="Caption style">
      <span className="caption-style-label">Caption style</span>
      <div className="caption-style-options">
        {CAPTION_PRESETS.map(p => (
          <button
            key={p.id}
            className={`caption-style-swatch${selected === p.id ? ' active' : ''}`}
            style={{
              background: p.bgColor === 'transparent'
                ? 'repeating-conic-gradient(#334155 0% 25%,#1e293b 0% 50%) 0 0/8px 8px'
                : p.bgColor,
              color:      p.textColor,
              fontWeight: p.fontWeight,
            }}
            onClick={() => onChange(p.id)}
            disabled={disabled}
            aria-pressed={selected === p.id}
            title={p.label}
          >
            Cc
          </button>
        ))}
      </div>
    </div>
  )
}
