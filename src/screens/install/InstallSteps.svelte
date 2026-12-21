<script lang="ts">
  // Die drei Schritte zum Home-Bildschirm, mit den Zeichen, die iOS dabei zeigt.
  import { t } from '../../lib/i18n/index.svelte';
</script>

<ol class="steps">
  <li>
    <span class="tile" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false"><path d="M12 14.5V3m0 0L8.5 6.5M12 3l3.5 3.5M9 9.5H6.5v11h11v-11H15" /></svg>
    </span>
    <div>
      <p class="title">{t('install.steps.share')}</p>
      <p class="note">{t('install.steps.shareHint')}</p>
    </div>
  </li>
  <li>
    <span class="tile" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false">
        <rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" />
      </svg>
    </span>
    <div>
      <p class="title">{t('install.steps.add')}</p>
      <p class="note">{t('install.steps.addHint')}</p>
    </div>
  </li>
  <li>
    <img class="tile" src="{import.meta.env.BASE_URL}icons/icon-192.png" alt="" width="52" height="52" />
    <div>
      <p class="title">{t('install.steps.open')}</p>
      <p class="note">{t('install.steps.openHint')}</p>
    </div>
  </li>
</ol>

<style>
  .steps {
    display: flex;
    flex-direction: column;
    gap: 22px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    position: relative;
    display: flex;
    gap: 16px;
  }

  /* Eine goldene Schnur verbindet die Schritte. */
  li:not(:last-child)::after {
    content: '';
    position: absolute;
    top: 52px;
    bottom: -22px;
    left: 25px;
    border-left: 1.5px solid var(--c-gold);
  }

  .tile {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 13px;
    background: var(--c-surface);
    color: var(--c-accent);
    box-shadow: inset 0 0 0 1px var(--c-line);
  }

  svg {
    width: 28px;
    height: 28px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .title {
    font-weight: 600;
  }

  .note {
    margin-top: 2px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
