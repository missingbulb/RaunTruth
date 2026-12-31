// The part of Pyodide a study's worker calls; Pyodide's own declarations need Node's and the DOM's.
declare module "pyodide" {
  export interface PyProxy {
    get(key: string | number): unknown;
    set(key: string, value: unknown): void;
    toJs(): unknown;
    destroy(): void;
  }
  export function loadPyodide(options: { indexURL: string, createPyodideModule: unknown, lockFileContents: string }): Promise<PyodideAPI>;
  export interface PyodideAPI {
    readonly globals: PyProxy;
    runPython(code: string): unknown;
    toPy(value: unknown): PyProxy;
    unpackArchive(buffer: ArrayBuffer, format: string, options?: { extractDir?: string }): void;
    readonly FS: {
      mkdirTree(path: string): void;
      writeFile(path: string, data: Uint8Array | string): void;
      unlink(path: string): void;
      open(path: string, flags: string): { readonly fd: number };
      ftruncate(fd: number, size: number): void;
      write(file: { readonly fd: number }, data: Uint8Array, offset: number, length: number, position: number): number;
      close(file: { readonly fd: number }): void;
    };
  }
}
