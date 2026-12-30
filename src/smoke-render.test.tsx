// Smoke test: every course's first screens render without throwing, for a
// new learner (setup screen) and for a learner with saved progress (Today's
// plan). It renders the real apps with the real course data on the server
// renderer, so no browser and no course password are involved.
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { prerender } from 'react-dom/static';

function memoryStorage() {
  var m: Record<string, string> = {};
  return {
    getItem: function(k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function(k, v) { m[k] = String(v); },
    removeItem: function(k) { delete m[k]; },
    clear: function() { m = {}; },
    key: function(i) { return Object.keys(m)[i] || null; },
    get length() { return Object.keys(m).length; },
  };
}

async function html(el) {
  var res = await prerender(el);
  var reader = res.prelude.getReader(), out = '', dec = new TextDecoder();
  for (;;) { var r = await reader.read(); if (r.done) break; out += dec.decode(r.value); }
  return out;
}

function dayKey(offset) {
  var d = new Date(); d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

beforeEach(function() {
  var ls = memoryStorage();
  vi.stubGlobal('localStorage', ls);
  vi.stubGlobal('window', { localStorage: ls, addEventListener: function() {}, removeEventListener: function() {},
    location: { hash: '', search: '', pathname: '/vocabulary-study/', href: 'http://localhost/vocabulary-study/' },
    matchMedia: function() { return { matches: false, addEventListener: function() {}, removeEventListener: function() {} }; },
    history: { pushState: function() {}, replaceState: function() {} }, speechSynthesis: undefined });
  vi.stubGlobal('Audio', function() { return { addEventListener: function() {}, pause: function() {}, play: function() { return Promise.resolve(); } }; });
  vi.stubGlobal('document', { documentElement: { setAttribute: function() {}, style: {} }, addEventListener: function() {},
    removeEventListener: function() {}, visibilityState: 'visible', querySelector: function() { return null; } });
});

describe('first screens render for every course', { timeout: 60000 }, function() {
  it('IELTS Speaking: setup screen for a new learner', async function() {
    var EnglishApp = (await import('./EnglishApp')).default;
    var out = await html(React.createElement(EnglishApp, { onHome: function() {} }));
    expect(out).toContain('IELTS Speaking');
    expect(out).toContain('Back to courses');
    expect(out).toContain('Choose a pace');
  });

  it('IELTS Speaking: Today\'s plan with saved progress and a review due', async function() {
    var progress = {};
    for (var i = 0; i < 8; i++) {
      progress[i] = { learned: true, confidence: 3, lastReview: dayKey(-5), reviews: [{ date: dayKey(-5), conf: 3, type: 'learn' }] };
    }
    localStorage.setItem('english_ielts', JSON.stringify({ lang: 'english', startDate: dayKey(-5), started: true,
      progress: progress, todayCompleted: { learnCount: 0, learnedBatches: [], reviews: {} }, completedDate: dayKey(-5) }));
    var EnglishApp = (await import('./EnglishApp')).default;
    var out = await html(React.createElement(EnglishApp, { onHome: function() {} }));
    expect(out).toContain('Today&#x27;s plan');
    expect(out).toMatch(/8 reviews? (are |is )?(due|ready)/i);
    // the old save was kept as a one-time safety copy before the new format
    expect(localStorage.getItem('english_ielts_pre_v2')).toBeTruthy();
  });

  it('German Vocabulary: setup screen and Today\'s plan', async function() {
    var { VOCAB_DATA } = await import('./vocab-data');
    var App = (await import('./App')).default;
    var out = await html(React.createElement(App, { onHome: function() {}, vocabData: VOCAB_DATA, variant: 'full', examData: null }));
    expect(out).toContain('German Vocabulary');
    expect(out).toContain('Choose a pace');
    localStorage.setItem('german1500', JSON.stringify({ startDate: dayKey(-3), started: true, progress: {},
      todayCompleted: { learnCount: 0, learnedBatches: [], reviews: {} }, completedDate: dayKey(-3) }));
    out = await html(React.createElement(App, { onHome: function() {}, vocabData: VOCAB_DATA, variant: 'full', examData: null }));
    expect(out).toContain('Today&#x27;s plan');
    expect(out).not.toContain('All reviews completed');
  });
});
