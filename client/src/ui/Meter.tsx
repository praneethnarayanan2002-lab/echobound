/** A score vessel: three segments of liquid light. Label and number carry the value, not color alone. */
export function Meter({ label, value, max = 3, kind }: { label: string; value: number; max?: number; kind: 'trust' | 'resonance' }) {
  return (
    <div className={`meter meter-${kind}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="meter-head">
        <span className="meter-icon" aria-hidden="true">{kind === 'trust' ? '♥' : '◈'}</span>
        <span className="meter-label">{label}</span>
        <span className="meter-value">{value} / {max}</span>
      </div>
      <div className="meter-vessel" data-meter={kind}>
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={`meter-seg ${i < value ? 'on' : ''}`} />
        ))}
      </div>
    </div>
  );
}
