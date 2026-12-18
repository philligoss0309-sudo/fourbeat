declare module 'node:fs' {
  interface Bytes {
    readonly length: number;
    [index: number]: number;
    toString(encoding: string): string;
  }
  export function readFileSync(path: string): Bytes;
}
