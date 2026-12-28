// Runs before the page first shows, so that it does not flash in the wrong colours. It is a file of its own because
// the site only lets files run, never code inside the page.

/** Whether another website shows the page inside its own. */
function isFramed() {
  try {
    return !top.document;
  } catch {
    return true; // the browser keeps websites out of each other's pages
  }
}

const look = new URLSearchParams(location.search); // of the small map for other websites
// Another website only gets the small map. Around the full page, it could trick people into clicks they do not mean.
if (look.has('embed') || isFramed()) Object.assign(document.documentElement.dataset, { embed: '', theme: look.get('theme') === 'dark' ? 'dark' : 'light' });
else {
  try {
    const colours = localStorage.getItem('theme');
    const dark = colours === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : colours === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch {}
}
