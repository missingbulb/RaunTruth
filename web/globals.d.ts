// What the page keeps on its window beyond the DOM's standard typings: the deploy's settings, the event the page follows the
// network by, the File System Access pickers of the browsers that have them, and what the shell's pages leave for their tests.

import type { CONNECTION } from "./base/connection.js";
import type { Query } from "./shell/page.js";
import type { ShellState, ShellForTests } from "./study/shell.js";
import type { SetupForTests } from "./study-management/setup.js";

// the page's settings that belong to where the site is deployed, which config.js sets and the build writes
interface SiteConfig {
  readonly google: {
    // reads files and folders shared by link; empty, Load from Google Drive is off
    readonly apiKey: string;
    // the Google client that signs users in; empty, there is no sign-in
    readonly clientId: string;
  };
  // the Dropbox app a person connects their Dropbox to; empty, or in a config of before, Dropbox is off
  readonly dropbox?: { readonly appKey: string };
  // the Microsoft app a person signs in to; empty, or in a config of before, Microsoft is off
  readonly microsoft?: { readonly clientId: string };
}

// the File System Access pickers' options, as far as the page passes them
type WellKnownDirectory = "desktop" | "documents" | "downloads" | "music" | "pictures" | "videos";
interface FilePickerAcceptType {
  readonly description?: string;
  readonly accept: { readonly [mime: string]: string | readonly string[] };
}
interface FilePickerOptions {
  readonly types?: readonly FilePickerAcceptType[];
  readonly startIn?: WellKnownDirectory | FileSystemHandle;
}
interface OpenFilePickerOptions extends FilePickerOptions {
  readonly multiple?: boolean;
}
interface SaveFilePickerOptions extends FilePickerOptions {
  readonly suggestedName?: string;
}

declare global {
  // absent outside Chromium browsers
  var showOpenFilePicker: ((options?: OpenFilePickerOptions) => Promise<FileSystemFileHandle[]>) | undefined;
  var showSaveFilePicker: ((options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>) | undefined;

  interface Window {
    RAUNTRUTH_CONFIG: SiteConfig;
    // for the page's tests, which drive it from outside: the study page's state, and either page's lookup and parts
    st?: ShellState;
    $?: Query;
    shellForTests?: ShellForTests | SetupForTests;
  }

  interface WindowEventMap {
    // the network going or coming back (base/connection.js)
    [CONNECTION]: CustomEvent<{ online: boolean }>;
  }
}

export {};
