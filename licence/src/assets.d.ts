// What the Worker bundles as bytes (wrangler.jsonc, "rules"): the emails' moving logo.
declare module '*.gif' {
  const bytes: ArrayBuffer;
  export default bytes;
}

// The website's screenshots (3.0, scripts/site-shots.mjs).
declare module '*.webp' {
  const bytes: ArrayBuffer;
  export default bytes;
}
