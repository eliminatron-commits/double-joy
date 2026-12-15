<script lang="ts" module>
  // Eigene, schlichte Linien-Icons (24er Raster). Rein dekorativ: der Text steht immer daneben
  // oder als aria-label am Bedienelement.
  const paths = {
    overview: 'M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10M10 19.5v-5h4v5',
    tasks: 'M5 6.5h1.5M5 12h1.5M5 17.5h1.5M10 6.5h9M10 12h9M10 17.5h9',
    budget: 'M4 7.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-10Zm0 0V7a2 2 0 0 1 2-2h10M16 13.5h.5',
    vendors: 'M4 9.5 5.5 5h13L20 9.5M4 9.5v0a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v7.5h13V12M10 19.5V15h4v4.5',
    guests: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5.5 8a5.5 5.5 0 0 1 11 0M16 11.5a2.5 2.5 0 1 0-1-4.8M16.5 14a4.5 4.5 0 0 1 4 5',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7-3a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.07-.4.1-.8.1-1.2Z',
    plus: 'M12 5v14M5 12h14',
    back: 'M14.5 5.5 8 12l6.5 6.5',
    chevron: 'm9.5 5.5 6.5 6.5-6.5 6.5',
    check: 'm5 12.5 4.5 4.5L19 7.5',
    close: 'M6 6l12 12M18 6 6 18',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm5-1.5L20 20',
    trash: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v5.5M13.5 10.5v5.5',
    share: 'M12 15V4m0 0L8 8m4-4 4 4M6 12v7.5h12V12',
    grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
    warn: 'M12 4.5 3.5 19h17L12 4.5Zm0 6v4.5m0 2.5h.01',
    sync: 'M5 9a7.5 7.5 0 0 1 13.5-2.5M19 5v3.5h-3.5M19 15a7.5 7.5 0 0 1-13.5 2.5M5 19v-3.5h3.5',
    offline: 'M4 4l16 16M8.5 8.6A7 7 0 0 0 5 12.5M12 7a7 7 0 0 1 7 5.5M9 15.5a4 4 0 0 1 5.5-.5M12 19h.01',
    calendar: 'M5 7.5h14v12H5v-12Zm0 3.5h14M9 5v4M15 5v4',
    phone: 'M7 4.5h3l1.2 4-2 1.3a10 10 0 0 0 5 5l1.3-2 4 1.2v3a1.5 1.5 0 0 1-1.6 1.5A15 15 0 0 1 5.5 6.1 1.5 1.5 0 0 1 7 4.5Z',
    mail: 'M4.5 6.5h15v11h-15v-11Zm0 .5 7.5 6 7.5-6',
    map: 'M12 20.5s6-5.5 6-10a6 6 0 1 0-12 0c0 4.5 6 10 6 10Zm0-8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
    star: 'm12 4.5 2.3 4.8 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2L4.5 10l5.2-.7L12 4.5Z',
    gift: 'M5 11h14v8.5H5V11Zm-1-3.5h16V11H4V7.5ZM12 7.5v12M12 7.5S10.5 4 8.5 4.5 8 7.5 12 7.5Zm0 0S13.5 4 15.5 4.5 16 7.5 12 7.5Z',
    table: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z',
    qr: 'M4.5 4.5h6v6h-6v-6Zm9 0h6v6h-6v-6Zm-9 9h6v6h-6v-6Zm9 0h2v2h-2v-2Zm4 0h2v2M13.5 17.5h2v2h-2m4 0h2',
    download: 'M12 4v11m0 0-4-4m4 4 4-4M5.5 19.5h13',
    upload: 'M12 15V4m0 0L8 8m4-4 4 4M5.5 19.5h13',
    info: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-9v5m0-8h.01',
  } as const;

  export type IconName = keyof typeof paths;
  export const ICON_NAMES = Object.keys(paths) as IconName[];
</script>

<script lang="ts">
  interface Props {
    name: IconName;
    size?: number;
    filled?: boolean;
  }

  let { name, size = 24, filled = false }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill={filled ? 'currentColor' : 'none'}
  stroke="currentColor"
  stroke-width="1.7"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d={paths[name]} />
</svg>
