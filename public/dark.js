// The colours of the dark map, for each layer of the light one and for the app's own layers.
import { SIGNS } from './apron.js';

const LAND = '#1c2740';
const SEA = '#111a2e';
const NAMES = '#dbe4f1';
const AIR = '#b9a6f2';

const US_AREA = ['match', ['get', 'kind'], 'ice', '#6db4ee', '#f2a33a'];

const OWN = {
  ...SIGNS,
  'sign-gates': { 'text-color': NAMES, 'text-halo-color': SEA },
  night: { 'fill-color': '#000', 'fill-opacity': 0.42 },
  'us-areas': { 'fill-color': US_AREA },
  'us-areas-edge': { 'line-color': US_AREA },
  'us-areas-name': { 'text-color': '#e8d3a8', 'text-halo-color': SEA },
  'warnings-name': { 'text-color': '#ffb27a', 'text-halo-color': SEA },
  'storms-name': { 'text-color': '#ffb27a', 'text-halo-color': SEA },
  'storms-later': { 'text-color': '#ffb27a', 'text-halo-color': SEA },
  winds: { 'text-color': '#b8c7dd', 'text-halo-color': SEA },
  areas: { 'line-color': AIR },
  'areas-name': { 'text-color': AIR, 'text-halo-color': SEA },
  'delays-name': { 'text-color': '#ffb27a', 'text-halo-color': SEA },
  flown: { 'line-color': '#5fd3b0' },
  'flown-dots': { 'circle-color': '#5fd3b0', 'circle-stroke-color': SEA },
  'flown-name': { 'text-color': '#8be3c8', 'text-halo-color': SEA },
  'mine-done': { 'line-color': '#7fb4ff' },
  'mine-next': { 'line-color': '#7fb4ff' },
  'mine-dots': { 'circle-color': '#7fb4ff', 'circle-stroke-color': SEA },
  'mine-ring': { 'circle-color': SEA, 'circle-stroke-color': '#7fb4ff' },
  'mine-here': { 'text-color': '#b5d3ff', 'text-halo-color': SEA },
  'mine-name': { 'text-color': '#b5d3ff', 'text-halo-color': SEA },
  rings: { 'line-color': '#9fb4d6' },
  'rings-middle': { 'circle-color': '#9fb4d6', 'circle-stroke-color': SEA },
  'rings-text': { 'text-color': '#c9d6ec', 'text-halo-color': SEA },
  'led-ring': { 'circle-color': '#f06bb0', 'circle-stroke-color': '#f06bb0' },
  'led-place': { 'circle-color': '#f06bb0', 'circle-stroke-color': '#f06bb0' },
  'measured-edge': { 'line-color': SEA },
  measured: { 'line-color': NAMES },
  'measured-dots': { 'circle-color': NAMES, 'circle-stroke-color': SEA },
  'measured-text': { 'text-color': NAMES, 'text-halo-color': SEA },
  tracks: { 'line-color': AIR },
  'tracks-later': { 'line-color': AIR },
  'tracks-name': { 'text-color': AIR, 'text-halo-color': SEA },
  beacons: { 'text-color': AIR, 'text-halo-color': SEA },
  'airports-small': { 'text-color': NAMES, 'text-halo-color': SEA },
  'airports-large': { 'text-color': NAMES, 'text-halo-color': SEA },
  planes: { 'text-color': NAMES, 'text-halo-color': SEA },
  selected: { 'text-color': '#ff9bd0', 'text-halo-color': SEA },
  ahead: { 'line-color': '#f06bb0' },
  'ends-name': { 'text-color': '#ff9bd0', 'text-halo-color': SEA },
};

/** Which colours a layer gets on the dark map, as paint properties. Anything else about it stays as it is. */
export function darkPaint({ id, type }) {
  if (OWN[id]) return OWN[id];
  if (type === 'background') return id === 'background' ? { 'background-color': LAND } : {};
  if (type === 'symbol') return id.includes('shield') ? {} : { 'text-color': '#a9b7cd', 'text-halo-color': LAND };
  if (type !== 'fill' && type !== 'line') return {};
  const color = /^water/.test(id) ? SEA
    : /^boundary/.test(id) ? '#64769a'
      : /casing|pier|area/.test(id) ? LAND
        : /^(highway|tunnel|road|railway|aeroway)/.test(id) ? '#33435f'
          : /^building/.test(id) ? '#28354f'
            : /^(park|land)/.test(id) ? '#212e49'
              : null;
  if (!color) return {};
  return { [`${type}-color`]: color, ...(id === 'building' && { 'fill-outline-color': '#33435f' }) };
}

/** The layers of a map style in the dark colours. */
export const darkened = (layers) => layers.map((layer) => ({ ...layer, paint: { ...layer.paint, ...darkPaint(layer) } }));
