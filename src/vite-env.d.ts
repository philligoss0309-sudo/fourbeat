interface ImportMetaEnv {
  readonly BASE_URL: string;
  readonly VITE_VERSUS_RELAY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
