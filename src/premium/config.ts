import { cloudEnabled } from '@/sync'

/**
 * Premium (subscriptions) is switched off for now: no Premium entry points,
 * badges, paywall or Premium screens, whatever VITE_PREMIUM_ENABLED says.
 * Set PREMIUM_PAUSED to false to bring it back (it then needs the backend and
 * VITE_PREMIUM_ENABLED=true, as before).
 */
const PREMIUM_PAUSED = true

export const premiumEnabled = !PREMIUM_PAUSED && cloudEnabled && import.meta.env.VITE_PREMIUM_ENABLED === 'true'
