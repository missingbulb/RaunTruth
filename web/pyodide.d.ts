// The part of Pyodide the page and its worker call; Pyodide's own declarations need Node's and the DOM's.
declare module "pyodide" {
  export interface PyProxy {
    get(key: string | number): unknown;
    set(key: string, value: unknown): void;
    toJs(): unknown;
    destroy(): void;
  }
  export interface PyodideAPI {
    readonly globals: PyProxy;
    runPython(code: string): unknown;
    toPy(value: unknown): PyProxy;
    unpackArchive(buffer: ArrayBuffer, format: string, options?: { extractDir?: string }): void;
    readonly FS: { writeFile(path: string, data: Uint8Array): void; unlink(path: string): void };
  }
}
