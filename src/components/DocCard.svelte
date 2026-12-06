<script lang="ts">
  import { docMenu } from '../lib/docMenu';
  import { untrack } from 'svelte';
  import { t } from '../i18n/index.svelte';
  // A document in the library's list (style.md §7.2): cover, serif title, the
  // author, the series when there is one, and one trailing figure.
  import { relativeDay } from '../lib/format';
  import type { StoredDoc } from '../state/db';
  import { docStatus } from '../state/library.svelte';
  import { reader } from '../state/reader.svelte';
  import { hold, showNew } from 'dusk-dawn';
  import { selection } from '../state/selection.svelte';
  import Cover from './ui/Cover.svelte';
  import Icon from './ui/Icon.svelte';
  import StatusMark from './ui/StatusMark.svelte';

  let { doc }: { doc: StoredDoc } = $props();

  const status = $derived(docStatus(doc));
  /** Added a moment ago: scrolled into view with its frame lit (style.md §11.2). */
  const isNew = untrack(() => Date.now() - doc.addedAt < 4000);
  const arrive = (el: HTMLElement) => {
    if (isNew) requestAnimationFrame(() => showNew(el));
  };

  const chosen = $derived(selection.has(doc.id));

  /** A tap opens the book, or, while choosing several, chooses it. */
  function tap() {
    if (selection.active) selection.toggle(doc.id);
    else void reader.open(doc.id);
  }

  /** Its "More" menu (style.md §8.24): read on, finish, start over, details. */
  const more = () => void docMenu(doc);
</script>

<div class="doc-card dd-lift" use:arrive class:is-chosen={chosen}>
  <button type="button" class="doc-open dd-pressable" data-doc={doc.id} aria-pressed={selection.active ? chosen : undefined} use:hold={() => selection.toggle(doc.id)} onclick={tap}>
    <span class="doc-thumb" aria-hidden="true">
      <Cover {doc} small />
      <StatusMark {status} />{#if selection.active}<span class="doc-check" class:is-on={chosen}><Icon name="check" /></span>{/if}
    </span>
    <span class="doc-text">
      <span class="t-card-title doc-title ellipsis-2">{doc.title}</span><span class="visually-hidden">, {t(`status.${status}`)}</span>
      {#if doc.author}<span class="doc-author ellipsis">{doc.author}</span>{/if}
      {#if doc.series || doc.offloaded}
        <span class="t-data-small faint">{[doc.series ? `${doc.series}${doc.seriesIndex !== null ? ` ${doc.seriesIndex}` : ''}` : '', doc.offloaded ? t('details.offloadedShort') : ''].filter(Boolean).join(' · ')}</span>
      {/if}
      {#if status === 'reading'}
        <span class="doc-meter meter" aria-hidden="true"><span class="meter-fill" style:transform="scaleX({doc.progress})"></span></span>
      {/if}
    </span>
    <span class="doc-figure">
      {#if status === 'finished'}
        <span class="t-data-small sage doc-when">{relativeDay(doc.finishedAt!)}</span>
      {:else if status === 'reading'}
        <span class="t-data amber tabular">{Math.floor(doc.progress * 100)}%</span>
        <span class="t-data-small faint doc-when">{relativeDay(doc.openedAt!)}</span>
      {/if}
    </span>
  </button>
  {#if !selection.active}<button type="button" class="btn-icon doc-more" aria-label={t('library.moreFor', { title: doc.title })} onclick={more}><Icon name="menu" /></button>{/if}
</div>

<style>
  .doc-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .doc-title {
    font-size: 1.125rem;
  }
  .doc-meter {
    margin-top: var(--space-2);
    max-width: 10rem;
  }
  .doc-figure {
    /* The status sits on the same line as the menu beside it, centred on the card. */
    flex-shrink: 0;
    align-self: center;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }

  /* When a card was last read or finished, under its figure. */
  .doc-figure {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }
  .doc-when {
    white-space: nowrap;
  }
</style>
