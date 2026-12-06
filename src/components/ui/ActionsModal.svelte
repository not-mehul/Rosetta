<script lang="ts">
  // What a long press or a "More" (≡) offers: the thing's name, then its
  // actions as the package's menu rows (style.md §8.24), in a centred modal.
  import { t } from '../../i18n/index.svelte';
  import { ui } from '../../state/ui.svelte';
  import Icon from './Icon.svelte';
  import Modal from './Modal.svelte';
</script>

{#if ui.actionsRequest}
  {@const request = ui.actionsRequest}
  <Modal title={request.title} closeLabel={t('action.close')} onclose={() => request.resolve(null)}>
    <ul class="menu-list" aria-label={request.title}>
      {#each request.actions as a (a.id)}
        <li>
          <button type="button" class="menu-row" class:is-danger={a.danger} data-action={a.id} aria-current={a.current || undefined} onclick={() => request.resolve(a.id)}>
            {#if a.swatch}<span class="hl-dot hl-{a.swatch} action-swatch" aria-hidden="true"></span>{:else if a.icon}<Icon name={a.icon} />{/if}
            <span class="menu-row-text">{a.label}</span>
            {#if a.current}<span class="action-current"><Icon name="check" /></span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  </Modal>
{/if}

<style>
  .menu-list {
    margin-bottom: 0;
  }
  .action-swatch {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 2px;
  }
  /* The one in effect now: an amber tick at the end of its row. */
  .action-current {
    display: inline-flex;
    color: var(--accent-amber);
  }
  .action-current > :global(svg) {
    width: 18px;
    height: 18px;
  }
</style>
