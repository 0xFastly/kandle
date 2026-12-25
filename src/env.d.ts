interface ImportMetaEnv {
  /** Base URL of the CCXT HTTP API. Overridden at runtime by the `ccxtApi` query parameter. */
  readonly VITE_CCXT_API_BASE?: string;
  /** `false` on a static host that has no `/api/ccxt` of its own. */
  readonly VITE_CCXT_SAME_ORIGIN?: string;
}
