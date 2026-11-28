/**
 * Shared GPS-denied message store for walk mode (spec 007, T9, AC-3).
 *
 * `GpsProvider.permissionDeniedMessage` lives on the provider instance, but
 * the walk-mode stores are module-level. This writable keeps the latest
 * denial message so UI components can react to it without prop drilling.
 */

import { writable } from 'svelte/store'

/** The latest browser geolocation denial message, or null when not denied. */
export const gpsPermissionDenied = writable<string | null>(null)
