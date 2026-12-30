import React, { useState, useEffect } from 'react';
import { speakGerman } from '../lib/speech';
import { speakEnglish } from '../lib/english-speech';
import { germanArticle } from '../lib/text';
import Icon from './Icon';

// Word card for the German word courses and the English phrase course.
//
// Two ways of showing the same card:
//   learn  (first meeting)  word + picture on the front; the back gives the
//                           meaning first, then example and details.
//   review (recall)         only the word on the front. A hint is available
//                           on request and is noted with the rating.
// Only the visible side is in the page, so a screen reader can never read the
// answer early. Audio and "show the answer" are two separate buttons.

var GENDER_LABEL = { der: 'der · masculine', die: 'die · feminine or plural', das: 'das · neuter' };

function Picture({ image, loading, word, onGenerate, alt }) {
  if (image) return <div className="fc-pic"><img src={image.url} alt={alt || ''} /></div>;
  if (loading) return <div className="fc-pic empty" role="status">
    <div className="spinner" style={{width:'24px',height:'24px'}}></div>
    <span>{loading === 'generating' ? 'Creating a picture…' : 'Looking for a picture…'}</span>
  </div>;
  if (!onGenerate) return null;
  return <div className="fc-pic empty">
    <Icon name="image" />
    <span>No picture yet</span>
    <button type="button" className="btn btn-secondary btn-sm" onClick={onGenerate}
      aria-label={'Create a picture for ' + word.german}>Create a picture</button>
  </div>;
}

export default React.memo(function Flashcard({
  word, flipped, onFlip, mode, wordIPA, defImage, wordExtras, progress,
  wordImage, imageLoading, lang, vietnameseDef, onGenerateImage, showImages,
  hintShown, onHint, note
}: any) {
  var speak = lang === 'en' ? speakEnglish : speakGerman;
  // Example translation stays hidden until asked for, so the learner tries first.
  var [showTranslation, setShowTranslation] = useState(false);
  useEffect(function() { setShowTranslation(false); }, [word.german]);

  var isReview = mode === 'review';
  var article = lang === 'en' ? null : germanArticle(word.german);
  var picturesOn = showImages !== false;
  // Back picture: prefer the definition illustration, fall back to the word image.
  var backImage = picturesOn ? (defImage || wordImage) : null;
  var frontImage = picturesOn ? wordImage : null;
  var long = String(word.german).length > 18;
  var example = wordExtras && wordExtras.example;

  // Synonyms/antonyms: only words from this course, each with its meaning and
  // whether the learner has already practised it.
  function relatedRow(label, list) {
    if (!list || !list.length) return null;
    return <p className="small" style={{marginTop:'6px'}}>
      <strong>{label}: </strong>
      {list.map(function(r, i) {
        var p = progress && progress[String(r.german).toLowerCase().trim()];
        return <span key={r.wi}>
          {i > 0 ? ', ' : ''}
          <span lang="de">{r.german}</span>
          <span className="muted">{' (' + String(r.english).replace(/\s*\([^)]*\)/g, '') + (p && p.learned ? ', practised' : '') + ')'}</span>
        </span>;
      })}
    </p>;
  }

  var top = <div className="fc-top">
    <div className="fc-tags">
      <span className={'tag ' + word.typeClass}>{word.type}</span>
      {article ? <span className={'gender ' + article}>{GENDER_LABEL[article]}</span> : null}
      <span className="chip plain">{word.cat}</span>
    </div>
    <button type="button" className="icon-btn" aria-label={'Play the pronunciation of ' + word.german}
      onClick={function() { speak(word.german); }}><Icon name="volume" /></button>
  </div>;

  if (!flipped) {
    // Review hint: the picture when there is one, otherwise the example sentence.
    var hint = null;
    if (isReview && hintShown) {
      hint = frontImage ? <Picture image={frontImage} loading={false} word={word} onGenerate={null} alt="Picture hint" />
        : example ? <div className="fc-example" style={{textAlign:'left'}}><div className="de" lang={lang === 'en' ? 'en' : 'de'}>{example.de}</div></div>
        : <p className="small muted" style={{marginTop:'10px'}}>No hint is available for this one.</p>;
    }
    return <div className="fc">
      {top}
      <button type="button" className="fc-flip" data-flip="1" aria-expanded={false} onClick={onFlip}>
        <div className={'fc-word' + (long ? ' long' : '')} lang={lang === 'en' ? 'en' : 'de'}>{word.german}</div>
        {wordIPA ? <div className="fc-ipa">{'/' + wordIPA + '/'}</div> : null}
        {!isReview && picturesOn ? <Picture image={frontImage} loading={imageLoading} word={word} onGenerate={null} alt="" /> : null}
        <div className="fc-hint"><Icon name="eye" />{isReview ? 'Try to recall it, then show the answer' : 'Show the meaning'}</div>
      </button>
      {isReview ? <div style={{padding:'0 18px 16px',textAlign:'center'}}>
        {hint}
        {!hintShown && onHint ? <button type="button" className="linkish" onClick={onHint}>
          <Icon name="bulb" />Show a hint</button> : null}
      </div> : null}
    </div>;
  }

  return <div className="fc turn">
    {top}
    <div className="fc-back" aria-live="polite">
      <div className={'fc-layout' + (picturesOn && lang !== 'en' || backImage ? ' has-pic' : '')}>
        <div>
          <div className="fc-meaning">{word.english}</div>
          {vietnameseDef ? <div className="fc-vi" lang="vi">{vietnameseDef}</div> : null}
          <div className="fc-headword">
            <span lang={lang === 'en' ? 'en' : 'de'}>{word.german}</span>
            {wordIPA ? <span className="fc-ipa" style={{marginTop:0}}>{'/' + wordIPA + '/'}</span> : null}
          </div>
          {example ? <div className="fc-example">
            <div className="row" style={{alignItems:'flex-start'}}>
              <div className="de grow" lang="de">{example.de}</div>
              <button type="button" className="icon-btn" aria-label="Play the example sentence"
                onClick={function() { speak(example.de); }}><Icon name="volume" /></button>
            </div>
            {showTranslation
              ? <div className="en">{example.en}</div>
              : <button type="button" className="linkish" style={{minHeight:'36px',padding:'4px 0'}}
                  onClick={function() { setShowTranslation(true); }}>Show the translation</button>}
          </div> : null}
          {note ? <div className="fc-example"><div className="small"><strong>Your note: </strong>{note}</div></div> : null}
        </div>
        {picturesOn && (backImage || lang !== 'en')
          ? <Picture image={backImage} loading={imageLoading} word={word} onGenerate={lang === 'en' ? null : onGenerateImage} alt="" />
          : null}
      </div>
      {wordExtras && ((wordExtras.synonyms && wordExtras.synonyms.length) || (wordExtras.antonyms && wordExtras.antonyms.length))
        ? <details className="more">
            <summary>Related words in this course</summary>
            <div className="more-body">
              {relatedRow('Similar', wordExtras.synonyms)}
              {relatedRow('Opposite', wordExtras.antonyms)}
            </div>
          </details> : null}
      <div style={{textAlign:'center',marginTop:'8px'}}>
        <button type="button" className="linkish" data-flip="1" aria-expanded={true} onClick={onFlip}>Hide the answer</button>
      </div>
    </div>
  </div>;
});
