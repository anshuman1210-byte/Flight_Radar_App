// Place names on the map in the reader's language. The free map has them for most countries and cities.

/**
 * Language codes of the map and what speakers call each. Missing are the ones it cannot write well: those from right to left,
 * and those whose joined letters it would pull apart, like Kannada and Punjabi.
 */
export const LANGUAGES = {
  en: 'English', id: 'Bahasa Indonesia', de: 'Deutsch', es: 'Español', fr: 'Français', it: 'Italiano', nl: 'Nederlands', pl: 'Polski',
  pt: 'Português', sv: 'Svenska', tr: 'Türkçe', vi: 'Tiếng Việt', el: 'Ελληνικά', ru: 'Русский', uk: 'Українська',
  hi: 'हिन्दी', bn: 'বাংলা', ta: 'தமிழ்', te: 'తెలుగు', ml: 'മലയാളം', th: 'ไทย', ko: '한국어', ja: '日本語', 'zh-Hans': '简体中文',
};

const isName = (layer) => JSON.stringify(layer.layout?.['text-field'] ?? '').includes('name:latin');

/** The text of each layer with place names, as { layer id: text }. Without a language it is what the map comes with: Latin and local letters. */
export function nameTexts(layers, language) {
  const get = (field) => ['get', field];
  const text = LANGUAGES[language] && ['coalesce', get(`name:${language}`), get('name:en'), get('name:latin'), get('name')];
  return Object.fromEntries(layers.filter(isName).map(({ id, layout }) => [id, text || layout['text-field']]));
}
