// What Chromium's File System Access adds to a file's handle beyond the DOM's standard typings: asking whether the page may
// read it again, and asking the person to let it. The page reaches these only where the browser keeps a reference to a file.

declare global {
  interface FileSystemHandlePermissionDescriptor {
    mode?: "read" | "readwrite";
  }
  interface FileSystemHandle {
    queryPermission(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
    requestPermission(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
  }
}

export {};
