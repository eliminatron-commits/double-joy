export interface IphoneClass {
  w: number;
  h: number;
  dpr: number;
}
export declare const IPHONE_CLASSES: IphoneClass[];
export declare const ORIENTATIONS: ('portrait' | 'landscape')[];
export declare function splashName(device: IphoneClass, orientation: string): string;
export declare function splashSize(device: IphoneClass, orientation: string): { width: number; height: number };
export declare function splashMedia(device: IphoneClass, orientation: string): string;
export declare function startupLinks(base: string): {
  tag: string;
  attrs: Record<string, string>;
  injectTo: 'head';
}[];
