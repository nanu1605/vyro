// What the Worker bundles as bytes (wrangler.jsonc, "rules"): the emails' moving logo.
declare module '*.gif' {
  const bytes: ArrayBuffer;
  export default bytes;
}
