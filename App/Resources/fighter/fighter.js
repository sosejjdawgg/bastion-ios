/*
 * The stickman above the search bar. He is Bastion; the pixel creatures that fly at him are trackers (eyes and
 * cookies) and malware (bugs and skulls). Drawn with three.js (three.min.js, bundled) — nothing here touches the network.
 *
 * How it works: every move is a list of key poses. The planner strings moves into combos a few seconds ahead, works
 * out where the fist or foot will be at the moment of impact, and launches a creature timed to arrive exactly there.
 *
 * The look is 1980s pixel art done with today's tools. The scene is drawn onto a canvas of two-point pixels, with
 * sprite outlines and ordered dithering in a tiny palette, then blown up with crisp edges, a smooth glow and faint scanlines.
 *
 * The canvas is see-through and reaches well above and below the strip he stands in, so that whatever he smashes flies
 * over the rest of the page. FIGHTER.above and FIGHTER.below say how far, in points.
 *
 * Units: he stands about 1.75 tall on y = 0, which is the top edge of the search bar. x runs along the screen.
 */
(function () {
  'use strict';
  const T3 = THREE;
  const V = (x, y, z) => new T3.Vector3(x, y, z);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const TAU = Math.PI * 2;

  const VIEW = 2.36;         // world height of his strip
  const ROWS = 82;           // the strip's height in pixels
  const P = VIEW / ROWS;     // one pixel, in world units
  const SINK = 0.06;         // how far below the floor the bottom edge is
  const snapX = (x) => Math.round(x / P) * P, snapY = (y) => Math.round((y + SINK) / P) * P - SINK; // to the lines between pixels

  // MARK: poses
  // Feet are relative to the ground under him, hands to his chest. x points at the opponent, z is his right.

  const GUARD = { p: [0, 0.79, 0], lean: 0.1, roll: 0, tw: -0.35, spin: 0,
    LH: [0.37, 0.05, -0.07], RH: [0.23, -0.03, 0.08], LF: [0.27, 0.05, -0.1], RF: [-0.3, 0.05, 0.12] };
  const N = 22; // the last three: right elbow swung forward, somersault angle, and which way his knees point when he turns his back

  function channels(o, prev) {
    const g = (k) => o[k] !== undefined ? o[k] : GUARD[k];
    return [...g('p'), g('lean'), g('roll'), g('tw'), o.spin !== undefined ? o.spin : prev ? prev[6] : 0, ...g('LH'), ...g('RH'), ...g('LF'), ...g('RF'), o.elbow || 0,
      o.flip !== undefined ? o.flip : prev ? prev[20] : 0, o.turn !== undefined ? o.turn : prev ? prev[21] : 0];
  }

  const EASE = {
    hit: (k) => Math.pow(k, 6),                  // coils, then cracks out in the last couple of frames
    out: (k) => 1 - Math.pow(1 - k, 3),          // settles
    io: (k) => k * k * (3 - 2 * k),
    lin: (k) => k
  };

  // [time, easing, pose]. hits: when it lands, with which limb, how hard, and which way the target is sent.
  const MOVES = {
    jab: { keys: [
      [0.09, 'out', { p: [-0.05, 0.77, 0], tw: -0.1, LH: [0.2, 0.02, -0.1] }],
      [0.17, 'hit', { p: [0.16, 0.76, 0], lean: 0.2, tw: -0.85, LH: [0.6, 0.08, -0.02], RH: [0.16, 0.06, 0.1], LF: [0.44, 0.05, -0.1] }],
      [0.25, 'lin', { p: [0.17, 0.76, 0], lean: 0.22, tw: -0.85, LH: [0.58, 0.07, -0.02], RH: [0.16, 0.06, 0.1], LF: [0.44, 0.05, -0.1] }],
      [0.45, 'io', {}]], hits: [{ t: 0.17, limb: 'LH', pow: 0.55, dir: [1, 0.25] }], next: 0.27 },
    cross: { keys: [
      [0.1, 'out', { p: [0.02, 0.74, 0], tw: -0.75, RH: [0.08, -0.1, 0.16], LH: [0.34, 0.08, -0.06] }],
      [0.2, 'hit', { p: [0.24, 0.75, 0], lean: 0.32, tw: 0.95, RH: [0.6, 0.08, 0], LH: [0.14, 0.02, -0.12], LF: [0.46, 0.05, -0.08], RF: [-0.26, 0.09, 0.1] }],
      [0.31, 'lin', { p: [0.26, 0.75, 0], lean: 0.35, tw: 1, RH: [0.59, 0.06, 0], LH: [0.14, 0.02, -0.12], LF: [0.46, 0.05, -0.08], RF: [-0.26, 0.09, 0.1] }],
      [0.56, 'io', {}]], hits: [{ t: 0.2, limb: 'RH', pow: 0.8, dir: [1, 0.2] }], next: 0.33 },
    // wing chun chain punches: a stream of small fry, one fist each
    chain: { keys: (() => {
      const out = [[0.08, 'out', { p: [0.04, 0.74, 0], tw: 0, LH: [0.2, 0, -0.04], RH: [0.2, -0.02, 0.04] }]];
      for (let i = 0; i < 6; i++) {
        const left = i % 2 === 0;
        out.push([0.17 + i * 0.1, 'hit', { p: [0.1 + i * 0.012, 0.74, 0], lean: 0.12, tw: left ? -0.35 : 0.35, LF: [0.38, 0.05, -0.1],
          LH: left ? [0.58, 0.04, 0] : [0.2, -0.12, -0.03], RH: left ? [0.2, -0.12, 0.03] : [0.58, 0.04, 0] }]);
      }
      out.push([0.98, 'io', {}]);
      return out;
    })(), hits: [0, 1, 2, 3, 4, 5].map((i) => ({ t: 0.17 + i * 0.1, limb: i % 2 ? 'RH' : 'LH', pow: 0.3, dir: [1, 0.35], small: true })), next: 0.74 },
    elbow: { keys: [
      [0.12, 'out', { p: [-0.02, 0.74, 0], tw: -0.8, RH: [0.06, 0.02, 0.24] }],
      [0.24, 'hit', { p: [0.3, 0.74, 0], lean: 0.22, tw: 1.15, elbow: 1, RH: [0.1, 0.14, -0.14], LH: [0.1, -0.1, -0.12], LF: [0.5, 0.05, -0.08] }],
      [0.36, 'lin', { p: [0.31, 0.74, 0], lean: 0.24, tw: 1.25, elbow: 1, RH: [0.08, 0.14, -0.16], LH: [0.1, -0.1, -0.12], LF: [0.5, 0.05, -0.08] }],
      [0.6, 'io', {}]], hits: [{ t: 0.24, limb: 'RE', pow: 0.85, dir: [1, 0.3] }], next: 0.38 },
    uppercut: { keys: [
      [0.15, 'out', { p: [0.06, 0.58, 0], lean: 0.35, tw: -0.7, RH: [0.12, -0.36, 0.12], LH: [0.26, 0.08, -0.08], LF: [0.32, 0.05, -0.1] }],
      [0.27, 'hit', { p: [0.2, 0.92, 0], lean: -0.1, tw: 0.8, RH: [0.4, 0.26, 0.02], LH: [0.1, -0.16, -0.14], LF: [0.34, 0.05, -0.1], RF: [-0.16, 0.12, 0.1] }],
      [0.42, 'out', { p: [0.2, 0.93, 0], lean: -0.18, tw: 0.9, RH: [0.3, 0.44, 0.02], LH: [0.1, -0.16, -0.14], LF: [0.34, 0.05, -0.1], RF: [-0.16, 0.12, 0.1] }],
      [0.68, 'io', {}]], hits: [{ t: 0.27, limb: 'RH', pow: 0.95, dir: [0.4, 1] }], next: 0.45 },
    frontKick: { keys: [
      [0.14, 'out', { p: [0.02, 0.83, 0], lean: -0.05, RF: [0.2, 0.62, 0.08], LF: [0.08, 0.05, -0.06] }],
      [0.24, 'hit', { p: [0.1, 0.86, 0], lean: -0.38, tw: 0.3, RF: [0.96, 1.08, 0.02], LF: [0.06, 0.05, -0.06], LH: [0.26, 0, -0.14], RH: [0.02, -0.26, 0.2] }],
      [0.34, 'lin', { p: [0.11, 0.86, 0], lean: -0.4, tw: 0.3, RF: [0.95, 1.06, 0.02], LF: [0.06, 0.05, -0.06], LH: [0.26, 0, -0.14], RH: [0.02, -0.26, 0.2] }],
      [0.44, 'io', { p: [0.06, 0.84, 0], lean: -0.05, RF: [0.25, 0.58, 0.06], LF: [0.08, 0.05, -0.06] }],
      [0.66, 'io', {}]], hits: [{ t: 0.24, limb: 'RF', pow: 1, dir: [1, 0.35] }], next: 0.47 },
    // swings right round from behind him, flat and wide, and carries on through the turn
    roundhouse: { keys: [
      [0.13, 'out', { p: [0, 0.74, 0], lean: 0.08, tw: -0.7, spin: -0.4, RH: [0.2, 0.05, 0.16] }],
      [0.24, 'io', { p: [0.03, 0.86, 0], lean: -0.25, tw: 0.2, spin: 0.3, RF: [0.05, 1.05, 0.72], LF: [0.04, 0.05, -0.06], RH: [0.05, -0.2, 0.2] }],
      [0.33, 'hit', { p: [0.06, 0.88, 0], lean: -0.6, tw: 0.6, spin: 0.9, RF: [0.75, 1.5, 0], LF: [0.02, 0.05, -0.06], RH: [-0.2, -0.34, 0.2], LH: [0.24, 0.02, -0.12] }],
      [0.42, 'lin', { p: [0.05, 0.88, 0], lean: -0.45, tw: 0.6, spin: 2, RF: [0.35, 1.35, -0.7], LF: [0.02, 0.05, -0.06], RH: [0.1, -0.3, 0.24], LH: [0.2, 0.02, -0.2] }],
      [0.56, 'io', { p: [0.02, 0.74, 0], lean: 0.1, spin: 4.2, RF: [-0.32, 0.3, -0.2], LF: [0.08, 0.05, -0.06] }],
      [0.76, 'out', { spin: TAU }]], hits: [{ t: 0.33, limb: 'RF', pow: 1.2, dir: [1, 0.2] }], next: 0.64 },
    // twice round on one foot: two enemies, one leg
    wheel: { keys: [
      [0.13, 'out', { p: [0, 0.72, 0], lean: 0.08, tw: -0.7, spin: -0.5 }],
      [0.24, 'io', { p: [0.03, 0.86, 0], lean: -0.25, tw: 0.2, spin: 0.3, RF: [0.05, 1.0, 0.72], LF: [0.04, 0.05, -0.06] }],
      [0.33, 'hit', { p: [0.05, 0.88, 0], lean: -0.55, tw: 0.5, spin: 0.9, RF: [0.78, 1.4, 0], LF: [0.02, 0.05, -0.06], RH: [-0.1, -0.3, 0.24], LH: [0.2, 0, -0.24] }],
      [0.41, 'lin', { p: [0.04, 0.88, 0], lean: -0.2, spin: 2.4, RF: [0.2, 1.2, -0.78], LF: [0.02, 0.05, -0.06], RH: [0.14, -0.1, 0.3], LH: [0.14, -0.1, -0.3] }],
      [0.49, 'lin', { p: [0.03, 0.87, 0], lean: 0.35, spin: 4, RF: [-0.72, 1.1, 0], LF: [0.02, 0.05, -0.06], RH: [0.14, -0.1, 0.3], LH: [0.14, -0.1, -0.3] }],
      [0.56, 'lin', { p: [0.03, 0.87, 0], lean: -0.15, spin: 5.8, RF: [0.1, 1.2, 0.74], LF: [0.02, 0.05, -0.06], RH: [0.14, -0.1, 0.3], LH: [0.14, -0.1, -0.3] }],
      [0.63, 'hit', { p: [0.06, 0.88, 0], lean: -0.62, tw: 0.5, spin: 7.2, RF: [0.74, 1.52, 0], LF: [0.02, 0.05, -0.06], RH: [-0.1, -0.3, 0.24], LH: [0.2, 0, -0.24] }],
      [0.73, 'lin', { p: [0.05, 0.86, 0], lean: -0.35, spin: 8.6, RF: [0.35, 1.2, -0.65], LF: [0.02, 0.05, -0.06] }],
      [1.0, 'out', { spin: TAU * 2 }]], hits: [{ t: 0.33, limb: 'RF', pow: 1, dir: [1, 0.1] }, { t: 0.63, limb: 'RF', pow: 1.35, dir: [1, 0.35] }], next: 0.86 },
    // a somersault with a boot in it
    backflip: { keys: [
      [0.16, 'out', { p: [0.05, 0.52, 0], lean: 0.35, tw: 0, LH: [-0.1, -0.35, -0.16], RH: [-0.12, -0.35, 0.16] }],
      [0.25, 'out', { p: [0.06, 0.98, 0], lean: -0.15, tw: 0, flip: 0.45, LH: [0.12, 0.5, -0.1], RH: [0.12, 0.5, 0.1], LF: [0.05, 0.12, -0.06], RF: [-0.1, 0.18, 0.06] }],
      [0.36, 'hit', { p: [0.02, 1.08, 0], lean: -0.3, tw: 0, flip: 1.75, LH: [0, 0.54, -0.14], RH: [0, 0.54, 0.14], LF: [-0.12, 0.42, -0.06], RF: [0.42, 0.28, 0.04] }],
      [0.48, 'lin', { p: [-0.1, 1.12, 0], lean: -0.1, tw: 0, flip: 3.5, LH: [0.05, 0.52, -0.16], RH: [0.05, 0.52, 0.16], LF: [0.1, 0.35, -0.06], RF: [0.3, 0.42, 0.06] }],
      [0.6, 'lin', { p: [-0.12, 0.95, 0], lean: 0.2, tw: 0, flip: 5.3, LF: [0.25, 0.35, -0.1], RF: [0.1, 0.3, 0.1] }],
      [0.69, 'lin', { p: [-0.1, 0.5, 0], lean: 0.5, flip: TAU, LF: [0.24, 0.05, -0.14], RF: [-0.42, 0.05, 0.18], LH: [0.3, -0.38, -0.1], RH: [-0.25, 0.05, 0.3] }],
      [1.0, 'io', { flip: TAU }]], hits: [{ t: 0.36, limb: 'RF', pow: 1.35, dir: [0.7, 1] }], land: 0.69, next: 0.84 },
    // Grabs. The first enemy is caught and becomes the weapon; the second is what it's used on.
    // heaved overhead and brought down on whoever is behind him
    slam: { keys: [
      [0.13, 'out', { p: [-0.02, 0.77, 0], LH: [0.24, 0.05, -0.06] }],
      [0.21, 'hit', { p: [0.14, 0.75, 0], lean: 0.2, tw: -0.5, LH: [0.56, 0.04, -0.03], RH: [0.44, -0.04, 0.05], LF: [0.42, 0.05, -0.1] }],
      [0.35, 'out', { p: [-0.04, 0.6, 0], lean: 0.15, tw: 0, LH: [0.34, -0.22, -0.05], RH: [0.32, -0.24, 0.05], LF: [0.36, 0.05, -0.1] }],
      [0.5, 'out', { p: [-0.04, 0.92, 0], lean: -0.12, tw: 0, spin: -1.5, turn: -1.5, LH: [0.1, 0.54, -0.05], RH: [0.08, 0.54, 0.05], LF: [0.26, 0.05, -0.1], RF: [-0.36, 0.05, 0.12] }],
      [0.61, 'hit', { p: [-0.32, 0.6, 0], lean: -0.55, tw: 0, spin: -Math.PI, turn: -Math.PI, LH: [0.46, -0.24, -0.04], RH: [0.44, -0.26, 0.04], LF: [0.2, 0.05, -0.1], RF: [-0.66, 0.05, 0.1] }],
      [0.84, 'lin', { p: [-0.33, 0.58, 0], lean: -0.6, tw: 0, spin: -Math.PI, turn: -Math.PI, LH: [0.42, -0.3, -0.04], RH: [0.4, -0.32, 0.04], LF: [0.2, 0.05, -0.1], RF: [-0.66, 0.05, 0.1] }],
      [1.16, 'io', { spin: -TAU, turn: -TAU }]],
    hits: [{ t: 0.21, limb: 'LH', pow: 1, dir: [1, 0.3], grab: { until: 0.61, crash: 0.61 } }, { t: 0.61, limb: 'LH', pow: 1.8, dir: [1, 0.45], back: true, reach: 0.34 }], next: 1.12 },
    // swung round at arm's length like a hammer
    club: { keys: [
      [0.13, 'out', { p: [-0.02, 0.77, 0], LH: [0.24, 0.05, -0.06] }],
      [0.21, 'hit', { p: [0.14, 0.75, 0], lean: 0.2, tw: -0.5, LH: [0.57, 0.04, -0.03], LF: [0.42, 0.05, -0.1] }],
      [0.38, 'io', { p: [0.02, 0.7, 0], lean: -0.05, tw: 0, spin: -2.2, LH: [0.56, 0.02, 0], RH: [0.1, -0.1, 0.25], LF: [0.2, 0.05, -0.08], RF: [-0.24, 0.05, 0.14] }],
      [0.48, 'lin', { p: [0.02, 0.72, 0], lean: 0.05, tw: 0, spin: -4.1, LH: [0.56, 0.05, 0], RH: [0.1, -0.1, 0.25], LF: [0.2, 0.05, -0.08], RF: [-0.24, 0.05, 0.14] }],
      [0.58, 'hit', { p: [0.24, 0.72, 0], lean: 0.25, tw: 0, spin: -TAU, LH: [0.57, 0.08, 0], RH: [-0.1, -0.2, 0.3], LF: [0.46, 0.05, -0.1], RF: [-0.34, 0.05, 0.14] }],
      [0.74, 'lin', { p: [0.24, 0.72, 0], lean: 0.28, tw: 0, spin: -TAU - 0.35, LH: [0.55, 0.02, 0], RH: [-0.1, -0.2, 0.3], LF: [0.46, 0.05, -0.1], RF: [-0.34, 0.05, 0.14] }],
      [1.04, 'io', { spin: -TAU }]],
    hits: [{ t: 0.21, limb: 'LH', pow: 1, dir: [1, 0.3], grab: { until: 0.58, crash: 0.58 } }, { t: 0.58, limb: 'LH', pow: 1.7, dir: [1, 0.3], reach: 0.34 }], next: 0.94 },
    // plucked out of the air and hurled into the next one
    hurl: { keys: [
      [0.13, 'out', { p: [-0.02, 0.77, 0], RH: [0.2, 0.05, 0.08] }],
      [0.21, 'hit', { p: [0.16, 0.75, 0], lean: 0.22, tw: 0.7, RH: [0.57, 0.08, 0], LH: [0.16, 0, -0.12], LF: [0.42, 0.05, -0.1] }],
      [0.4, 'out', { p: [-0.12, 0.68, 0], lean: -0.3, tw: -1.2, RH: [-0.36, 0.3, 0.14], LH: [0.45, 0.2, -0.08], LF: [0.4, 0.2, -0.1], RF: [-0.34, 0.05, 0.12] }],
      [0.51, 'hit', { p: [0.28, 0.7, 0], lean: 0.45, tw: 1.1, RH: [0.54, 0.16, 0], LH: [-0.1, -0.2, -0.2], LF: [0.54, 0.05, -0.1], RF: [-0.34, 0.09, 0.12] }],
      [0.66, 'out', { p: [0.32, 0.66, 0], lean: 0.65, tw: 1.3, RH: [0.3, -0.42, -0.1], LH: [-0.15, -0.1, -0.25], LF: [0.54, 0.05, -0.1], RF: [-0.3, 0.14, 0.12] }],
      [0.96, 'io', {}]],
    hits: [{ t: 0.21, limb: 'RH', pow: 1, dir: [1, 0.3], grab: { until: 0.51, crash: 0.61, at: [1.75, 1.3] } }, { t: 0.61, at: [1.95, 1.3], pow: 1.6, dir: [1, 0.3] }], next: 0.84 },
    spinHook: { keys: [
      [0.15, 'out', { p: [0.05, 0.7, 0], lean: 0.12, tw: -0.5, spin: -0.7, LF: [0.18, 0.05, -0.06], RF: [-0.24, 0.05, 0.14] }],
      [0.3, 'io', { p: [0.06, 0.82, 0], lean: -0.25, tw: -0.3, spin: -3, LF: [0.08, 0.05, -0.04], RF: [-0.25, 0.65, -0.3], RH: [0.1, -0.1, 0.2], LH: [0.1, -0.1, -0.2] }],
      [0.41, 'hit', { p: [0.06, 0.88, 0], lean: -0.62, tw: 0, spin: -4.6, LF: [0.04, 0.05, -0.04], RF: [0.76, 1.5, -0.02], RH: [0.18, -0.12, 0.28], LH: [0.18, -0.12, -0.28] }],
      [0.5, 'lin', { p: [0.06, 0.88, 0], lean: -0.55, tw: 0.2, spin: -5.4, LF: [0.04, 0.05, -0.04], RF: [0.62, 1.25, 0.45], RH: [0.18, -0.12, 0.28], LH: [0.18, -0.12, -0.28] }],
      [0.68, 'out', { p: [0, 0.68, 0], lean: 0.22, spin: -TAU, RF: [-0.34, 0.05, 0.16] }],
      [0.9, 'io', { spin: -TAU }]], hits: [{ t: 0.41, limb: 'RF', pow: 1.3, dir: [1, 0.3] }], next: 0.72 },
    sweep: { keys: [
      [0.17, 'out', { p: [0, 0.4, 0], lean: 0.55, tw: -0.4, spin: -1.2, LF: [0.16, 0.05, -0.08], RF: [-0.45, 0.06, 0.2], RH: [0.15, -0.4, 0.2] }],
      [0.33, 'hit', { p: [-0.02, 0.36, 0], lean: -0.35, tw: 0, spin: -4, LF: [0.1, 0.05, -0.1], RF: [0.84, 0.13, 0.05], RH: [0.1, -0.45, 0.25], LH: [0.25, 0.1, -0.2] }],
      [0.46, 'lin', { p: [-0.02, 0.38, 0], lean: -0.15, tw: 0.2, spin: -5.6, LF: [0.1, 0.05, -0.1], RF: [0.4, 0.08, 0.6], RH: [0.1, -0.4, 0.25], LH: [0.25, 0.1, -0.2] }],
      [0.68, 'out', { p: [0, 0.7, 0], lean: 0.2, spin: -TAU }],
      [0.86, 'io', { spin: -TAU }]], hits: [{ t: 0.33, limb: 'RF', pow: 1, dir: [0.7, 0.9] }], next: 0.66 },
    // leans right back under it, like a reed; the thing overshoots, swings round, and meets the next move from the other side
    weave: { keys: [
      [0.2, 'out', { p: [0.27, 0.64, 0], lean: -0.95, tw: -0.2, LF: [0.34, 0.05, -0.12], RF: [-0.24, 0.05, 0.14], LH: [0.3, -0.12, -0.16], RH: [-0.2, -0.36, 0.3] }],
      [0.4, 'lin', { p: [0.29, 0.62, 0], lean: -1.08, tw: 0.1, LF: [0.34, 0.05, -0.12], RF: [-0.24, 0.05, 0.14], LH: [0.28, -0.08, -0.18], RH: [-0.24, -0.34, 0.32] }],
      [0.66, 'io', {}]], hits: [], dodge: 0.3, next: 0.62 },
    palm: { boss: true, keys: [
      [0.34, 'out', { p: [-0.14, 0.62, 0], lean: 0.05, tw: -1.1, LH: [-0.08, -0.26, 0.2], RH: [-0.12, -0.36, 0.22], LF: [0.3, 0.05, -0.12], RF: [-0.42, 0.05, 0.14] }],
      [0.52, 'lin', { p: [-0.18, 0.59, 0], lean: 0.02, tw: -1.3, LH: [-0.12, -0.26, 0.2], RH: [-0.16, -0.36, 0.22], LF: [0.3, 0.05, -0.12], RF: [-0.42, 0.05, 0.14] }],
      [0.62, 'hit', { p: [0.3, 0.68, 0], lean: 0.36, tw: 0.1, LH: [0.56, 0.1, -0.05], RH: [0.56, -0.05, 0.05], LF: [0.62, 0.05, -0.1], RF: [-0.34, 0.05, 0.14] }],
      [0.95, 'lin', { p: [0.32, 0.68, 0], lean: 0.38, tw: 0.1, LH: [0.56, 0.12, -0.05], RH: [0.56, -0.03, 0.05], LF: [0.62, 0.05, -0.1], RF: [-0.34, 0.05, 0.14] }],
      [1.4, 'io', {}]], hits: [{ t: 0.62, limb: 'RH', pow: 2, dir: [1, 0.2] }], next: 1.3 },
    tornado: { boss: true, keys: [
      [0.2, 'out', { p: [-0.08, 0.52, 0], lean: 0.4, tw: -0.6, LH: [-0.1, -0.35, -0.22], RH: [-0.15, -0.35, 0.22] }],
      [0.36, 'out', { p: [0.06, 1.02, 0], lean: 0.05, tw: -0.4, spin: -2.6, LF: [0.18, 0.62, -0.1], RF: [-0.2, 0.42, 0.1], LH: [0.12, 0.25, -0.2], RH: [0.12, 0.2, 0.2] }],
      [0.52, 'hit', { p: [0.26, 1.14, 0], lean: -0.62, tw: 0.3, spin: -5.1, LF: [0.12, 0.6, -0.12], RF: [1.12, 1.44, 0], LH: [0.1, -0.1, -0.34], RH: [0.02, -0.12, 0.34] }],
      [0.62, 'lin', { p: [0.3, 1.08, 0], lean: -0.55, tw: 0.4, spin: -5.8, LF: [0.12, 0.5, -0.12], RF: [1.0, 1.2, 0.35], LH: [0.1, -0.1, -0.34], RH: [0.02, -0.12, 0.34] }],
      [0.82, 'hit', { p: [0.12, 0.48, 0], lean: 0.5, spin: -TAU, LF: [0.4, 0.05, -0.16], RF: [-0.34, 0.05, 0.2], LH: [0.3, -0.42, -0.1], RH: [-0.3, 0.1, 0.3] }],
      [1.05, 'lin', { p: [0.12, 0.5, 0], lean: 0.46, spin: -TAU, LF: [0.4, 0.05, -0.16], RF: [-0.34, 0.05, 0.2], LH: [0.3, -0.4, -0.1], RH: [-0.3, 0.1, 0.3] }],
      [1.45, 'io', { spin: -TAU }]], hits: [{ t: 0.52, limb: 'RF', pow: 2.2, dir: [1, 0.35] }], land: 0.82, next: 1.35 },
    // "come on, then"
    beckon: { keys: [
      [0.25, 'io', { p: [-0.06, 0.8, 0], lean: -0.04, LH: [0.52, 0.1, -0.03], RH: [0.08, -0.32, 0.14] }],
      [0.4, 'io', { p: [-0.06, 0.8, 0], lean: -0.04, LH: [0.42, 0.24, -0.03], RH: [0.08, -0.32, 0.14] }],
      [0.52, 'io', { p: [-0.06, 0.8, 0], lean: -0.04, LH: [0.53, 0.1, -0.03], RH: [0.08, -0.32, 0.14] }],
      [0.66, 'io', { p: [-0.06, 0.8, 0], lean: -0.04, LH: [0.42, 0.24, -0.03], RH: [0.08, -0.32, 0.14] }],
      [1.0, 'io', {}]], hits: [], next: 0.9 }
  };
  const TEMPO = 0.86; // everything a little faster than it was choreographed
  for (const m of Object.values(MOVES)) {
    m.keys.forEach((k) => { k[0] *= TEMPO; });
    m.hits.forEach((h) => { h.t *= TEMPO; if (h.grab) { h.grab.until *= TEMPO; h.grab.crash *= TEMPO; } });
    for (const k of ['next', 'dodge', 'land']) if (m[k]) m[k] *= TEMPO;
    let c = null;
    m.frames = m.keys.map(([t, e, o]) => { c = channels(o, c); return { t, e: EASE[e], c }; });
  }

  // '-' in front turns him round first
  const COMBOS = [
    ['jab', 'cross', 'roundhouse'],
    ['slam', 'jab', 'backflip'],
    ['jab', 'elbow', '-frontKick', '-wheel'],
    ['chain', 'uppercut', '-hurl', 'tornado'],
    ['weave', '-spinHook', 'club', 'roundhouse'],
    ['frontKick', 'backflip', '-roundhouse', '-sweep'],
    ['hurl', 'jab', 'cross', '-slam', 'palm'],
    ['sweep', 'uppercut', '-club', 'tornado'],
    ['chain', '-wheel', 'weave', '-uppercut', 'palm'],
    ['cross', '-cross', 'backflip', '-slam', 'tornado']
  ];

  // MARK: pixel creatures — '#' body, 'o' eyes or chips
  // Palette channels are steps of 0x33, the levels the dither works in, so flat colours stay flat.
  const ART = {
    eye: { px: P * 2, body: 0xcc9966, dot: 0xffffcc, rows: ['...###...', '.##...##.', '#...oo..#', '#...oo..#', '.##...##.', '...###...'] },
    cookie: { px: P * 2, body: 0xcc9966, dot: 0x663333, rows: ['.####.', '##o###', '#####o', '#o####', '###o##', '.####.'] },
    bug: { px: P * 2, body: 0x669966, dot: 0xccffcc, rows: ['#.....#', '.#####.', '##o#o##', '.#####.', '#######', '.#####.', '#.#.#.#'] },
    bit: { px: P * 2, body: 0xcc9966, dot: 0xffffcc, rows: ['.#.', '#o#', '.#.'] },
    skull: { px: P * 3, body: 0x669966, dot: 0xffffcc, rows: ['.#######.', '#########', '#oo###oo#', '#oo###oo#', '####.####', '.#######.', '.#.#.#.#.'] }
  };
  for (const a of Object.values(ART)) {
    a.cells = [];
    const h = a.rows.length, w = a.rows[0].length;
    a.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') a.cells.push([(x - (w - 1) / 2) * a.px, ((h - 1) / 2 - y) * a.px, ch === 'o']); }));
    a.radius = Math.max(w, h) * a.px / 2;
  }

  // arcade lettering for the hit counter and the knockouts
  const FONT = { 0: '757577', 1: '262227', 2: '717477', 3: '717117', 4: '557111', 5: '747117', 6: '747577', 7: '711222', 8: '757577', 9: '757117', H: '557555', I: '722227', T: '722222', S: '747117', K: '556655', O: '755557', '!': '222202' };
  FONT[8] = '757757';
  function letter(text) {
    const cells = [];
    [...text].forEach((ch, i) => { if (FONT[ch]) [...FONT[ch]].forEach((row, y) => { for (let x = 0; x < 3; x++) if (+row & (4 >> x)) cells.push([i * 4 + x - text.length * 2, 3 - y]); }); });
    return cells;
  }

  // MARK: scene
  const canvas = document.getElementById('c');
  const opts = window.FIGHTER || {};
  const ACCENT = new T3.Color(opts.accent || 0x4fd1c5), WHITE = new T3.Color(0xffffff);
  const ASH = new T3.Color(0x999999), SHADOW = new T3.Color(0x333333);
  const RED = new T3.Color(0xff3333), CRIMSON = new T3.Color(0x990033);
  const FOV = 28;

  const renderer = new T3.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  const scene = new T3.Scene();
  const camera = new T3.PerspectiveCamera(FOV, 1, 1.5, 12);

  const above = opts.above || 0, below = opts.below || 0; // points of page covered beyond his strip
  let halfW = 3, bottom = 0;
  const target8 = (filter, depth) => {
    const t = new T3.WebGLRenderTarget(2, 2, { type: T3.HalfFloatType, minFilter: filter, magFilter: filter, depthBuffer: depth });
    if (depth) t.depthTexture = new T3.DepthTexture(2, 2);
    return t;
  };
  const pixels = target8(T3.NearestFilter, true), glowA = target8(T3.LinearFilter, false), glowB = target8(T3.LinearFilter, false);

  function resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), pt = (h - above - below) / ROWS; // pt: points to a pixel
    const cols = Math.ceil(w / pt / 2) * 2, up = Math.round(above / pt), rows = Math.ceil((up + ROWS + below / pt) / 2) * 2;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    pixels.setSize(cols, rows);
    glowA.setSize(cols / 2, rows / 2); glowB.setSize(cols / 2, rows / 2);
    camera.aspect = cols / ROWS; camera.setViewOffset(cols, ROWS, 0, -up, cols, rows); // the lens is the strip's; the rest is overspill
    halfW = VIEW / 2 * camera.aspect;
    bottom = -(rows - up - ROWS) * P - 0.2;
    finish.uniforms.grid.value.set(cols, rows);
    finish.uniforms.fit.value.set(w / pt / cols, h / pt / rows, up - above / pt);
  }

  // MARK: pixels to screen
  const flatCam = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (uniforms, fragmentShader) => new T3.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader });
  // colour glows, white hardly does
  const blur = pass({ map: { value: null }, dir: { value: new T3.Vector2() }, first: { value: 0 } }, `
    varying vec2 at; uniform sampler2D map; uniform vec2 dir; uniform float first;
    vec3 tap(float i) {
      vec3 c = texture2D(map, at + dir * i).rgb;
      if (first < .5) return c;
      float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
      return min(c, 1.) * clamp((hi - lo) * 1.2 + .1, 0., 1.);
    }
    void main() {
      vec3 c = tap(0.) * .19;
      for (int i = 1; i < 8; i++) { float f = float(i); c += (tap(f) + tap(-f)) * .19 * exp(-f * f / 9.); }
      gl_FragColor = vec4(c, 1.);
    }`);
  const finish = pass({ map: { value: pixels.texture }, depth: { value: pixels.depthTexture }, glow: { value: glowA.texture }, grid: { value: new T3.Vector2(2, 2) }, fit: { value: V(1, 1, 0) } }, `
    varying vec2 at; uniform sampler2D map, depth, glow; uniform vec2 grid; uniform vec3 fit;
    float raw(vec2 p) { return texture2D(depth, p).r; }
    float away(vec2 p) { return 18. / (12. - raw(p) * 10.5); }
    float bayer(vec2 p) {
      vec2 a = mod(p, 2.), b = mod(floor(p / 2.), 2.);
      return (4. * mod(2. * a.x + 3. * a.y, 4.) + mod(2. * b.x + 3. * b.y, 4.) + .5) / 16.;
    }
    void main() {
      vec2 uv = vec2((at.x - .5) * fit.x + .5, 1. - (1. - at.y) * fit.y - fit.z / grid.y), cell = floor(uv * grid), p = (cell + .5) / grid;
      vec3 c = pow(clamp(texture2D(map, p).rgb, 0., 1.), vec3(1. / 2.2));
      c = floor(c * 5. + bayer(cell) * .94 + .03) / 5.;
      // solid things cover the page, light only tints it
      float a = raw(p) < 1. ? 1. : max(c.r, max(c.g, c.b));
      // a dark line wherever something stands in front of something else, as a sprite artist would draw it
      float d = away(p); vec2 e = 1. / grid;
      float near = min(min(away(p + vec2(e.x, 0.)), away(p - vec2(e.x, 0.))), min(away(p + vec2(0., e.y)), away(p - vec2(0., e.y))));
      if (d - near > .11) { c *= .15; a = max(a, .7); }
      c *= 1. - .13 * step(.72, 1. - fract(uv.y * grid.y));
      vec3 g = pow(texture2D(glow, uv).rgb * .32, vec3(1. / 2.2)) * .8;
      g = max(g - .04, 0.) * (1. - a * .8);
      c += g; a = max(a, max(c.r, max(c.g, c.b)));
      gl_FragColor = vec4(min(c, 1.), min(a, 1.));
    }`);
  finish.transparent = true; finish.blending = T3.NoBlending;
  const screen = new T3.Mesh(new T3.PlaneGeometry(2, 2), finish), flat = new T3.Scene();
  screen.frustumCulled = false; flat.add(screen);

  function present() {
    renderer.setRenderTarget(pixels); renderer.render(scene, camera);
    screen.material = blur;
    blur.uniforms.map.value = pixels.texture; blur.uniforms.first.value = 1; blur.uniforms.dir.value.set(2 / pixels.width, 0);
    renderer.setRenderTarget(glowB); renderer.render(flat, flatCam);
    blur.uniforms.map.value = glowB.texture; blur.uniforms.first.value = 0; blur.uniforms.dir.value.set(0, 2 / pixels.height);
    renderer.setRenderTarget(glowA); renderer.render(flat, flatCam);
    screen.material = finish;
    renderer.setRenderTarget(null); renderer.render(flat, flatCam);
  }

  // soft round glow, used for impact flashes, the floor light and the haze around creatures
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 10; i++) { const v = Math.round(255 * Math.pow(1 - i / 10, 1.8)); r.addColorStop(i / 10, `rgb(${v},${v},${v})`); }
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new T3.CanvasTexture(c);
  })();
  const additive = (o) => new T3.MeshBasicMaterial(Object.assign({ blending: T3.AdditiveBlending, depthWrite: false, transparent: true, side: T3.DoubleSide }, o));
  const plane = new T3.PlaneGeometry(1, 1);
  function glow(color, depthTest) {
    const m = new T3.Mesh(plane, additive({ map: glowTex, color, depthTest: !!depthTest }));
    m.visible = false; scene.add(m); return m;
  }
  const floor = glow(ACCENT, true);
  floor.visible = true; floor.rotation.x = -Math.PI / 2; floor.position.y = 0.002; floor.scale.set(1.9, 0.9, 1);

  // a big low moon behind him, cut by slits like every 1980s horizon; it brightens with each blow
  const moon = new T3.Mesh(plane, new T3.ShaderMaterial({ transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
    uniforms: { tint: { value: ACCENT }, lit: { value: 0 } },
    vertexShader: 'varying vec2 at; void main() { at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 at; uniform vec3 tint; uniform float lit;
      void main() {
        float h = at.y * .5 + .5, slit = step(fract(h * 9.), .92 - .62 * (1. - h));
        gl_FragColor = vec4(tint * mix(.02, .17, h * h) * (1. + lit) * slit * step(length(at), 1.) * step(-.66, at.y), 1.);
      }` }));
  moon.position.set(0, 0.98, -1.6); moon.scale.setScalar(2.5); moon.renderOrder = -2; scene.add(moon);

  // MARK: body
  const skin = new T3.MeshBasicMaterial({ color: WHITE });
  const cloth = new T3.MeshBasicMaterial({ color: RED, side: T3.DoubleSide });
  const LIMB = 0.052;
  const cyl = new T3.CylinderGeometry(1, 1, 1, 14, 1, true), ball = new T3.SphereGeometry(1, 20, 14);
  const UP = V(0, 1, 0), tmp = V(0, 0, 0);
  function bone(radius, mat) {
    const m = new T3.Mesh(cyl, mat), a = new T3.Mesh(ball, mat), b = new T3.Mesh(ball, mat);
    a.scale.setScalar(radius); b.scale.setScalar(radius);
    scene.add(m, a, b);
    return (p, q) => {
      tmp.subVectors(q, p); const l = tmp.length();
      m.position.addVectors(p, q).multiplyScalar(0.5); m.scale.set(radius, Math.max(l, 1e-4), radius);
      m.quaternion.setFromUnitVectors(UP, tmp.multiplyScalar(1 / (l || 1)));
      a.position.copy(p); b.position.copy(q);
    };
  }
  const BONES = [['pelvis', 'mid', 0.06], ['mid', 'chest', 0.062], ['chest', 'neck', 0.05], ['chest', 'LS'], ['chest', 'RS'], ['LS', 'LE'], ['LE', 'LH'], ['RS', 'RE'], ['RE', 'RH'],
    ['pelvis', 'LP'], ['pelvis', 'RP'], ['LP', 'LK'], ['LK', 'LF'], ['RP', 'RK'], ['RK', 'RF']].map(([a, b, r]) => [a, b, bone(r || LIMB, skin)]);
  const head = new T3.Mesh(ball, skin); head.scale.setScalar(0.155); scene.add(head);
  const band = new T3.Mesh(new T3.CylinderGeometry(0.172, 0.172, 0.085, 24, 1, true), cloth); scene.add(band);
  const fists = ['LH', 'RH'].map((k) => { const m = new T3.Mesh(ball, skin); m.scale.setScalar(0.068); scene.add(m); return [k, m]; });

  const cuff = new T3.CylinderGeometry(0.066, 0.066, 0.06, 12, 1, true), cuffs = {};
  for (const k of ['LH', 'RH']) scene.add(cuffs[k] = new T3.Mesh(cuff, cloth));

  // Red ribbons: chains of points that are dragged about by whatever he does, blown back by every blow he lands, and
  // keep flowing while the rest of the world holds still. They twist as they fly, light side and dark side.
  const ribbons = [];
  function ribbon(count, seg, width, phase) {
    const pts = Array.from({ length: count }, (_, i) => ({ p: V(-i * seg, 1.6, 0), o: V(-i * seg, 1.6, 0) }));
    const pos = new Float32Array(count * 6), shade = new Float32Array(count * 6), idx = [];
    for (let i = 0; i < count - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const geo = new T3.BufferGeometry();
    geo.setAttribute('position', new T3.BufferAttribute(pos, 3).setUsage(T3.DynamicDrawUsage));
    geo.setAttribute('color', new T3.BufferAttribute(shade, 3).setUsage(T3.DynamicDrawUsage));
    geo.setIndex(idx);
    const mesh = new T3.Mesh(geo, new T3.MeshBasicMaterial({ vertexColors: true, side: T3.DoubleSide }));
    mesh.frustumCulled = false; scene.add(mesh);
    const was = V(0, 1.6, 0), at = V(0, 0, 0);
    let left = 0;
    const r = {
      /** Moves the ribbon on by `dt`, its first point fixed to `root`, streaming towards `back`. */
      flow(root, back, dt, clock, wind) {
        left = Math.min(left + dt, 0.05);
        const H = 1 / 120, n = Math.floor(left / H); left -= n * H;
        for (let s = 1; s <= n; s++) {
          at.lerpVectors(was, root, s / n); pts[0].p.copy(at);
          for (let i = 1; i < count; i++) {
            const q = pts[i], u = i / count, gust = clock * 6.5 - i * 0.75 + phase;
            const vx = clamp((q.p.x - q.o.x) * 0.965, -0.09, 0.09), vy = clamp((q.p.y - q.o.y) * 0.965, -0.09, 0.09), vz = clamp((q.p.z - q.o.z) * 0.95, -0.05, 0.05);
            q.o.copy(q.p);
            q.p.x += vx + back.x * wind * H * H; q.p.z += vz + (back.z * wind + Math.cos(gust * 0.8) * 5) * H * H;
            q.p.y += vy + (-5.5 + Math.sin(gust) * 13 * (0.4 + u)) * H * H;
          }
          for (let k = 0; k < 5; k++) for (let i = 1; i < count; i++) {
            tmp.subVectors(pts[i].p, pts[i - 1].p); const l = tmp.length() || 1, d = (l - seg) / l;
            if (i === 1) pts[1].p.addScaledVector(tmp, -d); else { pts[i].p.addScaledVector(tmp, -d * 0.6); pts[i - 1].p.addScaledVector(tmp, d * 0.4); }
          }
          for (let i = 1; i < count; i++) if (pts[i].p.y < 0.03) { pts[i].p.y = 0.03; }
        }
        if (n) was.copy(root);
        for (let i = 0; i < count; i++) {
          const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(count - 1, i + 1)].p, p = i ? pts[i].p : root;
          const turn = Math.cos(clock * 3 - i * 0.55 + phase), w = width * (0.45 + 0.55 * Math.abs(turn)) * (1 - 0.45 * i / count);
          const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, c = turn > -0.25 ? RED : CRIMSON;
          pos.set([p.x - dy / l * w, p.y + dx / l * w, p.z, p.x + dy / l * w, p.y - dx / l * w, p.z], i * 6);
          shade.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
        }
        geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
      },
      /** The shock of a blow at (x, y): the nearer the ribbon, the harder it's thrown back. */
      blast(x, y, dx, dy, power) {
        pts.forEach((q, i) => {
          const k = power * (i / count) / (0.6 + Math.hypot(q.p.x - x, q.p.y - y));
          q.o.x += dx * k * 0.05; q.o.y -= (0.4 + Math.sin(i * 1.3 + phase)) * k * 0.028; q.o.z -= Math.cos(i + phase) * k * 0.012;
        });
      }
    };
    ribbons.push(r);
    return r;
  }
  const bandana = [ribbon(10, 0.068, 0.044, 0), ribbon(8, 0.07, 0.04, 2.1)];
  const wraps = { LH: ribbon(7, 0.06, 0.03, 1), RH: ribbon(7, 0.06, 0.03, 3) };

  // MARK: rig
  const J = {};
  for (const k of ['pelvis', 'mid', 'chest', 'neck', 'head', 'LS', 'RS', 'LE', 'RE', 'LH', 'RH', 'LP', 'RP', 'LK', 'RK', 'LF', 'RF']) J[k] = V(0, 0, 0);
  const rot = (out, x, y, z, a) => { const c = Math.cos(a), s = Math.sin(a); return out.set(x * c + z * s, y, -x * s + z * c); };
  const t1 = V(0, 0, 0), t2 = V(0, 0, 0), pole = V(0, 0, 0);

  /** Bends a two-part limb so that it reaches from `a` towards `target`; clamps when it is out of reach. */
  function reach(a, joint, end, target, l1, l2, pl) {
    t1.subVectors(target, a);
    const d = clamp(t1.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.002);
    t1.normalize();
    t2.copy(pl).addScaledVector(t1, -pl.dot(t1)).normalize();
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - c * c));
    end.copy(a).addScaledVector(t1, d);
    joint.copy(a).addScaledVector(t1, c).addScaledVector(t2, h);
  }

  const target = V(0, 0, 0), off = V(0, 0, 0);
  function solve(c, yaw) {
    const body = yaw + c[6];
    rot(J.pelvis, c[0], c[1], c[2], yaw);
    rot(off, Math.sin(c[3] * 0.65), Math.cos(c[3] * 0.65), c[4], yaw); J.mid.copy(J.pelvis).addScaledVector(off, 0.26);
    rot(off, Math.sin(c[3] * 1.1), Math.cos(c[3] * 1.1), c[4], yaw); J.chest.copy(J.mid).addScaledVector(off, 0.26);
    rot(off, Math.sin(c[3] * 0.8), Math.cos(c[3] * 0.8), c[4], yaw); J.neck.copy(J.chest).addScaledVector(off, 0.14); J.head.copy(J.chest).addScaledVector(off, 0.28);
    for (const [sgn, S, E, H, P, K, F, h, f] of [[-1, J.LS, J.LE, J.LH, J.LP, J.LK, J.LF, 7, 13], [1, J.RS, J.RE, J.RH, J.RP, J.RK, J.RF, 10, 16]]) {
      S.copy(J.chest).add(rot(off, 0, -0.01, sgn * 0.12, body + c[5]));
      target.copy(J.chest).add(rot(off, c[h], c[h + 1], c[h + 2], body));
      rot(pole, -0.35, -1, sgn * 0.5, body + c[5] * 0.5);
      if (sgn > 0 && c[19] > 0) pole.lerp(rot(off, 1.5, 0.1, 0.3, yaw), c[19]);
      reach(S, E, H, target, 0.29, 0.29, pole);
      P.copy(J.pelvis).add(rot(off, 0, -0.02, sgn * 0.065, body + c[5] * 0.4));
      rot(target, c[f], c[f + 1], c[f + 2], yaw);
      reach(P, K, F, target, 0.46, 0.46, rot(pole, 1, 0.25, sgn * 0.12, yaw + c[21]));
    }
    if (c[20]) { // head over heels about his hips
      const a = c[20] * Math.cos(yaw), ca = Math.cos(a), sa = Math.sin(a), o = J.pelvis;
      for (const k in J) { const p = J[k], x = p.x - o.x, y = p.y - o.y; if (p !== o) { p.x = o.x + x * ca - y * sa; p.y = o.y + x * sa + y * ca; } }
    }
  }

  function draw3D(dt, clock) {
    for (const [a, b, set] of BONES) set(J[a], J[b]);
    for (const [k, m] of fists) m.position.copy(J[k]);
    head.position.copy(J.head);
    tmp.subVectors(J.head, J.neck).normalize();
    band.position.copy(J.head).addScaledVector(tmp, 0.035); band.quaternion.setFromUnitVectors(UP, tmp);
    const a = yaw + cur[6], back = rot(V(0, 0, 0), -1, 0, 0, a);
    const knot = band.position.clone().addScaledVector(back, 0.165);
    for (const b of bandana) b.flow(knot, back, dt, clock, 15);
    for (const k of ['LH', 'RH']) {
      const joint = J[k === 'LH' ? 'LE' : 'RE'];
      cuffs[k].position.copy(J[k]).lerp(joint, 0.24); cuffs[k].quaternion.setFromUnitVectors(UP, tmp.subVectors(J[k], joint).normalize());
      wraps[k].flow(cuffs[k].position, back, dt, clock, 6);
    }
    floor.position.x = J.pelvis.x;
    const high = clamp((Math.min(J.LF.y, J.RF.y) - 0.05) * 1.6, 0, 0.7);
    floor.material.color.copy(ACCENT).multiplyScalar(0.3 * (1 - high));
  }

  // MARK: particles (every pixel on screen, whether part of a creature or knocked off one)
  const MAXP = 1400;
  const cubes = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), new T3.MeshBasicMaterial({ color: WHITE }), MAXP);
  cubes.instanceMatrix.setUsage(T3.DynamicDrawUsage); cubes.frustumCulled = false; scene.add(cubes);
  cubes.setColorAt(0, WHITE);
  const m4 = new T3.Matrix4(), q4 = new T3.Quaternion(), eul = new T3.Euler(), s3 = V(1, 1, 1), p3 = V(0, 0, 0), col = new T3.Color();
  let shards = [], sparks = [];
  let cubeCount = 0;
  function cube(x, y, z, size, c, stretch) {
    if (cubeCount >= MAXP) return;
    m4.compose(p3.set(x, y, z), q4, s3.set(size * (stretch || 1), size, size));
    cubes.setMatrixAt(cubeCount, m4); cubes.setColorAt(cubeCount, c); cubeCount++;
  }

  const MAXS = 80;
  const lines = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), additive({ color: 0xffffff }), MAXS);
  lines.instanceMatrix.setUsage(T3.DynamicDrawUsage); lines.frustumCulled = false; lines.setColorAt(0, WHITE); scene.add(lines);

  const flashes = Array.from({ length: 3 }, () => Object.assign(glow(0xffffff), { age: 9, size: 1 }));
  const rings = Array.from({ length: 4 }, () => {
    const m = new T3.Mesh(new T3.RingGeometry(0.94, 1, 64), additive({ color: ACCENT, depthTest: false }));
    m.visible = false; scene.add(m); return Object.assign(m, { age: 9, size: 1, life: 0.35 });
  });
  const oldest = (a) => a.reduce((x, y) => y.age > x.age ? y : x);

  // the spiky burst of an arcade hit
  const starGeo = new T3.BufferGeometry();
  { const v = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = (i + 1) / 16 * TAU, r1 = i % 2 ? 0.42 : i % 4 ? 0.8 : 1, r2 = i % 2 ? ((i + 1) % 4 ? 0.8 : 1) : 0.42; v.push(0, 0, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0, Math.cos(b) * r2, Math.sin(b) * r2, 0); } starGeo.setAttribute('position', new T3.BufferAttribute(new Float32Array(v), 3)); }
  const stars = Array.from({ length: 3 }, () => {
    const m = new T3.Mesh(starGeo, new T3.MeshBasicMaterial({ color: WHITE, transparent: true, depthWrite: false, side: T3.DoubleSide }));
    m.visible = false; scene.add(m); return Object.assign(m, { age: 9, size: 1 });
  });

  // echoes of where he was a moment ago, on the heavy moves
  const ECHOES = 3;
  const echo = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 0.01), new T3.MeshBasicMaterial({ color: WHITE, transparent: true, depthWrite: false }), ECHOES * (BONES.length + 1));
  echo.instanceMatrix.setUsage(T3.DynamicDrawUsage); echo.frustumCulled = false; echo.renderOrder = -1; echo.setColorAt(0, WHITE); scene.add(echo);

  function drawEchoes() {
    const t = playing ? T - playing.start : 0, h = playing && playing.move.hits.find((x) => x.pow > 0.9 && t > x.t - 0.2 && t < x.t + 0.16);
    echo.visible = !!h;
    if (!h) return;
    let n = 0;
    for (let e = ECHOES; e > 0; e--) {
      poseAt(Math.max(0, t - e * 0.045)); solve(cur, yaw);
      col.copy(e === 1 ? RED : CRIMSON).multiplyScalar([0, 0.55, 0.6, 0.25][e]);
      const put = (x, y, w, l, a) => { m4.compose(p3.set(x, y, -0.35 - e * 0.05), q4.setFromEuler(eul.set(0, 0, a)), s3.set(l, w, 1)); echo.setMatrixAt(n, m4); echo.setColorAt(n++, col); };
      for (const [a, b] of BONES) { const p = J[a], q = J[b]; put((p.x + q.x) / 2, (p.y + q.y) / 2, 0.1, Math.hypot(q.x - p.x, q.y - p.y) + 0.08, Math.atan2(q.y - p.y, q.x - p.x)); }
      put(J.head.x, J.head.y, 0.27, 0.27, 0);
    }
    echo.count = n; echo.instanceMatrix.needsUpdate = echo.instanceColor.needsUpdate = true;
    q4.identity(); poseAt(t); solve(cur, yaw);
  }

  let popups = [], streak = 0, streakAt = -9;
  function popup(text, x, y, size, color) { popups.push({ cells: letter(text), x, y, size, age: 0, life: size > 1 ? 1 : 0.6, color: new T3.Color(color) }); }

  // the arc a fist or foot leaves behind
  const TR = 26;
  const trailGeo = new T3.BufferGeometry(), trailPos = new Float32Array(TR * 6), trailCol = new Float32Array(TR * 6);
  trailGeo.setAttribute('position', new T3.BufferAttribute(trailPos, 3).setUsage(T3.DynamicDrawUsage));
  trailGeo.setAttribute('color', new T3.BufferAttribute(trailCol, 3).setUsage(T3.DynamicDrawUsage));
  { const idx = []; for (let i = 0; i < TR - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); trailGeo.setIndex(idx); }
  const trailMesh = new T3.Mesh(trailGeo, additive({ vertexColors: true })); trailMesh.frustumCulled = false; scene.add(trailMesh);
  const INNER = { LH: 'LE', RH: 'RE', RE: 'RS', RF: 'RK' };
  const SWEEP = 0.13; // seconds of movement the arc covers

  /** Replays the last moments of the blow in fine steps, so the arc is smooth whatever the frame rate. */
  function drawTrail() {
    const t = playing ? T - playing.start : 0;
    const h = playing && playing.move.hits.filter((x) => x.limb && t > x.t - 0.12 && t < x.t + SWEEP).pop();
    trailMesh.visible = !!h;
    if (!h) return;
    const wide = h.pow > 0.9 ? 0.55 : 0.35, fade = Math.min(1, 0.5 + h.pow * 0.4), end = Math.min(t, h.t + 0.03);
    for (let i = 0; i < TR; i++) {
      const k = i / (TR - 1), at = Math.max(0, t - SWEEP + k * SWEEP);
      poseAt(Math.min(at, end)); solve(cur, yaw);
      const tip = J[h.limb]; tmp.copy(tip).lerp(J[INNER[h.limb]], wide);
      trailPos.set([tip.x, tip.y, tip.z, tmp.x, tmp.y, tmp.z], i * 6);
      col.copy(ACCENT).lerp(WHITE, 0.7 * k * k).multiplyScalar(k * k * fade * clamp(1 - (t - h.t) / SWEEP, 0, 1));
      trailCol.set([col.r, col.g, col.b, 0, 0, 0], i * 6);
    }
    poseAt(t); solve(cur, yaw);
    trailGeo.attributes.position.needsUpdate = trailGeo.attributes.color.needsUpdate = true;
  }

  // MARK: planner
  let T = 0, clock = 0, stop = 0, slowUntil = 0, shake = 0, punch = 0, punchX = 0, moonlight = 0, zoom = 1, kick = 0;
  let plan = [], playing = null, foes = [], lastCombo = -1, side = 1;
  let cur = channels({}), from = cur.slice(), yaw = 0, yawFrom = 0;

  function queueCombo(at, names) {
    if (Math.random() < 0.5) side = -side;
    let ts = at, dodged = null;
    names.forEach((n) => {
      if (n[0] === '-') { side = -side; n = n.slice(1); }
      const move = MOVES[n], item = { move, name: n, start: ts, side };
      plan.push(item);
      if (move.dodge) dodged = { t: ts + move.dodge, side };
      for (const h of move.hits) {
        const f = move.frames.find((k) => Math.abs(k.t - h.t) < 1e-4);
        if (f) solve(f.c, side > 0 ? 0 : Math.PI);
        const kind = move.boss ? 'skull' : h.small ? 'bit' : pick(['eye', 'cookie', 'bug', 'bug', 'eye']);
        const art = ART[kind], to = h.back ? -side : side, hit = h.at ? V(h.at[0] * side, h.at[1], 0) : J[h.limb].clone();
        hit.z = 0;
        if (n === 'uppercut') { hit.x += side * art.radius * 0.5; hit.y += art.radius * 0.3; } else if (h.reach) hit.x += to * h.reach; else if (!h.at) hit.x += side * art.radius * 0.75;
        const arrive = ts + h.t, flight = (move.boss ? 2 : h.small ? 1.1 : 1.45);
        const s0 = dodged ? dodged.side : to;
        const foe = { kind, art, hit, h, side: to, arrive, cells: art.cells.slice(), x: 99, y: 0, ox: 0, oy: 0, vx: 0, vy: 0, flash: 0, spawn: (dodged ? dodged.t : arrive) - flight, boss: move.boss, phase: rand(0, TAU),
          start: V(s0 * (halfW + 0.7), dodged ? 1.6 : h.small ? hit.y + 0.3 : hit.y + rand(-1.6, 1.7), hit.z) };
        if (dodged) { foe.via = V(0, 1.7, 0); foe.viaT = dodged.t; dodged = null; }
        if (h.grab) foe.held = { limb: h.limb, side: move.hits.some((x) => x.back) ? -side : side, until: ts + h.grab.until, crash: ts + h.grab.crash, at: h.grab.at && V(h.grab.at[0] * side, h.grab.at[1], 0) };
        foes.push(foe);
      }
      ts += move.next;
    });
    return ts;
  }

  let planEnd = 1.5;
  function planAhead() {
    while (planEnd < T + 2.6) {
      if (planEnd > 2 && Math.random() < 0.4) { plan.push({ move: MOVES.beckon, name: 'beckon', start: planEnd, side }); planEnd += 0.95; }
      let i; do { i = Math.floor(Math.random() * COMBOS.length); } while (i === lastCombo);
      lastCombo = i;
      planEnd = queueCombo(planEnd, COMBOS[i]) + rand(0.35, 0.8);
    }
  }

  /** Sets `cur` and `yaw` to how he stands `t` seconds into the current move; returns how settled he is, 0 to 1. */
  function poseAt(t) {
    const fr = playing.move.frames;
    let i = 0; while (i < fr.length && t >= fr[i].t) i++;
    yaw = lerp(yawFrom, playing.side > 0 ? 0 : Math.PI, EASE.io(clamp(t / 0.13, 0, 1)));
    if (i === fr.length) { cur = fr[i - 1].c.slice(); return clamp((t - fr[i - 1].t) / 0.25, 0, 1); }
    const a = i ? fr[i - 1].c : from, t0 = i ? fr[i - 1].t : 0, k = fr[i].e((t - t0) / (fr[i].t - t0));
    for (let j = 0; j < N; j++) cur[j] = lerp(a[j], fr[i].c[j], k);
    return 0;
  }

  function advance() {
    while (plan.length && plan[0].start <= T) {
      playing = plan.shift();
      // whole turns look the same, so start from the short way round
      cur[6] = Math.atan2(Math.sin(cur[6]), Math.cos(cur[6])); if (cur[6] > 0.5) cur[6] -= TAU;
      for (const k of [20, 21]) cur[k] = Math.atan2(Math.sin(cur[k]), Math.cos(cur[k]));
      from = cur.slice(); yawFrom = yaw;
    }
    const idle = playing ? poseAt(T - playing.start) : 1;
    // on his toes between exchanges
    const c = cur.slice(), b = Math.sin(clock * 6.2);
    c[1] += b * 0.018 * idle; c[0] += Math.sin(clock * 3.1) * 0.03 * idle;
    c[8] += Math.sin(clock * 6.2 - 0.7) * 0.02 * idle; c[11] += Math.sin(clock * 6.2 - 1.2) * 0.02 * idle; c[7] += Math.cos(clock * 3.1) * 0.02 * idle;
    solve(c, yaw);

    if (playing && playing.move.land && !playing.landed && T - playing.start >= playing.move.land) {
      playing.landed = true; shake = Math.max(shake, 0.5);
      for (let i = 0; i < 12; i++) shards.push({ x: J.pelvis.x + rand(-0.2, 0.2), y: 0.04, z: rand(-0.2, 0.2), vx: rand(-2.4, 2.4), vy: rand(0.4, 1.6), vz: rand(-0.5, 1), r: V(rand(0, 3), rand(0, 3), 0), w: rand(-9, 9), size: 0.03, age: 0, life: 0.5, bounce: 3, spent: true, c: ACCENT.clone().multiplyScalar(0.6), hot: 0 });
    }
  }

  // MARK: impact
  function impact(f) {
    const pow = f.h.pow, at = f.hit, s = f.side;
    const d = V(f.h.dir[0] * s, f.h.dir[1], 0).normalize();
    const body = new T3.Color(f.art.body).lerp(ASH, 0.45), dot = new T3.Color(f.art.dot).lerp(ASH, 0.45);
    // Squashed flat against his fist for the length of the freeze, then blown apart: every cell breaks into pieces, the
    // ones nearest the blow leave fastest, and the whole lot goes the way it was hit.
    const px = f.art.px, pieces = f.boss ? 4 : 3;
    for (const [x, y, isDot] of f.cells) {
      const near = 1 - clamp((x * s + f.art.radius) / (2 * f.art.radius), 0, 1);
      for (let i = 0; i < pieces; i++) {
        const big = i === 0, sp = (6 + pow * 4.5) * (0.45 + near * 0.6) * rand(0.55, 1.5), fan = rand(-0.5, 0.5) + y / f.art.radius * 0.55;
        shards.push({ x: at.x + x * 0.3 - s * f.art.radius * 0.35 + (big ? 0 : rand(-px, px) / 2), y: at.y + y * 1.3 + (big ? 0 : rand(-px, px) / 2), z: at.z - i * 0.01, r: V(0, 0, 0), age: 0, hot: 1,
          vx: (d.x - d.y * s * fan) * sp, vy: (d.y + Math.abs(d.x) * fan) * sp + rand(0, 1.5), vz: rand(-1.5, 2.5), w: rand(-26, 26),
          size: P * (big ? 1.35 : rand(0.6, 1)), life: rand(1, 2.2), bounce: Math.random() < 0.55 ? 2 : 0, c: isDot ? dot : body });
      }
    }
    for (let i = 0, n = Math.round(10 + pow * 10); i < n; i++) {
      const a = Math.atan2(d.y, d.x) + rand(-1.1, 1.1), v = rand(5, 12) * (0.7 + pow * 0.35);
      sparks.push({ x: at.x, y: at.y, z: at.z + 0.1, a, v, len: rand(0.12, 0.34) * (0.8 + pow * 0.4), age: 0, life: rand(0.12, 0.26), c: i % 3 ? WHITE : ASH });
    }
    const fl = oldest(flashes); fl.age = 0; fl.size = 0.5 + pow * 0.42; fl.position.copy(at); fl.position.z += 0.15;
    if (pow > 0.5) { const r = oldest(rings); r.age = 0; r.size = 0.25 + pow * 0.38; r.life = 0.22 + pow * 0.09; r.position.copy(at); r.rotation.set(0, s * 0.9, 0); }
    if (f.boss) { const r = oldest(rings); r.age = 0; r.size = 1.7; r.life = 0.5; r.position.copy(at); r.rotation.set(0, 0, 0); }
    const st = oldest(stars); st.age = 0; st.size = 0.3 + pow * 0.22; st.rotation.z = rand(0, TAU); st.position.copy(at); st.position.z -= 0.12;
    for (const r of ribbons) r.blast(at.x, at.y, s, d.y, 0.6 + pow * 1.1);
    moonlight = Math.max(moonlight, pow * 0.8);
    streak = T - streakAt < 1.4 ? streak + 1 : 1; streakAt = T;
    if (streak > 2) popups = popups.filter((p) => p.size > 1);
    if (f.boss) popup('KO!', -s * Math.min(1.7, halfW - 0.75), 1.4, 2, 0xffffff);
    else if (streak > 2) popup(streak + ' HITS', -s * Math.min(1.35, halfW - 0.5), 1.8, 1, 0xffffff);
    // the weight of a blow is mostly the moment everything holds still
    stop = Math.max(stop, f.h.small ? 0.035 : 0.06 + pow * 0.06);
    if (f.boss) slowUntil = clock + 0.55;
    shake = Math.max(shake, 0.2 + pow * 0.8); punch = Math.max(punch, 0.15 + pow * 0.6); punchX = at.x; kick = s * Math.min(0.16, 0.03 + pow * 0.07);
  }

  /** He has hold of it: a short sharp jolt, nothing breaks yet. */
  function grabbed(f) {
    f.caught = true; f.flash = 1; f.side = f.held.side; // from now on it goes wherever he sends it
    stop = Math.max(stop, 0.06); shake = Math.max(shake, 0.4);
    for (let i = 0; i < 8; i++) sparks.push({ x: f.hit.x, y: f.hit.y, z: 0.1, a: rand(0, TAU), v: rand(2, 5), len: rand(0.08, 0.16), age: 0, life: 0.16, c: WHITE });
  }

  /** Enemies in flight barge each other aside, and debris knocks lumps out of whatever it runs into. */
  function collide(d, dt) {
    const flying = foes.filter((f) => T > f.spawn && !f.caught && Math.abs(f.x) < halfW + 0.3);
    flying.forEach((a, i) => {
      for (const b of flying.slice(i + 1)) {
        const dx = b.x - a.x, dy = b.y - a.y, gap = (a.art.radius + b.art.radius) * 0.95, l = Math.hypot(dx, dy) || 1;
        if (l < gap) { const push = (gap - l) * 60 * d; a.vx -= dx / l * push; a.vy -= dy / l * push * 1.6 + 0.01; b.vx += dx / l * push; b.vy += dy / l * push * 1.6 + 0.01; }
      }
      for (const s of shards) {
        if (s.spent || Math.abs(s.x - a.x) > a.art.radius || Math.abs(s.y - a.y) > a.art.radius) continue;
        const v = Math.hypot(s.vx, s.vy); if (v < 2) continue;
        s.spent = true;
        a.vx = clamp(a.vx + s.vx * 0.1, -5, 5); a.vy = clamp(a.vy + s.vy * 0.12, -4, 4); a.flash = Math.min(0.7, a.flash + 0.2);
        if (a.cells.length > a.art.cells.length * 0.75 && Math.random() < 0.35) {
          const [c] = a.cells.splice(Math.floor(Math.random() * a.cells.length), 1);
          shards.push({ x: a.x + c[0], y: a.y + c[1], z: 0.05, r: V(0, 0, 0), age: 0, hot: 1, spent: true, vx: s.vx * 0.6, vy: s.vy * 0.6 + rand(0, 2), vz: 1, w: rand(-20, 20), size: P * 1.35, life: rand(0.8, 1.6), bounce: 1, c: new T3.Color(a.art.body).lerp(ASH, 0.45) });
        }
        s.vx *= -0.35; s.vy = rand(-1, 3);
      }
    });
    for (const f of foes) { // knocked off course, then back on it in time for his fist
      f.vx += (-f.ox * 70 - f.vx * 9) * d; f.vy += (-f.oy * 70 - f.vy * 9) * d;
      f.ox += f.vx * d; f.oy += f.vy * d; f.flash = Math.max(0, f.flash - dt * 6);
    }
  }

  const fp = V(0, 0, 0);
  function drawFoe(f) {
    if (f.caught) {
      const w = f.held;
      if (T < w.until || !w.at) { fp.subVectors(J[w.limb], J.chest).setZ(0).normalize().multiplyScalar(f.art.radius * 0.8).add(J[w.limb]); w.from = fp.clone(); }
      else fp.lerpVectors(w.from || f.hit, w.at, clamp((T - w.until) / (w.crash - w.until), 0, 1));
      fp.x += Math.sin(T * 90) * 0.02; f.hit.copy(fp).setZ(0);
    } else if (f.via && T < f.viaT) {
      fp.lerpVectors(f.start, f.via, clamp((T - f.spawn) / (f.viaT - f.spawn), 0, 1));
    } else if (f.via) { // overshot him: round in a loop and back
      const k = clamp((T - f.viaT) / (f.arrive - f.viaT), 0, 1), e = lerp(k, k * k, 0.25), u = 1 - e, cx = f.side * 3.1, cy = 1.9;
      fp.set(u * u * f.via.x + 2 * u * e * cx + e * e * f.hit.x, u * u * f.via.y + 2 * u * e * cy + e * e * f.hit.y, lerp(f.via.z, f.hit.z, e));
    } else {
      const k = clamp((T - f.spawn) / (f.arrive - f.spawn), 0, 1), e = lerp(k, k * k * k, 0.55), w = (1 - e) * Math.min(1, k * 4);
      fp.lerpVectors(f.start, f.hit, e);
      fp.y += Math.sin(T * 7 + f.phase) * 0.12 * w;
    }
    if (!f.caught) { const free = clamp((f.arrive - T) / 0.3, 0, 1); fp.x += f.ox * free; fp.y += f.oy * free; }
    f.x = fp.x; f.y = fp.y;
    const s = f.side, jit = f.boss && Math.sin(T * 40) > 0.4 ? P : 0;
    const half = f.boss ? P / 2 : 0; // odd-sized cells sit on pixel centres
    fp.x = snapX(fp.x) + half; fp.y = snapY(fp.y) + half;
    q4.identity();
    const hop = Math.floor(T * 8 + f.phase) % 2; // two-frame wiggle
    for (const [x, y, isDot] of f.cells) {
      const foot = f.kind === 'bug' && Math.abs(y) > f.art.px * 2.5 ? (hop ? f.art.px / 2 : 0) * Math.sign(x) : 0;
      cube(fp.x + x + foot + (Math.floor(y / f.art.px) % 2 ? jit : 0), fp.y + y, fp.z, f.art.px * 1.01, col.setHex(isDot ? f.art.dot : f.art.body).lerp(WHITE, f.flash));
    }
    if (f.caught) return;
    // stray pixels streaming off behind it
    const from = f.via && T >= f.viaT ? -s : (f.via ? -s : s);
    for (let i = 1; i <= (f.boss ? 9 : f.h.small ? 2 : 5); i++) {
      const g = ((T * 2.2 + i * 0.37 + f.phase) % 1);
      cube(fp.x + from * (f.art.radius + g * 0.55), fp.y + Math.sin(i * 12.9 + f.phase) * f.art.radius * 0.8, fp.z, f.art.px * 0.8 * (1 - g), col.setHex(f.art.body));
    }
  }

  // MARK: frame
  function step(dt) {
    clock += dt;
    let rate = 1;
    if (stop > 0) { stop -= dt; rate = 0.03; }
    else if (clock < slowUntil) rate = lerp(0.3, 1, Math.pow(1 - (slowUntil - clock) / 0.55, 2));
    else { // time stretches just before a finishing blow lands
      const b = foes.find((f) => f.boss);
      if (b && b.arrive - T < 0.13) rate = 0.42;
    }
    const d = dt * rate;
    T += d;
    planAhead();
    advance();

    cubeCount = 0;
    for (const f of foes) if (f.held && !f.caught && T >= f.arrive) grabbed(f);
    const ends = (f) => f.held ? f.held.crash : f.arrive, landed = foes.filter((f) => T >= ends(f));
    if (landed.length) { foes = foes.filter((f) => T < ends(f)); landed.forEach(impact); }
    collide(d, dt);
    for (const f of foes) if (T > f.spawn) drawFoe(f);

    shards = shards.filter((s) => s.age < s.life && Math.abs(s.x) < halfW + 1 && s.y > bottom);
    for (const s of shards) {
      s.age += d; s.hot = Math.max(0, s.hot - dt * 6);
      s.vy -= 7.5 * d; s.x += s.vx * d; s.y += s.vy * d; s.z += s.vz * d;
      const drag = Math.exp(-1.1 * d); s.vx *= drag; s.vz *= drag;
      if (s.bounce > 0 && s.y < s.size / 2 && s.y > -0.3 && s.vy < 0 && Math.abs(s.x) < halfW - 0.3) { s.bounce--; s.y = s.size / 2; // off the search bar; the rest rains down the page
        s.vy *= -0.45; s.vx *= 0.75; s.w *= 0.6;
      }
      s.r.x += s.w * d; s.r.y += s.w * 0.7 * d;
      const v = Math.hypot(s.vx, s.vy), size = s.size * Math.min(1, (1 - s.age / s.life) * 2.5), quick = rate > 0.1 ? clamp((v - 4) / 6, 0, 1) : 0;
      if (rate < 0.1) q4.identity(); else if (quick > 0) q4.setFromEuler(eul.set(0, 0, Math.atan2(s.vy, s.vx))); else q4.setFromEuler(eul.set(s.r.x, s.r.y, 0));
      cube(s.x, s.y, s.z, size, col.copy(s.c).lerp(WHITE, s.hot), 1 + quick * 3); // smears while it's really moving
    }
    q4.identity();
    // lettering is pinned to the screen, not the scene, so that it stays crisp while the camera jolts
    aim(dt);
    popups = popups.filter((p) => (p.age += dt) < p.life);
    const hud = (x, y, z, size, c) => cube(camera.position.x + x * zoom, camera.position.y + (y + SINK - VIEW / 2) * zoom, z, size * zoom, c);
    for (const p of popups) {
      const u = p.size * P, rise = Math.floor(EASE.out(Math.min(1, p.age * 3)) * 6) * P, half = p.size % 2 ? P / 2 : 0, x = snapX(p.x) + half, y = snapY(p.y) + half;
      if (p.life - p.age < 0.2 && Math.floor(p.age * 24) % 2) continue; // blinks out, as they always did
      for (const [cx, cy] of p.cells) {
        if (p.size > 1) hud(x + cx * u + P, y + rise + cy * u - P, -0.01, u, SHADOW);
        hud(x + cx * u, y + rise + cy * u, 0.02 - u / 2, u, p.color);
      }
    }
    cubes.count = cubeCount; cubes.instanceMatrix.needsUpdate = true; cubes.instanceColor.needsUpdate = true;

    // sparks and flashes run on real time so that they crackle through the hold
    const e = dt * (rate < 0.1 ? 0.45 : 1);
    sparks = sparks.filter((s) => s.age < s.life).slice(-MAXS);
    sparks.forEach((s, i) => {
      s.age += e; const k = 1 - s.age / s.life;
      s.x += Math.cos(s.a) * s.v * e; s.y += Math.sin(s.a) * s.v * e;
      m4.compose(p3.set(s.x, s.y, s.z), q4.setFromEuler(eul.set(0, 0, s.a)), s3.set(s.len * (0.4 + k), P * (0.6 + k * 0.7), 0.004));
      lines.setMatrixAt(i, m4); lines.setColorAt(i, col.copy(s.c).multiplyScalar(k));
    });
    q4.identity();
    lines.count = sparks.length; lines.instanceMatrix.needsUpdate = true; lines.instanceColor.needsUpdate = true;
    for (const f of flashes) {
      f.age += e; const k = 1 - f.age / 0.16; f.visible = k > 0;
      if (f.visible) { f.scale.setScalar(f.size * (1.25 - 0.4 * k)); f.material.color.copy(WHITE).lerp(ACCENT, 1 - k).multiplyScalar(k); }
    }
    for (const m of stars) {
      m.age += e; const k = m.age / 0.13; m.visible = k < 1;
      if (m.visible) { m.scale.setScalar(m.size * (0.7 + 0.5 * k)); m.material.color.setHex(k < 0.5 ? 0xffffff : k < 0.75 ? 0xffffcc : 0xcc9966); }
    }
    moonlight *= Math.exp(-6 * dt); moon.material.uniforms.lit.value = moonlight;
    for (const r of rings) {
      r.age += e; const k = r.age / r.life; r.visible = k < 1;
      if (r.visible) { r.scale.setScalar(r.size * EASE.out(k) + 0.03); r.material.color.copy(ACCENT).lerp(WHITE, 0.4 * (1 - k)).multiplyScalar(0.8 * (1 - k)); }
    }

    draw3D(Math.max(d, dt * 0.35), clock); // ribbons never stop dead
    drawTrail();
    drawEchoes();
    present();
  }

  /** Frames him with the floor pinned to the bottom edge, so his feet never leave the search bar while the camera moves in. */
  function aim(dt) {
    shake *= Math.exp(-9 * dt); punch *= Math.exp(-5 * dt);
    kick *= Math.exp(-14 * dt); // the frame itself is knocked the way of the blow
    zoom = 1 - 0.12 * Math.min(1, punch);
    const h = VIEW * zoom, jolt = shake * 0.045;
    camera.position.set(clamp(punchX, -1, 1) * 0.16 * punch - kick + Math.sin(clock * 71) * jolt, h / 2 - SINK + Math.abs(Math.sin(clock * 83)) * jolt * 0.4, h / 2 / Math.tan(FOV * Math.PI / 360));
    camera.rotation.set(0, 0, Math.sin(clock * 47) * shake * 0.006);
  }

  // MARK: running
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let running = false, last = 0, frame = 0;
  function loop(now) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (dt > 0) step(dt);
  }
  /** Reduce Motion: he simply stands guard. */
  function still() {
    cur = channels({}); yaw = 0; solve(cur, 0);
    for (let i = 0; i < 90; i++) draw3D(1 / 60, i / 60);
    cubes.count = lines.count = 0; trailMesh.visible = echo.visible = false;
    for (const m of [...flashes, ...rings, ...stars]) m.visible = false;
    shake = punch = kick = 0; aim(0); present();
  }
  function update() {
    cancelAnimationFrame(frame); frame = 0;
    if (calm.matches) still();
    else if (running) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }
  calm.addEventListener('change', update);
  addEventListener('resize', () => { resize(); if (calm.matches) still(); else if (!running) present(); });

  resize();
  solve(cur, 0);
  window.fighter = {
    /** Called by the app as the home page scrolls him in and out of view. */
    run(on) { if (on !== running) { running = on; update(); } },
    step
  };
  if (calm.matches) still();
  if (opts.autoplay !== false) window.fighter.run(true);
})();
