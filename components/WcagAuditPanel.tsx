import type { WcagAuditResult } from '@/lib/wcagAudit'

interface Props {
  result: WcagAuditResult
}

export function WcagAuditPanel({ result }: Props) {
  const scoreColor = result.score >= 85 ? '#22c55e' : result.score >= 60 ? '#f59e0b' : '#ef4444'

  return (
    <section className="wcag-panel" aria-label="WCAG 2.1 AA Accessibility Audit">
      <div className="wcag-header">
        <h2>Accessibility Audit</h2>
        <div className="wcag-score" style={{ color: scoreColor }}>
          <span>{result.score}</span>
          <span className="score-label">/ 100</span>
        </div>
      </div>
      <p className="wcag-summary">{result.passed} of {result.total} WCAG 2.1 A/AA criteria passed</p>
      <ul className="wcag-list" role="list">
        {result.criteria.map((c) => (
          <li key={c.id} className={`wcag-item ${c.pass ? 'pass' : 'fail'}`}>
            <span className="wcag-badge" aria-hidden="true">{c.pass ? '✓' : '✗'}</span>
            <div className="wcag-info">
              <strong>
                {c.id} — {c.title}
                <span className={`wcag-level level-${c.level.toLowerCase()}`}>{c.level}</span>
              </strong>
              <p>{c.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
