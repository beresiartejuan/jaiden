// Minimal typings for the Node built-ins used by tests reading fixtures (no @types/node in the project).
declare module "node:fs" {
  export function readFileSync(path: URL): Uint8Array;
}
declare module "node:zlib" {
  export function gunzipSync(data: Uint8Array): Uint8Array;
  export function gzipSync(data: Uint8Array | string, options?: { level?: number }): Uint8Array;
}
