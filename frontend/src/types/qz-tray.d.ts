declare module 'qz-tray' {
  export interface QzRawImageItem {
    type: 'raw';
    format: 'image';
    flavor: 'base64';
    data: string;
    options?: {
      language?: 'ESCPOS' | 'ESCP' | string;
      dotDensity?: 'single' | 'double' | 'triple' | string;
    };
  }

  export type QzDataItem = string | QzRawImageItem;

  export interface QzConfigOptions {
    encoding?: string;
    copies?: number;
    jobName?: string;
    host?: string;
    port?: number;
  }

  export interface QzPrinterConfig {
    getPrinter(): string | Record<string, unknown>;
    reconfigure(options: QzConfigOptions): void;
  }

  const qz: {
    websocket: {
      isActive(): boolean;
      connect(options?: { retries?: number; delay?: number; host?: string | string[]; usingSecure?: boolean }): Promise<void>;
      disconnect(): Promise<void>;
    };
    printers: {
      find(query?: string): Promise<string[] | string>;
      getDefault(): Promise<string>;
    };
    configs: {
      create(printer: string | { host: string; port?: number }, options?: QzConfigOptions): QzPrinterConfig;
    };
    security: {
      setSignatureAlgorithm(algorithm: 'SHA1' | 'SHA256' | 'SHA512'): void;
      setCertificatePromise(
        fn: (resolve: (cert: string) => void, reject: (err: unknown) => void) => void,
      ): void;
      setSignaturePromise(
        fn: (toSign: string) => (resolve: (sig: string) => void, reject: (err: unknown) => void) => void,
      ): void;
    };
    print(config: QzPrinterConfig, data: QzDataItem[]): Promise<void>;
  };

  export default qz;
}
