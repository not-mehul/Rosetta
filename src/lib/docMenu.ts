// A document's "More" menu (style.md §8.24): the ≡ on its card or tile, and
// Continue reading held. A centred modal of rows: read on, mark it finished,
// start over, or its details.
import { t } from '../i18n/index.svelte';
import type { StoredDoc } from '../state/db';
import { isFinished, library } from '../state/library.svelte';
import { reader } from '../state/reader.svelte';
import { ui } from '../state/ui.svelte';

export async function docMenu(doc: StoredDoc): Promise<void> {
  const choice = await ui.actions({
    title: doc.title,
    actions: [
      { id: 'open', label: t('details.continue'), icon: 'book-open' },
      ...(isFinished(doc) ? [] : [{ id: 'finish', label: t('details.markFinished'), icon: 'check' as const }]),
      { id: 'over', label: t('details.startOver'), icon: 'rotate-ccw' },
      { id: 'details', label: t('details.title'), icon: 'info' },
    ],
  });
  if (choice === 'open') await reader.open(doc.id);
  else if (choice === 'finish') {
    await library.update(doc.id, { finishedAt: Date.now() });
    ui.undoable(t('select.finished', { count: 1 }), () => void library.update(doc.id, { finishedAt: null }));
  } else if (choice === 'over') {
    const { location, progress } = doc;
    await library.update(doc.id, { location: null, progress: 0 });
    ui.undoable(t('details.startedOver'), () => void library.update(doc.id, { location, progress }));
  } else if (choice === 'details') {
    ui.detailsId = doc.id;
    ui.open('details');
  }
}
