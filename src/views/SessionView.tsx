import React, { useEffect } from 'react';
import Flashcard from '../components/Flashcard';
import ConfidenceButtons, { ratingQuestion } from '../components/ConfidenceButtons';
import { stopSpeaking } from '../lib/speech';
import AiExplainBox from '../components/AiExplainBox';
import PatternCard, { PatternNotes, effectiveMode } from '../components/PatternCard';
import Icon from '../components/Icon';
import { explainOptsFor } from '../lib/api';
import { capitalize, pluralWord } from '../lib/text';
import { isDueOn } from '../lib/review';
import { parseDate } from '../lib/dates';

export var CARD_MODES = [
  { id: 'speak', label: 'Speak', icon: 'speak', desc: 'See the situation, say it in German, then check.' },
  { id: 'listen', label: 'Listen', icon: 'ear', desc: 'Hear the German first and work out what it means.' },
  { id: 'respond', label: 'Respond', icon: 'reply', desc: 'Hear a question and reply out loud.' },
];

export default React.memo(function SessionView({
  core, course, actions, prefs, media, ai, sessionWords, sessionType, currentIdx,
  flipped, setFlipped, rated, onNextExamCard, progress, cardMode, setCardMode, batchLabel,
  vietnameseDef, hideAiExplain
}: any) {
  var w = sessionWords[currentIdx];
  var isPattern = !!(w && w.meta && w.meta.pattern);
  var kind = sessionType.type;
  var isExam = kind === 'exam';
  var isLookup = kind === 'lookup';
  var isView = !rated;
  var total = sessionWords.length;
  var key = w.key !== undefined ? w.key : (w.idx >= 0 ? course.keyFor(w.idx) : null);
  var extras = core.extras;
  var note = key !== null && extras.notes[key] ? extras.notes[key].text : '';
  var ov = key !== null ? extras.imageOverrides[key] : null;
  var wordImage = ov && ov.none ? null : ov && ov.url ? { url: ov.url } : media.wordImage;
  var itemLabel = course.itemLabel;
  // What is really being practised on this card (a Respond session shows a
  // single sentence as Speak, and says so).
  var skill = isPattern ? effectiveMode(w, cardMode) : undefined;
  var picKey = !isPattern && key !== null && course.hasImages && prefs.images ? key : null;
  function setPicture(patch) {
    core.updateExtras(function(x) {
      var o = Object.assign({}, x.imageOverrides), next = Object.assign({}, o[picKey], patch);
      ['url', 'none', 'review'].forEach(function(f) { if (!next[f]) delete next[f]; });
      if (!next.url && !next.none && !next.review) delete o[picKey]; else o[picKey] = next;
      return Object.assign({}, x, { imageOverrides: o });
    });
  }

  // Quick Practice mixes due reviews with extra practice. Each card says
  // which it is before the learner rates it, and the buttons show a review
  // date only when the answer will really move one.
  var cardKind = kind;
  if (kind === 'quick' && core.session) {
    var given = core.session.answers.filter(function(a) { return a.pos === currentIdx; })[0];
    var planned = core.session.types && core.session.types[currentIdx];
    cardKind = given && given.type ? (given.type === 'practice' ? 'custom' : given.type)
      : planned === 'review' && isDueOn(progress[key], parseDate(core.todayKey)) ? 'review' : 'custom';
  }

  var title = isExam ? sessionType.title
    : kind === 'learn' ? (batchLabel(sessionType.batchIdx) || 'New ' + pluralWord(2, itemLabel))
    : kind === 'review' ? 'Review'
    : kind === 'custom' ? (sessionType.title || 'Extra practice')
    : kind === 'quick' ? 'Quick practice'
    : capitalize(itemLabel) + ' card';

  function flip() { setFlipped(!flipped); }

  // Keyboard: Enter / Space show the answer, 1-4 rate once it is showing.
  // Typing in a field and pressing a focused button keep their normal meaning.
  useEffect(function() {
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var t = e.target as HTMLElement;
      var tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (e.key >= '1' && e.key <= '4') {
        if (flipped && rated) { e.preventDefault(); core.rate(parseInt(e.key, 10)); }
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
        var btn = document.querySelector('[data-flip]') as HTMLElement | null;
        if (btn) { e.preventDefault(); btn.click(); }
      }
    }
    window.addEventListener('keydown', onKey);
    return function() { window.removeEventListener('keydown', onKey); };
  }, [flipped, rated, core.rate]);

  // After a rating the button that had focus is gone: put focus on the new
  // card's "show" button so the keyboard keeps working, without stealing it
  // from anything the learner deliberately focused.
  useEffect(function() {
    var a = document.activeElement;
    if (a && a !== document.body && document.body.contains(a)) return;
    var btn = document.querySelector('[data-flip]') as HTMLElement | null;
    if (btn) btn.focus({ preventScroll: true });
  }, [currentIdx, flipped]);

  var pct = Math.round(currentIdx / total * 100);
  var wp = key !== null ? progress[key] : null;

  return (
    <div className="app">
      <header className="session-header">
        <button type="button" onClick={actions.leave}
          aria-label={rated ? 'Exit. Your place is saved.' : 'Back'}>
          <Icon name="back" /><span>{rated ? 'Exit' : 'Back'}</span>
        </button>
        <h1 className="title" style={{color:'#fff',margin:0,fontFamily:'inherit'}}>{title}</h1>
        <span className="count" aria-label={'Card ' + (currentIdx + 1) + ' of ' + total}>
          {(currentIdx + 1) + ' / ' + total}
        </span>
      </header>

      <main className="content session-content">
        <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={currentIdx}
          aria-label={currentIdx + ' of ' + total + ' done'}>
          <div className="progress-fill" style={{width: pct + '%'}} />
        </div>

        {kind === 'custom' ? <p className="small muted center">
          Extra practice. It is recorded, but it does not change your review dates.
        </p> : null}
        {kind === 'quick' ? <p className="small muted center">
          {cardKind === 'review' ? 'Due for review: your answer sets its next review date.'
            : 'Extra practice: its review date stays as it is.'}
        </p> : null}

        {isPattern && setCardMode && !isExam && !w.meta.listenOnly ? <div className="seg-toggle" role="group" aria-label="Practice mode" style={{marginTop:'10px'}}>
          {CARD_MODES.map(function(m) {
            return <button type="button" key={m.id} className={cardMode === m.id ? 'active' : ''}
              aria-pressed={cardMode === m.id}
              onClick={function() {
                // A new mode is a new attempt: silence the audio and hide the answer.
                // The place in the session does not change.
                stopSpeaking();
                setCardMode(m.id); if (flipped) setFlipped(false);
                // Keep the keyboard flow: Enter should now reveal the card, not re-press this button.
                setTimeout(function() { var f = document.querySelector('[data-flip]') as HTMLElement | null; if (f) f.focus(); }, 60);
              }}>{m.label}</button>;
          })}
        </div> : null}
        {isPattern && cardMode === 'respond' && effectiveMode(w, cardMode) === 'speak' ? <p className="small muted center" style={{marginTop:'6px'}}>
          This sentence has no question to reply to, so it is a Speak card (and recorded as Speak).
        </p> : null}

        {isPattern ? <PatternCard word={w} flipped={flipped} onFlip={flip} mode={cardMode} turnKey={currentIdx} />
          : <Flashcard
              word={w} flipped={flipped} onFlip={flip}
              mode={kind === 'review' || kind === 'custom' || kind === 'quick' ? 'review' : 'learn'}
              wordIPA={media.wordIPA} defImage={ov ? null : media.defImage} wordExtras={media.wordExtras}
              progress={progress} wordImage={wordImage} imageLoading={ov ? false : media.imageLoading}
              lang={course.lang} vietnameseDef={vietnameseDef}
              onGenerateImage={course.hasImages && !ov ? media.onGenerateImage : null}
              showImages={prefs.images && course.hasImages !== false}
              hintShown={core.hintUsed} onHint={rated ? function() { core.setHintUsed(true); } : null}
              note={note}
            />}

        {flipped ? <>
          {isPattern ? <PatternNotes word={w} /> : null}
          {isPattern && note ? <div className="pattern-note"><strong>Your note: </strong>{note}</div> : null}
          {kind === 'learn' ? <p className="fc-invite">
            {isPattern ? 'Make it yours: swap in your own words and say the whole sentence out loud.'
              : <>Make it yours: say one sentence about your own life with <em lang={course.lang}>{w.german}</em>.</>}
          </p> : null}

          {isExam ? <button type="button" className="btn btn-primary" style={{margin:'14px 0'}} onClick={onNextExamCard}>
            {currentIdx < total - 1 ? 'Next card' : 'Finish'}
          </button> : isLookup ? <p className="center muted" style={{margin:'12px 0'}}>
            Close this tab to return to your exercise.
          </p> : isView ? <p className="center muted small" style={{margin:'12px 0'}}>
            Just looking: nothing is recorded from here.
          </p> : <>
            <p className="rate-q" id="rate-q">{ratingQuestion(skill, itemLabel)}</p>
            <ConfidenceButtons onRate={core.rate} wp={wp} todayKey={core.todayKey} kind={cardKind} skill={skill} />
          </>}
        </> : null}

        {rated ? <div className="session-foot">
          {core.canUndo ? <button type="button" className="linkish" onClick={function() { core.undo(); }}>
            <Icon name="undo" />Undo last answer</button> : <span />}
          {core.streakInRow >= 3 ? <span className="chip sage" role="status">
            {core.streakInRow + ' in a row'}</span> : null}
        </div> : null}

        {flipped && picKey !== null && (wordImage || ov) ? <details className="more">
          <summary>Something wrong with the picture?</summary>
          <div className="more-body">
            {ov && ov.review ? <p className="small muted">Flagged: you will find it under Settings, Manage pictures.</p> : null}
            <div className="btn-group">
              <button type="button" className="btn btn-secondary btn-sm" aria-pressed={!!(ov && ov.none)}
                onClick={function() { setPicture({ none: !(ov && ov.none) }); }}>{ov && ov.none ? 'Show the picture again' : 'Hide it on this card'}</button>
              <button type="button" className="btn btn-secondary btn-sm" aria-pressed={!!(ov && ov.review)}
                onClick={function() { setPicture({ review: !(ov && ov.review) }); }}>{ov && ov.review ? 'Remove the flag' : 'Flag it to check later'}</button>
            </div>
            <p className="small muted">To use a different picture, open Settings, then Manage pictures. Your place in this session is saved.</p>
          </div>
        </details> : null}

        {flipped && !hideAiExplain ? <details className="more" open={!!ai.aiExplanation}>
          <summary>{isPattern ? 'More ways to say it' : 'Explanation and examples'}</summary>
          <div className="more-body">
            <AiExplainBox
              word={w}
              aiExplanation={ai.aiExplanation} aiLoading={ai.aiLoading} aiError={ai.aiError} aiSaveStatus={ai.aiSaveStatus}
              setAiExplanation={ai.setAiExplanation} setAiLoading={ai.setAiLoading}
              setAiError={ai.setAiError} setAiSaveStatus={ai.setAiSaveStatus}
              lang={course.lang} explainOpts={explainOptsFor(w.meta)}
            />
          </div>
        </details> : null}
      </main>
    </div>
  );
})
