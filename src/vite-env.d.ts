interface ImportMetaEnv {
  /** Set to build the page for comparing where moves are placed. */
  readonly VITE_MOVE_DEMO?: string;
  readonly BASE_URL: string;
  readonly VITE_VERSUS_RELAY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
