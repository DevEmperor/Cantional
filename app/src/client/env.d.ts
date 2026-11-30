/// <reference types="svelte" />
/// <reference types="vite/client" />

/** Version from app/package.json, set at build time. */
declare const __APP_VERSION__: string;

declare module '*?raw' {
  const content: string;
  export default content;
}
