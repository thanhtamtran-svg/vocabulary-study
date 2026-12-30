import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

// WCAG 2.x contrast of the design tokens in src/styles.css, in both themes.
// Text pairs must reach 4.5:1 (AA, normal text); component boundaries and the
// focus ring 3:1 (WCAG 1.4.11). If a pair fails, fix the colour in styles.css —
// do not lower the number here.

var css = readFileSync(fileURLToPath(new URL('../styles.css', import.meta.url)), 'utf8');

// Custom properties declared in the first `selector{...}` block.
function tokensOf(selector: string): Record<string, string> {
  var start = css.indexOf(selector + '{');
  if (start === -1) throw new Error('styles.css has no block: ' + selector);
  var open = start + selector.length;
  var end = css.indexOf('}', open);
  var body = css.slice(open + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');
  var out: Record<string, string> = {};
  body.split(';').forEach(decl => {
    var i = decl.indexOf(':');
    if (i === -1) return;
    var name = decl.slice(0, i).trim();
    if (name.indexOf('--') === 0) out[name] = decl.slice(i + 1).trim();
  });
  return out;
}

var light = tokensOf(':root');
// Dark inherits everything it does not override.
var dark = Object.assign({}, light, tokensOf('html[data-theme="dark"]'));
var themes: Record<string, Record<string, string>> = { light: light, dark: dark };

type RGBA = { r: number; g: number; b: number; a: number };

function parseColor(v: string): RGBA {
  var s = v.trim().toLowerCase();
  var hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (hex) {
    var h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  var rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(s);
  if (rgb) return { r: +rgb[1], g: +rgb[2], b: +rgb[3], a: rgb[4] === undefined ? 1 : +rgb[4] };
  throw new Error('cannot parse colour: ' + v);
}

// `top` painted over an opaque `under`.
function over(top: RGBA, under: RGBA): RGBA {
  return { r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a),
    b: top.b * top.a + under.b * (1 - top.a), a: 1 };
}

function luminance(c: RGBA) {
  var f = (v: number) => { var x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}

function ratio(a: RGBA, b: RGBA) {
  var la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// Resolve a token (or the literal "white") to a colour; translucent colours
// are composited over `base` (the surface they sit on).
function color(t: Record<string, string>, name: string, base?: RGBA): RGBA {
  var raw = name === 'white' ? '#FFFFFF' : t[name];
  if (!raw) throw new Error('styles.css has no token ' + name);
  var c = parseColor(raw);
  if (c.a < 1) {
    if (!base) throw new Error(name + ' is translucent and needs a surface');
    return over(c, base);
  }
  return c;
}

// fg on bg; `surface` is what a translucent bg tint is painted on.
function contrast(theme: string, fg: string, bg: string, surface?: string) {
  var t = themes[theme];
  var under = surface ? color(t, surface) : undefined;
  var bgc = color(t, bg, under);
  return ratio(color(t, fg, bgc), bgc);
}

var round2 = (x: number) => Math.round(x * 100) / 100;

// [foreground, background, surface under a translucent background]
var TEXT_PAIRS: [string, string, string?][] = [
  ['--text', '--bg'],
  ['--text', '--card'],
  ['--text-muted', '--bg'],
  ['--text-muted', '--card'],
  ['--text-muted', '--subtle-bg'],
  ['--text-faint', '--card'],
  ['--brand', '--card'],
  ['--brand', '--bg'],
  // status colours used as text on a card
  ['--success', '--card'],
  ['--warning', '--card'],
  ['--danger', '--card'],
  // status text on its own tinted background
  ['--success-text', '--success-bg'],
  ['--warning-text', '--warning-bg'],
  ['--danger-text', '--danger-bg'],
  ['--danger', '--danger-tint', '--card'],
  ['--brand', '--brand-tint', '--card'],
  ['--chip-text', '--chip-bg'],
  // primary button: .btn-primary{background:var(--brand);color:var(--on-tint)}
  ['--on-tint', '--brand'],
  ['--on-tint', '--brand-hover'],
];

var UI_PAIRS: [string, string][] = [
  ['--border-strong', '--card'],
  ['--focus', '--bg'],
  ['--focus', '--card'],
];

describe('styles.css tokens', () => {
  it('both theme blocks were found and parsed', () => {
    expect(Object.keys(light).length).toBeGreaterThan(40);
    expect(Object.keys(tokensOf('html[data-theme="dark"]')).length).toBeGreaterThan(30);
    expect(light['--bg']).toMatch(/^#/);
    expect(dark['--bg']).not.toBe(light['--bg']);
  });

  it('every token under test exists in light; dark overrides every colour it needs', () => {
    var names = new Set<string>();
    TEXT_PAIRS.forEach(p => p.forEach(n => n && names.add(n)));
    UI_PAIRS.forEach(p => p.forEach(n => names.add(n)));
    var darkOwn = tokensOf('html[data-theme="dark"]');
    names.forEach(n => {
      expect(light[n], n + ' (light)').toBeTruthy();
      expect(darkOwn[n], n + ' (dark override)').toBeTruthy();
    });
  });

  it('the contrast maths is right (reference values)', () => {
    var black = parseColor('#000'), white = parseColor('#FFFFFF');
    expect(ratio(black, white)).toBeCloseTo(21, 5);
    expect(ratio(white, white)).toBe(1);
    expect(round2(ratio(parseColor('#767676'), white))).toBe(4.54); // the classic AA boundary grey
    expect(over(parseColor('rgba(0,0,0,.5)'), white)).toEqual({ r: 127.5, g: 127.5, b: 127.5, a: 1 });
  });
});

describe.each(['light', 'dark'])('contrast — %s theme', (theme) => {
  it.each(TEXT_PAIRS)('text %s on %s is at least 4.5:1', (fg, bg, surface) => {
    var r = contrast(theme, fg, bg, surface);
    expect(r, theme + ': ' + fg + ' on ' + bg + ' = ' + round2(r) + ':1').toBeGreaterThanOrEqual(4.5);
  });

  it('primary button text: white or --on-tint on --brand is at least 4.5:1, and --on-tint is the better one used', () => {
    var onTint = contrast(theme, '--on-tint', '--brand');
    expect(onTint).toBeGreaterThanOrEqual(4.5);
    // The button uses --on-tint; it must not be the worse of the two choices.
    expect(onTint).toBeGreaterThanOrEqual(contrast(theme, 'white', '--brand') - 0.001);
  });

  it.each(UI_PAIRS)('UI %s against %s is at least 3:1', (fg, bg) => {
    var r = contrast(theme, fg, bg);
    expect(r, theme + ': ' + fg + ' on ' + bg + ' = ' + round2(r) + ':1').toBeGreaterThanOrEqual(3);
  });
});
