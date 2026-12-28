// The outlines of common aircraft from above, worked out from their sizes in metres. Lengths and wingspans are close to the
// real ones. How deep wings and tails are, and where they sit, is only roughly right.
import { shape } from './flight.js';

const RAD = Math.PI / 180;
const LARGEST = 80; // metres, about the wings of an A380
const TALLEST = 38; // pixels for a plane of that size

/** Pixels for each metre. Small planes are drawn larger than they are, or a Cessna would be a dot next to an A380. */
const scaleOf = (size) => (TALLEST * (size / LARGEST) ** 0.32) / size;

/** A closed line through points. All go round the same way, so that no holes appear where parts overlap. */
function closed(points) {
  const area = points.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  const round = area < 0 ? [...points].reverse() : points;
  return `M${round.map((point) => point.map((v) => Number(v.toFixed(1))).join(' ')).join('L')}Z`;
}

const mirrored = (points) => [closed(points), closed(points.map(([x, y]) => [-x, y]))];

/** A pod with a round front, such as an engine. */
const pod = (x, front, width, length) => [
  [x - width / 2, front + width * 0.35], [x - width * 0.3, front], [x + width * 0.3, front], [x + width / 2, front + width * 0.35],
  [x + width / 2, front + length * 0.7], [x + width * 0.3, front + length], [x - width * 0.3, front + length], [x - width / 2, front + length * 0.7],
];

/**
 * An outline as an SVG path, nose up around 0, 0. Sizes are in metres, and places are counted from the nose.
 * `wing`: where its front meets the middle as a part of the length, how deep it is there and at the tip, the angle of its
 * front, and its `ends`. `engines`: each on one side, `out` from the middle and `wide`, in front of the wing, at the `rear`
 * or with a propeller (`prop`). `tail`: how wide, how deep and at which angle, at the `top` of the fin or lower. `point`: how
 * pointed the nose is. `nose`: the width of a propeller there.
 */
export function outline({ long, span, body, wing, engines = [], tail, point = 1, nose = 0 }) {
  const size = scaleOf(Math.max(long, span));
  const px = (v, least = 0) => Math.max(v * size, least);
  const top = px(-long / 2, -Infinity);
  const half = px(body * 0.62, 1.3); // a little wider than real, to be seen
  const parts = [];

  const round = [[0, 0], [0.45, 0.25], [0.78, 0.8], [1, 1.9]]; // from the tip of the nose, in halves of the body
  const back = px(long);
  const side = [...round.map(([x, y]) => [x * half, top + y * half * point]), [half, top + back * 0.66], [half * 0.72, top + back * 0.82], [half * 0.3, top + back]];
  parts.push(closed([...side, ...[...side].reverse().map(([x, y]) => [-x, y])]));

  const reach = px(span / 2);
  const slope = Math.tan(wing.sweep * RAD);
  const front = top + back * wing.at;
  const edge = (x) => front + x * slope;
  const deep = px(wing.root);
  const thin = px(wing.tip, 1.1);
  const kink = reach * (wing.kink ?? 0.36);
  const inner = wing.straight ? [] : [[kink, Math.max(front + deep + kink * slope * 0.12, edge(kink) + thin)]];
  const ends = {
    raked: [[reach * 0.88, edge(reach * 0.88)], [reach, edge(reach) + px(span * 0.028)], [reach * 0.985, edge(reach) + px(span * 0.028) + 0.8], [reach * 0.86, edge(reach * 0.86) + thin * 1.25]],
    curled: [[reach * 0.93, edge(reach * 0.93)], [reach * 0.985, edge(reach) + 0.4], [reach, edge(reach) + thin + 1.3], [reach * 0.95, edge(reach * 0.95) + thin]],
    upright: [[reach - 0.9, edge(reach - 0.9)], [reach, edge(reach) + 0.2], [reach, edge(reach) + thin + 1.5], [reach - 0.9, edge(reach) + thin]],
    fence: [[reach - 0.9, edge(reach - 0.9)], [reach - 0.9, edge(reach) - 0.9], [reach, edge(reach) - 0.6], [reach, edge(reach) + thin + 1], [reach - 0.9, edge(reach) + thin]],
    plain: [[reach, edge(reach)], [reach, edge(reach) + thin]],
  }[wing.ends ?? 'plain'];
  parts.push(...mirrored([[0, front], ...(wing.box ? [[reach * wing.box, front]] : []), ...ends, ...(wing.box ? [[reach * wing.box, front + deep]] : inner), [0, front + deep]]));

  for (const { out, wide, rear, prop } of engines) {
    const width = px(wide * 1.15, 1.9);
    if (rear) {
      parts.push(...mirrored(pod(half * 0.8 + width * 0.5, top + back * rear, width, px(wide * 2.6))));
    } else {
      const x = Math.max(px(out), half + width * 0.75);
      const ahead = edge(x) - px(wide * (prop ? 2 : 1.35), 1.6);
      parts.push(...mirrored(pod(x, ahead, width, px(wide * 2.5) + 1)));
      if (prop) parts.push(...mirrored([[x - px(prop / 2), ahead - 0.2], [x + px(prop / 2), ahead - 0.2], [x + px(prop / 2), ahead + 0.7], [x - px(prop / 2), ahead + 0.7]]));
    }
  }
  if (nose) parts.push(closed([[-px(nose / 2), top - 0.3], [px(nose / 2), top - 0.3], [px(nose / 2), top + 0.6], [-px(nose / 2), top + 0.6]]));

  const wide = px(tail.span / 2);
  const lean = wide * Math.tan(tail.sweep * RAD);
  const thinTail = px(tail.tip, 1);
  const last = top + back - Math.max(px(tail.root), lean + thinTail) - (tail.top ? 0 : px(long * (tail.up ?? 0.03))); // on top of the fin, it is the end of the plane
  parts.push(...mirrored([[0, last], [wide, last + lean], [wide, last + lean + thinTail], [0, last + px(tail.root)]]));
  return parts.join('');
}

/** The planes of one family: what they share, and what is different for each. */
const family = (shared, planes) => Object.entries(planes).map(([types, { wing, tail, ...own }]) => [types, { ...shared, ...own, wing: { ...shared.wing, ...wing }, tail: { ...shared.tail, ...tail } }]);
const size = (long, span, more) => ({ long, span, ...more });
const [fence, upright, raked, curled, plain] = ['fence', 'upright', 'raked', 'curled', 'plain'].map((ends) => ({ wing: { ends } }));
const under = (...engines) => ({ engines: engines.map(([out, wide]) => ({ out, wide })) });

/** Sizes by aircraft type. Types that look the same from above share one line. */
const SIZES = [
  // Airbus
  ...family({ body: 4.1, point: 0.7, wing: { at: 0.3, root: 7.2, tip: 1.5, sweep: 27, ends: 'fence' }, tail: { span: 12.45, root: 3.9, tip: 1.4, sweep: 32 }, ...under([5.75, 2.2]) }, {
    A318: size(31.4, 34.1), A319: size(33.8, 34.1), A320: size(37.6, 34.1), A321: size(44.5, 34.1),
    A19N: size(33.8, 35.8, { ...upright, ...under([5.75, 2.8]) }), A20N: size(37.6, 35.8, { ...upright, ...under([5.75, 2.8]) }), A21N: size(44.5, 35.8, { ...upright, ...under([5.75, 2.8]) }),
  }),
  ...family({ body: 3.7, wing: { at: 0.33, root: 6.3, tip: 1.3, sweep: 28, ends: 'curled' }, tail: { span: 12.2, root: 3.6, tip: 1.3, sweep: 33 }, ...under([5.3, 2.6]) }, { BCS1: size(35, 35.1), BCS3: size(38.7, 35.1) }),
  ...family({ body: 5.64, point: 0.8, wing: { at: 0.3, root: 11, tip: 2.3, sweep: 32, ends: 'fence' }, tail: { span: 19.4, root: 6.2, tip: 2.2, sweep: 34 }, ...under([9.37, 3]) }, {
    A332: size(58.8, 60.3), A333: size(63.7, 60.3), A339: size(63.7, 64, { ...curled, ...under([9.37, 3.7]) }),
  }),
  ...family({ body: 5.96, point: 0.9, wing: { at: 0.31, root: 12.5, tip: 2, sweep: 35, ends: 'curled' }, tail: { span: 18.7, root: 6.4, tip: 2.3, sweep: 37 }, ...under([10.5, 3.7]) }, { A359: size(66.8, 64.8), A35K: size(73.8, 64.8) }),
  ...family({ body: 7.4, point: 0.8, wing: { at: 0.25, root: 19, tip: 3.6, sweep: 36, ends: 'fence', kink: 0.38 }, tail: { span: 30.4, root: 9, tip: 3.4, sweep: 38 }, ...under([14.9, 3.6], [25.7, 3.6]) }, { A388: size(72.7, 79.8) }),
  // Boeing
  ...family({ body: 3.7, point: 1.7, wing: { at: 0.32, root: 7.6, tip: 1.4, sweep: 28, ends: 'upright', kink: 0.3 }, tail: { span: 14.35, root: 4.2, tip: 1.3, sweep: 36 }, ...under([4.83, 2.1]) }, {
    'B733 B734': size(35, 28.9, plain), B737: size(33.6, 35.8), B738: size(39.5, 35.8), B739: size(42.1, 35.8),
    B38M: size(39.5, 35.9, { ...fence, ...under([4.95, 2.9]) }), B39M: size(42.2, 35.9, { ...fence, ...under([4.95, 2.9]) }),
  }),
  ...family({ body: 3.35, wing: { at: 0.4, root: 6, tip: 1.3, sweep: 27, kink: 0.3 }, tail: { span: 11.8, root: 3.4, tip: 1.8, sweep: 33, top: true }, engines: [{ wide: 1.8, rear: 0.71 }] }, { B712: size(37.8, 28.4), 'MD82 MD83 MD88': size(45.1, 32.9), MD90: size(46.5, 32.9) }),
  ...family({ body: 6.5, point: 1.2, wing: { at: 0.21, root: 16.5, tip: 4, sweep: 40, ends: 'upright' }, tail: { span: 22.2, root: 8.5, tip: 2.6, sweep: 41 }, ...under([11.7, 2.9], [20.8, 2.9]) }, { B744: size(70.7, 64.4), B748: size(76.3, 68.4, raked) }),
  ...family({ body: 3.76, point: 1.5, wing: { at: 0.32, root: 8.6, tip: 1.7, sweep: 27, ends: 'upright' }, tail: { span: 15.2, root: 4.8, tip: 1.7, sweep: 33 }, ...under([6.5, 2.7]) }, { B752: size(47.3, 38), B753: size(54.4, 38) }),
  ...family({ body: 5.03, wing: { at: 0.29, root: 10.5, tip: 2, sweep: 34 }, tail: { span: 18.6, root: 6, tip: 1.8, sweep: 36 }, ...under([7.9, 2.9]) }, { B762: size(48.5, 47.6), B763: size(54.9, 47.6), B764: size(61.4, 51.9, raked) }),
  ...family({ body: 6.2, wing: { at: 0.31, root: 14, tip: 2, sweep: 34, ends: 'raked' }, tail: { span: 21.5, root: 7.4, tip: 2.4, sweep: 38 }, ...under([9.6, 4.2]) }, { B772: size(63.7, 60.9, { ...plain, ...under([9.6, 3.8]) }), B77L: size(63.7, 64.8), B77W: size(73.9, 64.8) }),
  ...family({ body: 5.77, point: 1.6, wing: { at: 0.29, root: 12, tip: 1.6, sweep: 34, ends: 'raked' }, tail: { span: 19.8, root: 6.6, tip: 2, sweep: 38 }, ...under([9.7, 3.5]) }, { B788: size(56.7, 60.1), B789: size(62.8, 60.1), B78X: size(68.3, 60.1) }),
  // Regional
  ...family({ body: 3, wing: { at: 0.32, root: 5.6, tip: 1.2, sweep: 26, ends: 'upright', kink: 0.33 }, tail: { span: 10, root: 3, tip: 1.3, sweep: 32 }, ...under([4.4, 1.7]) }, {
    E170: size(29.9, 26), E75S: size(31.7, 26), E75L: size(31.7, 28.7, curled), E190: size(36.2, 28.7, { tail: { span: 12.1 } }), E195: size(38.7, 28.7, { tail: { span: 12.1 } }),
    E290: size(36.2, 33.7, { ...raked, tail: { span: 12.1 }, ...under([5.1, 2.3]) }), E295: size(41.5, 35.1, { ...raked, tail: { span: 12.1 }, ...under([5.1, 2.3]) }),
  }),
  ...family({ body: 2.69, point: 1.4, wing: { at: 0.4, root: 5.2, tip: 1.1, sweep: 27, ends: 'upright', kink: 0.3 }, tail: { span: 8.5, root: 2.7, tip: 1.6, sweep: 32, top: true }, engines: [{ wide: 1.5, rear: 0.72 }] }, {
    'CRJ1 CRJ2': size(26.8, 21.2, { tail: { span: 6.3 } }), CRJ7: size(32.3, 23.2), CRJ9: size(36.2, 24.9), CRJX: size(39.1, 26.2),
  }),
  ...family({ body: 2.28, point: 1.7, wing: { at: 0.4, root: 4.2, tip: 1.1, sweep: 24, kink: 0.3 }, tail: { span: 7.6, root: 2.2, tip: 1.4, sweep: 24, top: true }, engines: [{ wide: 1.5, rear: 0.71 }] }, { E135: size(26.3, 20), 'E45X E145': size(29.9, 20) }),
  ...family({ body: 2.87, wing: { at: 0.41, root: 2.7, tip: 1.5, sweep: 2, straight: true, box: 0.4 }, tail: { span: 7.4, root: 2.1, tip: 1.2, sweep: 8, top: true }, engines: [{ out: 4.05, wide: 1.1, prop: 3.9 }] }, {
    'AT43 AT45 AT46': size(22.7, 24.6), 'AT72 AT73 AT75 AT76': size(27.2, 27),
  }),
  ...family({ body: 2.69, wing: { at: 0.43, root: 3, tip: 1.4, sweep: 3, straight: true, box: 0.35 }, tail: { span: 9.3, root: 2.4, tip: 1.7, sweep: 6, top: true }, engines: [{ out: 4.4, wide: 1.5, prop: 4.1 }] }, {
    'DH8A DH8B': size(22.3, 25.9), DH8C: size(25.7, 27.4), DH8D: size(32.8, 28.4),
  }),
  // Private jets
  ...family({ body: 1.7, point: 1.4, wing: { at: 0.42, root: 2.6, tip: 1, sweep: 6, straight: true }, tail: { span: 5.4, root: 1.5, tip: 0.7, sweep: 18, top: true }, engines: [{ wide: 0.9, rear: 0.62 }] }, {
    C510: size(12.4, 13.2), 'C525 C25A': size(14, 15.1), 'C25B C25C': size(15.6, 16.3), 'C550 C560': size(14.9, 16.5, { tail: { span: 5.8, sweep: 5, top: false } }), C56X: size(16, 17.2, { body: 1.9, tail: { span: 6.6, sweep: 12, top: false } }),
  }),
  ...family({ body: 2, point: 1.4, wing: { at: 0.4, root: 4, tip: 1.1, sweep: 24, ends: 'curled', kink: 0.3 }, tail: { span: 6.6, root: 1.9, tip: 1, sweep: 28, top: true }, engines: [{ wide: 1.2, rear: 0.64 }] }, {
    E50P: size(12.8, 12.3, { wing: { at: 0.42, root: 2.6, sweep: 8, ends: 'plain' } }), E55P: size(15.9, 16.2, { wing: { root: 3.2 } }), C68A: size(19, 22, { wing: { sweep: 15 } }), 'E545 E550': size(19.7, 21.5), 'CL30 CL35': size(20.9, 21), H25B: size(15.6, 15.7, { wing: { root: 3.2, sweep: 20, ends: 'plain' } }), BE40: size(14.8, 13.3, { wing: { root: 3, sweep: 20, ends: 'plain' } }),
  }),
  ...family({ body: 2.5, point: 1.6, wing: { at: 0.37, root: 6, tip: 1.3, sweep: 31, ends: 'curled', kink: 0.35 }, tail: { span: 9.5, root: 2.8, tip: 1.4, sweep: 33, top: true }, engines: [{ wide: 1.6, rear: 0.66 }] }, {
    CL60: size(20.9, 19.6, { body: 2.7, wing: { at: 0.41, root: 4.4, sweep: 27 }, tail: { span: 6.2 } }), C750: size(22, 19.4, { wing: { at: 0.4, root: 4.4, sweep: 38 } }), F2TH: size(20.2, 21.4, { wing: { at: 0.4, root: 4.5 } }), GLF4: size(26.9, 23.7), GLF5: size(29.4, 28.5), GLF6: size(30.4, 30.4, { wing: { sweep: 36 } }), GL5T: size(29.5, 28.7, { body: 2.7, wing: { sweep: 35 } }), GLEX: size(30.3, 28.7, { body: 2.7, wing: { sweep: 35 } }),
  }),
  // Propellers
  ...family({ body: 1.1, point: 0.8, wing: { at: 0.22, root: 1.65, tip: 1.1, sweep: 0, straight: true, box: 0.5 }, tail: { span: 3.4, root: 1.1, tip: 0.7, sweep: 6, up: 0.02 }, nose: 1.9 }, {
    'C150 C152': size(7.3, 10.1), 'C172 C72R': size(8.3, 11), 'C182 C82T C82R': size(8.8, 11, { nose: 2.2 }), 'C206 T206': size(8.6, 11), C208: size(12.7, 15.9, { body: 1.7, wing: { at: 0.31, root: 2, tip: 1.2 }, tail: { span: 6.2, root: 1.5, tip: 1 }, nose: 2.7 }),
  }),
  ...family({ body: 1.2, point: 0.8, wing: { at: 0.27, root: 1.7, tip: 1.1, sweep: 4, straight: true }, tail: { span: 3.6, root: 1, tip: 0.7, sweep: 5, up: 0.02 }, nose: 1.9 }, {
    'P28A P28B P28R': size(7.3, 10.7, { wing: { root: 1.65, tip: 1.65, sweep: 0 } }), 'PA32 P32R': size(8.4, 11, { wing: { root: 1.7, tip: 1.7, sweep: 0 } }), SR20: size(7.9, 10.9, { wing: { tip: 0.8 } }), 'SR22 S22T': size(7.9, 11.7, { wing: { tip: 0.8 } }),
    'BE33 BE35 BE36': size(8.1, 10.2, { wing: { root: 2.1 } }), 'M20P M20T': size(8.1, 11, { wing: { at: 0.3, sweep: -2 } }), DA40: size(8.1, 11.9, { wing: { at: 0.3, root: 1.3, tip: 0.7 }, tail: { top: true } }), DV20: size(7.3, 10.9, { wing: { at: 0.27, root: 1.2, tip: 0.8 }, tail: { top: true, span: 2.7 } }),
    'TBM7 TBM8 TBM9': size(10.7, 12.8, { body: 1.3, wing: { at: 0.36, root: 1.8, tip: 1.1 }, tail: { span: 5, root: 1.3 }, nose: 2.3 }), PC12: size(14.4, 16.3, { body: 1.7, wing: { at: 0.36, root: 2.3, tip: 1.2 }, tail: { span: 5.2, root: 1.5, tip: 1.1, top: true }, nose: 2.7 }),
  }),
  ...family({ body: 1.5, wing: { at: 0.33, root: 2.5, tip: 1.2, sweep: 5, straight: true }, tail: { span: 5.6, root: 1.5, tip: 0.9, sweep: 15 }, engines: [{ out: 2.6, wide: 0.9, prop: 2.4 }] }, {
    PA44: size(8.4, 11.8, { body: 1.2, wing: { root: 1.7, tip: 1.2, sweep: 0 }, tail: { span: 3.5, root: 1.1, tip: 0.8, sweep: 5, top: true }, engines: [{ out: 1.8, wide: 0.8, prop: 1.9 }] }),
    DA42: size(8.6, 13.4, { body: 1.2, wing: { root: 1.5, tip: 0.8, sweep: 3 }, tail: { span: 3.3, root: 1, tip: 0.7, sweep: 5, top: true }, engines: [{ out: 1.7, wide: 0.8, prop: 1.9 }] }),
    'BE55 BE58 BE95': size(9.1, 11.5, { body: 1.2, wing: { root: 2.1, tip: 1 }, tail: { span: 4.8, root: 1.2, tip: 0.7, sweep: 12 }, engines: [{ out: 1.7, wide: 0.8, prop: 1.9 }] }),
    BE9L: size(10.8, 15.3), BE20: size(13.4, 16.6, { tail: { top: true } }), 'B350 BE30': size(14.2, 17.7, { tail: { top: true } }),
  }),
];

/** For planes whose type is not known or not common. `reach` is how far an outline goes from its middle, in pixels. */
export const PLAIN = {
  jet: { path: 'M0-14 2-11V-3.5L13 4V6.6L2 3V9.5L5.4 12.2V14L0 12.6-5.4 14V12.2L-2 9.5V3L-13 6.6V4L-2-3.5V-11Z', reach: 14 },
  light: { path: 'M0-11 1.8-8.5V-5H13V-1.2L1.8 .4 1.2 8 5 9.4V11.6L0 11-5 11.6V9.4L-1.2 8-1.8 .4-13-1.2V-5H-1.8V-8.5Z', reach: 13 },
  rotor: { path: 'M0-7C3-7 3.6-3 3-.6L10 6.4 8.4 8 2 2 1 10H3.4V12.4H-3.4V10H-1L-2 2-8.4 8-10 6.4-3-.6-10-7.6-8.4-9.2-2.6-4.4C-2-6-1.2-7 0-7L2.6-4.4 8.4-9.2 10-7.6 3-.6Z', reach: 12.4 },
};

/** The outline of each aircraft type that has its own. */
export const PLANES = Object.fromEntries(SIZES.flatMap(([types, plane]) => {
  const long = Math.max(plane.long, plane.span);
  const drawn = { path: outline(plane), reach: (long * scaleOf(long)) / 2 };
  return types.split(' ').map((type) => [type, drawn]);
}));

/** What a plane looks like from above, as { name, path, reach }. */
export function lookOf(plane) {
  const own = Object.hasOwn(PLANES, plane.type ?? '');
  const name = own ? plane.type : shape(plane);
  return { name, ...(own ? PLANES : PLAIN)[name] };
}
