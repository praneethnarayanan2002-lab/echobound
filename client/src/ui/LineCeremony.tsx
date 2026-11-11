import { Fragment, useEffect, useMemo, useState } from 'react';
import { PART_COLORS, PART_NAMES, buildPhrase } from '../audio/song';
import { SongPlayer } from '../audio/songPlayer';
import { vocalsFor } from '../audio/vocals';
import { backdrop } from '../scene/backdrop';
import { useGame } from '../state/store';
import { runeCircle } from '../vfx/magic';
import { stage } from '../vfx/stage';
import { MagicCircle } from './MagicCircle';

/**
 * A choice has just added a line to the song. A circle is inscribed, the line is written in
 * light and sung once with every part earned so far, and then it goes into the lantern.
 */
export function LineCeremony() {
  const cue = useGame((s) => s.ceremony);
  const songVoice = useGame((s) => s.settings.songVoice);
  const phrase = useMemo(() => (cue ? buildPhrase(cue.song, cue.motifId, vocalsFor(songVoice)) : null), [cue, songVoice]);
  const [sung, setSung] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!cue || !phrase) return;
    setSung(0); setLeaving(false);
    const player = new SongPlayer(phrase);
    void player.start();
    // In the scene itself, a circle of the part's color forms where the traveler stands.
    const at = backdrop.anchor('lantern');
    runeCircle(at.x, at.y + 60, PART_COLORS[cue.line.part], 130, 5.5);
    backdrop.pose('traveler', 'playing', 6);
    const starts = phrase.lines[0].syllables.map((s) => s.beat);
    let done = false, raf = 0, timer = 0, shown = 0;
    const finish = () => {
      if (done) return;
      done = true;
      setLeaving(true);
      player.stop();
      window.setTimeout(cue.onDone, 700);
    };
    const tick = () => {
      const beat = player.beat();
      let n = 0;
      while (n < starts.length && starts[n] <= beat) n++;
      if (n !== shown) { shown = n; setSung(n); }
      if (beat >= phrase.totalBeats) finish();
    };
    if (stage.keepAlive) timer = window.setInterval(tick, 16);
    else { const loop = () => { tick(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); finish(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { window.clearInterval(timer); cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey, true); player.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue]);

  if (!cue || !phrase) return null;
  const line = phrase.lines[0];
  const words = line.syllables.map((s, k) => (s.wordStart && k > 0 ? ' ' : '') + s.text).join('');
  return (
    <div className={`ceremony part-${cue.line.part} ${leaving ? 'leaving' : ''}`} role="status" aria-label={`A new line for your song: ${words}`}>
      <MagicCircle part={cue.line.part} className="ceremony-circle" />
      <p className="ceremony-kicker"><b>{PART_NAMES[cue.line.part]}</b> joins your song</p>
      <p className="ceremony-line song-line line-now" aria-hidden="true">
        {line.syllables.map((s, k) => (
          <Fragment key={k}>{s.wordStart && k > 0 ? ' ' : ''}<span className={`syl ${k < sung ? 'sung' : ''} ${k === sung - 1 ? 'latest' : ''}`}>{s.text}</span></Fragment>
        ))}
      </p>
      <p className="ceremony-note">{cue.line.note}</p>
    </div>
  );
}
