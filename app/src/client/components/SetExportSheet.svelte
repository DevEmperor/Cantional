<script lang="ts">
  import type { SetData } from '@cantional/sync';
  import { t } from '../lib/i18n.svelte.ts';
  import SetExportList from './SetExportList.svelte';
  import Sheet from './Sheet.svelte';

  let { open = $bindable(false), set }: { open?: boolean; set: SetData } = $props();
</script>

<Sheet bind:open title={t('export.setTitle')}>
  <SetExportList {set} ondone={() => (open = false)} />
</Sheet>
