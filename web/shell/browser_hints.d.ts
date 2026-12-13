// What some browsers say of themselves beyond the DOM's standard typings, as the page reads it: User-Agent Client Hints
// (Chromium browsers) and Device Memory.

interface NavigatorUABrand { brand: string, version: string }

interface NavigatorUAData {
  readonly brands: NavigatorUABrand[];
  readonly mobile: boolean;
  readonly platform: string;
  getHighEntropyValues(hints: string[]): Promise<{ fullVersionList?: NavigatorUABrand[], platform?: string, platformVersion?: string }>;
}

interface Navigator {
  // absent outside Chromium browsers
  readonly userAgentData?: NavigatorUAData;
  // the device's memory in GB, rounded; absent where the browser does not say
  readonly deviceMemory?: number;
}
