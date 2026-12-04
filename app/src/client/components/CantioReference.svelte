<script lang="ts">
  // Quick reference of the Cantio format for the editor: one example per line, coloured like the editor,
  // with a button that inserts it at the cursor.
  import { CANTIO_REFERENCE, highlight } from '../lib/cantioReference.ts';
  import { helpUrl } from '../lib/help.ts';
  import { i18n, t } from '../lib/i18n.svelte.ts';
  import { IconExternal, IconPlus } from '../lib/icons.ts';
  import Sheet from './Sheet.svelte';

  let { open = $bindable(false), oninsert }: { open?: boolean; oninsert?: (text: string) => void } = $props();

  const lang = $derived(i18n.locale);

  function insert(code: string) {
    // "…" stands for the own text: an empty spot to type into.
    const text = code.replace(/…/g, '');
    oninsert?.(code.includes('\n') ? text + '\n' : text);
    open = false;
  }
</script>

<Sheet bind:open title={t('editor.helpTitle')} wide>
  <p class="hint intro">{oninsert ? t('ref.intro') : t('ref.introRead')}</p>
  {#each CANTIO_REFERENCE as group}
    <section class="group">
      <h2>{group[lang]}</h2>
      <ul>
        {#each group.items as item}
          <li>
            <pre class="code">{#each highlight(item.code) as part}<span class={part.kind}>{part.text}</span>{/each}</pre>
            <p class="what">{#each highlight(item[lang]) as part}{#if part.kind === 'text'}{part.text}{:else}<code class={part.kind}>{part.text}</code>{/if}{/each}</p>
            {#if oninsert}
              <button class="icon-btn add" onclick={() => insert(item.code)} aria-label={t('ref.insert')} title={t('ref.insert')}><IconPlus size={18} /></button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
  {#snippet footer()}
    <a class="btn quiet" href={helpUrl('cantio')} target="_blank" rel="noopener">{t('help.cantio')}<IconExternal size={14} /></a>
    <span class="grow"></span>
    <button class="btn" onclick={() => (open = false)}>{t('common.close')}</button>
  {/snippet}
</Sheet>

<style>
  .intro {
    margin: 0 0 var(--s2);
  }
  .group + .group {
    margin-top: var(--s5);
  }
  h2 {
    margin: 0 0 var(--s2);
    font-size: 1rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--border);
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--s2) var(--s4);
    padding: var(--s3) 0;
    border-bottom: 1px solid var(--border);
  }
  .code {
    margin: 0;
    padding: 6px 10px;
    border-radius: var(--r);
    background: var(--surface-2);
    font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
    font-size: 0.86rem;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  /* The same colours as in the editor. */
  .directive {
    color: var(--code-name);
    font-weight: 600;
  }
  .chord {
    color: var(--accent);
    font-weight: 700;
  }
  .remark {
    color: var(--muted);
    font-style: italic;
  }
  .what {
    margin: 0;
    font-size: 0.92rem;
    line-height: 1.45;
  }
  .what code {
    font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
    font-size: 0.85em;
  }
  .add {
    color: var(--accent);
  }
  /* Phones: the example above its explanation. */
  @media (max-width: 640px) {
    li {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .code {
      grid-column: 1;
    }
    .what {
      grid-column: 1;
      grid-row: 2;
    }
    .add {
      grid-column: 2;
      grid-row: 1 / span 2;
    }
  }
</style>
