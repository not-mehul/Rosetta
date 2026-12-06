// Fitting controls to large text (the phone's text size turned up), where a
// layout made for the usual size would clip or break:
// - A sheet's icon tabs (Settings, Aa, Contents) show the open tab's word
//   under its icon; once that word no longer fits its share of the row, it
//   goes, and the amber icon and its rule say which tab is open.
// Measured, not guessed: a ResizeObserver on each, and a look again when a
// tab is chosen. (A segmented control that fills its row wraps by the
// package's fitSegments, style.md §8.4.)

const TABS = '.sheet-icon-tabs';

function fitTabs(host: HTMLElement) {
  host.classList.remove('is-tight');
  const word = host.querySelector<HTMLElement>('[role="tab"][aria-selected="true"] .icon-tab-word');
  if (word && word.scrollWidth > word.clientWidth + 0.5) host.classList.add('is-tight');
}

export function startFitting(root: HTMLElement = document.body): () => void {
  const seen = new WeakSet<Element>();
  const resize = new ResizeObserver((entries) => {
    for (const { target } of entries) fitTabs(target as HTMLElement);
  });
  const scan = () => {
    for (const el of root.querySelectorAll<HTMLElement>(TABS)) {
      if (seen.has(el)) continue;
      seen.add(el);
      resize.observe(el);
    }
  };
  // New sheets and panels as they open; a tab chosen changes which word must fit.
  const mutations = new MutationObserver((records) => {
    scan();
    for (const r of records) {
      if (r.type !== 'attributes') continue;
      const host = (r.target as Element).closest<HTMLElement>(TABS);
      if (host) fitTabs(host);
    }
  });
  mutations.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
  scan();
  return () => {
    mutations.disconnect();
    resize.disconnect();
  };
}
