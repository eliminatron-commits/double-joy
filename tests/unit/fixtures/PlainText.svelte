<script lang="ts">
  let name = $state('');
  const label = 'aus einer Variablen';
</script>

<!-- Gegenprobe für no-plain-text.test.ts: enthält absichtlich Klartext. -->
<p class="hinweis">Hallo Welt</p>
<input placeholder="Bitte tippen" bind:value={name} />
<button aria-label="Schließen" type="button">×</button>
<span>{label} EUR</span>
