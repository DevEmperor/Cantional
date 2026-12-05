<script lang="ts">
  import { helpUrl } from '../lib/help.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { IconExternal } from '../lib/icons.ts';
  import { IS_MAC, SHORTCUT_GROUPS, shortcuts } from '../lib/shortcuts.svelte.ts';
  import Sheet from './Sheet.svelte';

  /** A key's label: names in lower case are translated (Space, Ctrl …), the rest is the key itself. */
  function label(part: string): string {
    if (part === 'ctrl') return IS_MAC ? '⌘' : t('key.ctrl');
    return /^[a-z]+$/.test(part) ? t('key.' + part) : part;
  }
</script>

<Sheet bind:open={shortcuts.open} title={t('keys.title')} wide>
  {#each SHORTCUT_GROUPS as group}
    <h2 class="group">{t(group.title)}</h2>
    <dl class="keys">
      {#each group.rows as row}
        <dt>
          {#each row.keys as combo, i}
            {#if i}<span class="or">{t('keys.or')}</span>{/if}
            <span class="combo">
              {#each combo as part, j}{#if j}<span class="plus">+</span>{/if}<kbd>{label(part)}</kbd>{/each}
            </span>
          {/each}
        </dt>
        <dd>{t(row.what)}</dd>
      {/each}
    </dl>
  {/each}
  <p class="muted small more">
    {t('keys.hint')}
    <a class="text-link" href={helpUrl('keys')} target="_blank" rel="noopener">{t('keys.guide')}<IconExternal size={14} /></a>
  </p>
</Sheet>

<style>
  .group {
    font-size: 1rem;
    margin: var(--s4) 0 var(--s2);
  }
  .group:first-child {
    margin-top: 0;
  }
  /* Keys at the left, what they do at the right; on a phone below each other. */
  .keys {
    display: grid;
    grid-template-columns: minmax(10rem, auto) 1fr;
    margin: 0;
  }
  .keys dt,
  .keys dd {
    margin: 0;
    padding: var(--s2) 0;
    border-top: 1px solid var(--border);
  }
  /* The space between keys and text is padding, so each row's line runs through. */
  .keys dd {
    padding-left: var(--s4);
  }
  .keys dt {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s1) var(--s2);
  }
  .combo {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }
  kbd {
    display: inline-block;
    min-width: 1.9em;
    padding: 0.1em 0.45em;
    border: 1px solid var(--border-strong);
    border-bottom-width: 2px;
    border-radius: 6px;
    background: var(--surface);
    font: inherit;
    font-size: 0.85rem;
    font-weight: 700;
    text-align: center;
    line-height: 1.5;
  }
  .plus,
  .or {
    color: var(--muted);
    font-size: 0.85rem;
  }
  .more {
    margin: var(--s4) 0 0;
  }
  @media (max-width: 520px) {
    .keys {
      grid-template-columns: 1fr;
    }
    .keys dd {
      border-top: 0;
      padding-top: 0;
      padding-left: 0;
    }
  }
</style>
