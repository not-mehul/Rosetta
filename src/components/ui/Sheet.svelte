<script lang="ts">
  import { t } from '../../i18n/index.svelte';
  // style.md §8.11: rises from the bottom on phones, a modal from 900px up.
  // Swipe down on the handle or the header to dismiss (sheetDrag); it slides
  // back down as it closes (dialogOut).
  import { dialogOut, sheetDrag } from 'dusk-dawn';
  import type { Snippet } from 'svelte';
  import { ui } from '../../state/ui.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    onclose: () => void;
    children: Snippet;
    /** Pinned under the body: the committing buttons. */
    footer?: Snippet;
    wide?: boolean;
    /** No dimming behind it, so what it changes stays in view (the reader's Aa panel). */
    peek?: boolean;
    /** The same height whatever it holds, so its tabs don't make it jump (Settings, the reader's sheets). */
    tall?: boolean;
    /** Icon buttons in the header, before Close. */
    actions?: Snippet;
  }

  let { title, onclose, children, footer, wide = false, peek = false, tall = false, actions }: Props = $props();
  let dialog: HTMLDialogElement;
  const titleId = `sheet-${Math.random().toString(36).slice(2, 8)}`;

  $effect(() => {
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    const release = ui.pushOverlay(onclose);
    return () => {
      release();
      if (dialog.open) dialog.close();
      // Back to where it was opened from, unless the person has already moved on while it left.
      const now = document.activeElement;
      if (returnTo?.isConnected && (!now || now === document.body || dialog.contains(now))) returnTo.focus();
    };
  });

</script>

<dialog
  bind:this={dialog}
  class="sheet"
  class:sheet-wide={wide}
  class:sheet-peek={peek}
  class:sheet-tall={tall}
  aria-labelledby={titleId}
  use:sheetDrag={{ onclose }}
  out:dialogOut|global
  oncancel={(e) => {
    e.preventDefault();
    // Escape does what Android's Back does: the topmost thing first (a sheet may hold its own steps).
    ui.back();
  }}
  onclick={(e) => {
    if (e.target === dialog) onclose();
  }}
>
  <div class="sheet-grip">
    <div class="sheet-handle" aria-hidden="true"></div>
    <div class="sheet-head">
      <h2 class="sheet-title" id={titleId}>{title}</h2>
      {#if actions}<div class="sheet-actions">{@render actions()}</div>{/if}
      <button type="button" class="btn-icon sheet-close" aria-label={t('action.close')} title={t('action.close')} onclick={onclose}><Icon name="x" /></button>
    </div>
  </div>
  <div class="sheet-body">
    {@render children()}
  </div>
  {#if footer}
    <div class="sheet-foot">{@render footer()}</div>
  {/if}
</dialog>

<style>
  .sheet-actions {
    display: flex;
    align-items: center;
    margin-left: auto;
  }
  .sheet-actions + .sheet-close {
    margin-left: 0;
  }
</style>
