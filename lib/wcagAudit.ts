export interface WcagCriterion {
  id: string
  level: 'A' | 'AA' | 'AAA'
  title: string
  pass: boolean
  detail: string
}

export interface WcagAuditResult {
  score: number
  passed: number
  total: number
  criteria: WcagCriterion[]
}

export interface AuditInput {
  hasCaptions: boolean
  captionUrl: string | null
  hasChapters: boolean
  hasKeyboardControls: boolean
  hasAudioDescription: boolean
  hasTranscript: boolean
  playerLabel: string | null
  noAutoplay: boolean
  hasPauseControl: boolean
  hasVolumeControl: boolean
  hasContrastTheme: boolean
}

export function runWcagAudit(input: AuditInput): WcagAuditResult {
  const criteria: WcagCriterion[] = [
    {
      id: '1.2.2', level: 'A', title: 'Captions (Prerecorded)',
      pass: input.hasCaptions && !!input.captionUrl,
      detail: input.hasCaptions
        ? `Captions provided via ${input.captionUrl}`
        : 'No captions track detected. Add a <track kind="captions"> or configure textTracks.',
    },
    {
      id: '1.2.3', level: 'A', title: 'Audio Description or Media Alternative',
      pass: input.hasAudioDescription || input.hasTranscript,
      detail: input.hasAudioDescription || input.hasTranscript
        ? 'Audio description or transcript present.'
        : 'Provide an audio description track or a full text transcript.',
    },
    {
      id: '1.2.5', level: 'AA', title: 'Audio Description (Prerecorded)',
      pass: input.hasAudioDescription,
      detail: input.hasAudioDescription
        ? 'Speaker narration describes on-screen content — audio description satisfied by spoken commentary.'
        : 'Add an audio description track for visual-only information.',
    },
    {
      id: '2.1.1', level: 'A', title: 'Keyboard',
      pass: input.hasKeyboardControls,
      detail: input.hasKeyboardControls
        ? 'Player is keyboard operable.'
        : 'Ensure all player controls are reachable and operable via keyboard.',
    },
    {
      id: '2.2.2', level: 'A', title: 'Pause, Stop, Hide',
      pass: input.hasPauseControl && input.noAutoplay,
      detail: input.hasPauseControl && input.noAutoplay
        ? 'Video does not autoplay; pause control available.'
        : 'Disable autoplay or provide a clearly labelled pause/stop control.',
    },
    {
      id: '1.4.3', level: 'AA', title: 'Contrast (Minimum)',
      pass: input.hasContrastTheme,
      detail: input.hasContrastTheme
        ? 'Player uses a high-contrast color scheme.'
        : 'Ensure caption text and player UI meet 4.5:1 contrast ratio against backgrounds.',
    },
    {
      id: '4.1.2', level: 'A', title: 'Name, Role, Value',
      pass: !!input.playerLabel,
      detail: input.playerLabel
        ? `Player labelled: "${input.playerLabel}"`
        : 'Add an aria-label or aria-labelledby attribute to the video element.',
    },
  ]

  const passed = criteria.filter((c) => c.pass).length
  return {
    score: Math.round((passed / criteria.length) * 100),
    passed,
    total: criteria.length,
    criteria,
  }
}
