/**
 * Feature flags for isolating optional integrations from the current MVP UI.
 * All backend services stay intact and can be re-enabled without rewriting code.
 */
export const TELEGRAM_UI_ENABLED = import.meta.env.VITE_ENABLE_TELEGRAM_UI === 'true';
