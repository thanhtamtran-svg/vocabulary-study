import React, { useEffect, useRef, useState } from 'react';
import { speakPattern, stopSpeaking } from '../lib/speech';
import Icon from './Icon';

// Flashcard for the Hören & Sprechen A1 sentence-pattern course.
//
// Three ways to practise the same sentence (the learner picks one):
//   speak   (default) front = English situation; say it in German, check by
//           ear without flipping, then reveal the text. No autoplay.
//   listen  the German plays first with its text hidden; the learner works
//           out the meaning, may reveal the text, then flips.
//   respond for two-turn exchanges: the first turn plays, the learner answers
//           aloud, then reveals a model reply. Single sentences fall back to
//           speak.
// Listen-only announcements are always listen. Nothing here records or
// scores the learner's voice: the microphone is never used.
// Only the visible face is in the page, so a screen reader cannot read the
// answer before it is revealed.
//
// Notes (grammar trap, swap-ins, everyday wording, tracks) live under the
// card in PatternNotes so the fixed-height card never overflows.

var FORMAL_LABEL = { du: 'to a friend · du', Sie: 'formal · Sie', ihr: 'to a group · ihr' };

// "[slot]" -> highlighted span; everything else plain text.
export function renderSlots(text, keyPrefix) {
  var out = [];
  var re = /\[([^\]]*)\]/g, last = 0, m, i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    var shown = m[1].split(' / ')[0];
    out.push(<span key={keyPrefix + i++} className="pattern-slot">{shown || '…'}</span>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

// One dialogue turn per line; single sentences stay one line.
function Lines({ text, keyPrefix }) {
  var turns = String(text).split(/\s+—\s+/);
  return <>{turns.map(function(t, i) {
    return <div key={keyPrefix + i} className={turns.length > 1 ? 'pattern-turn' : undefined}>
      {turns.length > 1 ? <span className="pattern-turn-mark">{i % 2 === 0 ? 'A' : 'B'}</span> : null}
      <span>{renderSlots(t, keyPrefix + i + '_')}</span>
    </div>;
  })}</>;
}

// What the app plays by itself when a card appears ('' = stay silent).
export function effectiveMode(word, mode) {
  var meta = (word && word.meta) || {};
  if (meta.exam) return 'exam';
  if (meta.listenOnly) return 'listen';
  if (mode === 'respond') return meta.turns && meta.turns.length >= 2 ? 'respond' : 'speak';
  return mode === 'listen' ? 'listen' : 'speak';
}
export function respondPrompt(word, mode) {
  var meta = (word && word.meta) || {};
  var m = effectiveMode(word, mode);
  if (m === 'listen') return meta.pattern || word.german;
  if (m === 'respond') return meta.turns[0];
  return '';
}

function AudioButtons({ text, primary, slow, times }: { text: string; primary: string; slow?: boolean; times?: boolean }) {
  var cancelRef = useRef(null);
  function stop() { if (cancelRef.current) cancelRef.current(); cancelRef.current = null; stopSpeaking(); }
  useEffect(function() { return function() { if (cancelRef.current) cancelRef.current(); }; }, [text]);
  function play(opts) { stop(); cancelRef.current = speakPattern(text, opts); }
  return <div className="pattern-audio">
    <button type="button" className="pattern-audio-btn" onClick={function() { play({}); }}>
      <Icon name="volume" />{primary}</button>
    {slow !== false ? <button type="button" className="pattern-audio-btn" aria-label="Play slowly"
      onClick={function() { play({ slow: true }); }}>Slow</button> : null}
    {times ? <button type="button" className="pattern-audio-btn" aria-label="Play three times with pauses, to repeat along"
      onClick={function() { play({ times: 3 }); }}><Icon name="repeat" />{'3 times'}</button> : null}
    <button type="button" className="pattern-audio-btn quiet" aria-label="Stop the audio" onClick={stop}>
      <Icon name="stop" />Stop</button>
  </div>;
}

// Goethe A1 Sprechen practice: the front looks like the exam sheet — task
// title and instruction in German, then the card itself: Teil 2 a plain
// black-ruled "Thema" word card, Teil 3 a picture card.
var EXAM_TASK = {
  2: 'Ask a question with this word, then answer it',
  3: 'Ask for this politely, then react'
};
var EXAM_SHEET = {
  2: { title: 'Um Informationen bitten und Informationen geben.',
       task: 'Stellen Sie zu der Karte eine einfache Frage und antworten Sie.' },
  3: { title: 'Bitten formulieren und darauf reagieren.',
       task: 'Formulieren Sie zu der Karte eine Bitte und reagieren Sie.' }
};

function ExamCard({ exam }) {
  return <div className="exam-card">
    {exam.teil === 2 ? <div className="exam-card-head">{'Thema: ' + exam.thema}</div> : null}
    {exam.teil === 3 ? <div className="exam-card-body">
      <div className="exam-card-pic" aria-hidden="true">{exam.pic}</div>
      <div className="exam-card-hint">{exam.card}</div>
    </div> : <div className="exam-card-body exam-card-word">{exam.card}</div>}
  </div>;
}

export default React.memo(function PatternCard({ word, flipped, onFlip, mode, turnKey }:
  { word: any; flipped: boolean; onFlip: () => void; mode: string; turnKey?: any }) {
  var meta = word.meta || {};
  var m = effectiveMode(word, mode);
  var pattern = meta.pattern || word.german;
  var formal = meta.formal ? FORMAL_LABEL[meta.formal] : null;
  var meaning = String(meta.cue || word.english).replace(/[[\]]/g, '');
  // Listen mode: the German text stays hidden until the learner asks for it.
  var [textShown, setTextShown] = useState(false);
  useEffect(function() { setTextShown(false); }, [word.german, turnKey]);

  function reveal() {
    // Showing the German side for the first time in a speaking mode: play it once.
    if (!flipped && (m === 'speak' || m === 'exam')) speakPattern(pattern);
    if (!flipped && m === 'respond') speakPattern(meta.turns.slice(1).join(' '));
    onFlip();
  }

  var chips = <div className="pattern-chips">
    <span className={'tag ' + word.typeClass}>{word.type}</span>
    {formal ? <span className="pattern-chip">{formal}</span> : null}
    <span className="chip plain">{word.cat}</span>
  </div>;

  var flipLabel = flipped ? 'Hide the answer'
    : m === 'listen' ? 'Show the meaning' : m === 'respond' ? 'Show a model reply' : 'Show the German';

  var front;
  if (m === 'exam') {
    front = <>
      <div className="exam-sheet">
        <div className="exam-sheet-teil">{'Teil ' + meta.exam.teil}</div>
        <div lang="de">{EXAM_SHEET[meta.exam.teil].title}</div>
        <div className="exam-sheet-task" lang="de">{EXAM_SHEET[meta.exam.teil].task}</div>
        <div className="pattern-prompt" style={{marginTop:'8px'}}>{EXAM_TASK[meta.exam.teil]}</div>
      </div>
      <ExamCard exam={meta.exam} />
    </>;
  } else if (m === 'listen') {
    front = <>
      <div className="pattern-prompt">Listen. What does it mean?</div>
      <AudioButtons text={pattern} primary="Play" times={true} />
      {textShown
        ? <div className="pattern-german" lang="de"><Lines text={pattern} keyPrefix="f" /></div>
        : <button type="button" className="linkish" onClick={function() { setTextShown(true); }}>
            <Icon name="eye" />Show the German text</button>}
    </>;
  } else if (m === 'respond') {
    front = <>
      <div className="pattern-prompt">Listen, then reply out loud</div>
      <AudioButtons text={meta.turns[0]} primary="Play the question" />
      {textShown
        ? <>
            <div className="pattern-german small" lang="de">{renderSlots(meta.turns[0], 'q')}</div>
            <div className="pattern-meaning">{meaning.split(/\s+—\s+/)[0]}</div>
          </>
        : <button type="button" className="linkish" onClick={function() { setTextShown(true); }}>
            <Icon name="eye" />Show the question text</button>}
    </>;
  } else {
    front = <>
      <div className="pattern-prompt">Say it in German, then check</div>
      <div className="pattern-cue"><Lines text={meta.cue || word.english} keyPrefix="c" /></div>
      <AudioButtons text={pattern} primary="Check by ear" />
    </>;
  }

  var back = <div aria-live="polite">
    {m === 'listen' ? <>
      <div className="pattern-meaning big">{meaning}</div>
      <div className="pattern-german small" lang="de"><Lines text={pattern} keyPrefix="b" /></div>
    </> : <>
      <div className="pattern-german" lang="de"><Lines text={pattern} keyPrefix="g" /></div>
      <div className="pattern-meaning">{meaning}</div>
    </>}
    <AudioButtons text={pattern} primary="Play" times={true} />
    {m === 'respond' ? <p className="small muted center" style={{marginTop:'8px'}}>
      This is one model reply. Any answer that fits is fine.</p> : null}
  </div>;

  return (
    <div className={'fc pattern-card' + (flipped ? ' turn' : '')} key={flipped ? 'b' : 'f'}>
      <div className="fc-top">{chips}</div>
      <div className="pattern-face">{flipped ? back : front}</div>
      <div className="pattern-reveal">
        <button type="button" className={'btn ' + (flipped ? 'btn-ghost btn-sm' : 'btn-primary')} data-flip="1"
          aria-expanded={flipped} onClick={reveal}>
          {flipLabel}
        </button>
      </div>
    </div>
  );
});

// Under-card notes, shown once the card is flipped.
export function PatternNotes({ word }) {
  var meta = word.meta || {};
  var swaps = (meta.slots || []).filter(function(s) { return s.alts && s.alts.length; }).slice(0, 2);
  var emptySlot = (meta.slots || []).some(function(s) { return !s.value; });
  var src = [];
  if (meta.tracks && meta.tracks.length) src.push('Track ' + meta.tracks.join(', '));
  if (meta.lektion && meta.lektion.length) src.push('Schritte L' + meta.lektion.join(', L'));
  if (meta.source === 'extra') src.push('not in the audio');
  if (meta.exam) src.push('Goethe A1 Sprechen Teil ' + meta.exam.teil + ' practice');
  return <div className="pattern-notes">
    {meta.exam ? <div className="pattern-note">
      <strong>{'Exam tip: '}</strong>{meta.exam.teil === 2
        ? 'your question must use the word on the card (the word alone does not count). Any correct question is fine — this is one model.'
        : 'make a real request (Können Sie / Kannst du … bitte …? or Geben Sie mir bitte …), not just the word. Your partner may say yes or no — both count.'}
    </div> : null}
    {swaps.length ?<div className="pattern-note">
      <strong>{'Swap in your own words: '}</strong>
      {swaps.map(function(s, i) {
        return <span key={i}>{i > 0 ? ' · ' : ''}<span className="pattern-slot">{s.value}</span>
          {' → ' + s.alts.slice(0, 3).join(', ')}</span>;
      })}
    </div> : emptySlot ? <div className="pattern-note">
      <strong>{'Swap in your own words: '}</strong>{'fill the … with something true for you, and say it aloud.'}
    </div> : null}
    {meta.alts && meta.alts.length ? <div className="pattern-note">
      <strong>{'Also: '}</strong>{meta.alts.join(' / ')}
    </div> : null}
    {meta.also ? <div className="pattern-note">
      <strong>{'In daily life: '}</strong>{meta.also.text}
      {meta.also.note ? <span className="pattern-note-faint">{' — ' + meta.also.note}</span> : null}
    </div> : null}
    {meta.note ? <div className="pattern-note">
      <strong>{'Grammar: '}</strong>{meta.note.rule}
      {meta.note.example ? <span className="pattern-note-faint">{' — e.g. ' + meta.note.example}</span> : null}
    </div> : null}
    {src.length ? <div className="pattern-source">{src.join(' · ')}</div> : null}
  </div>;
}
