import type { ChoiceView } from '../state/types';
import { choiceColor } from '../vfx/director';
import { hoverSparks } from '../vfx/magic';

const ICON: Record<string, string> = {
  accept_request: '✦', ask_then_accept: '❖', rescue_moth: '♥', follow_lantern: '◈', steady_pulse: '◈',
  answer_echo: '♥', ask_keeper: '♥', borrow_crystal: '◈', restore: '♪', remix: '✧', quiet: '☾',
};

export function ChoiceButton({ choice, index, disabled, onChoose }: {
  choice: ChoiceView; index: number; disabled: boolean;
  onChoose: (c: ChoiceView, at: { x: number; y: number }) => void;
}) {
  const tone = choice.kind === 'ending' ? `ending-${choice.id}` : choice.trustDelta ? 'trust' : choice.resonanceDelta ? 'resonance' : 'plain';
  const descId = `choice-desc-${choice.id}`;
  return (
    <button
      type="button"
      className={`choice choice-${tone} ${choice.locked ? 'choice-locked' : ''}`}
      disabled={disabled}
      aria-disabled={choice.locked || disabled}
      aria-describedby={descId}
      data-choice={choice.id}
      style={{ '--choice-i': index } as React.CSSProperties}
      onPointerEnter={(e) => {
        if (choice.locked || disabled) return;
        const r = e.currentTarget.getBoundingClientRect();
        hoverSparks(r.left + r.width / 2, r.top + 4, choiceColor(choice));
      }}
      onClick={(e) => {
        if (choice.locked) return;
        const r = e.currentTarget.getBoundingClientRect();
        onChoose(choice, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
    >
      <span className="choice-icon" aria-hidden="true">{choice.locked ? '🔒' : ICON[choice.id] ?? '✦'}</span>
      <span className="choice-body">
        <span className="choice-label">{choice.label}</span>
        <span className="choice-hint" id={descId}>
          {choice.locked ? choice.lockReason : choice.hint}
          {choice.requirement && !choice.locked ? ` ${choice.requirement}: met.` : ''}
        </span>
      </span>
      <span className="choice-foot">
        <span className="choice-effect">{choice.locked ? 'Locked' : choice.effectText}</span>
        <span className="choice-key" aria-hidden="true">{index + 1}</span>
      </span>
    </button>
  );
}
