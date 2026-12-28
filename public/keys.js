// Shortcuts for people with a keyboard. Each presses a button or switch that is on the page anyway.

/** Letters with what they do and the ids of what they press: the first one that can be used counts. */
export const KEYS = [
  { key: '/', does: 'Find a flight or airport' },
  { key: 'U', does: 'Surprise me with a flight', press: ['w-surprise'], hidden: true },
  { key: 'F', does: 'Follow the open flight', press: ['follow'] },
  { key: 'W', does: 'Show its whole route', press: ['s-whole'] },
  { key: 'B', does: 'Go back to the open flight or airport', press: ['back'] },
  { key: 'T', does: 'Check for turbulence on its way', press: ['s-bumps-ask'] },
  { key: 'V', does: 'See its 3D view', press: ['look'] },
  { key: 'G', does: 'Show the gates of the open airport', press: ['a-plan'] },
  { key: 'S', does: 'Save the open flight or airport', press: ['save', 'a-save'] },
  { key: 'M', does: 'Open or close the map layers' },
  { key: 'E', does: 'Round or flat Earth', press: ['show-globe'], hidden: true },
  { key: 'R', does: 'Distance rings', press: ['show-rings'], hidden: true },
  { key: 'P', does: 'Satellite photos', press: ['show-photos'], hidden: true },
  { key: 'D', does: 'Light or dark colours' },
  { key: 'Esc', does: 'Close the open flight or airport' },
  { key: '?', does: 'Show this list' },
];

const TYPING = 'input:not([type=checkbox], [type=button]), textarea, select, [contenteditable]';

/** The entry of KEYS that a key press stands for. Nothing while someone types, holds a key, or uses it with Ctrl and the like. */
export function shortcutOf({ key, ctrlKey, metaKey, altKey, repeat, target }) {
  if (ctrlKey || metaKey || altKey || repeat || target?.closest?.(TYPING)) return null;
  const name = key === 'Escape' ? 'Esc' : key.toUpperCase();
  return KEYS.find((entry) => entry.key === name) ?? null;
}
