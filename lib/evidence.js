// Adapted from KouzakiUmi/dsh-unified-router v0.10.15, lib/quota-evidence.js.
// Copyright (c) 2026 Ebony-Vinyl. MIT, see LICENSE and NOTICE.md.
export const live = (at, now, maxAge) => Number.isSafeInteger(at) && at > 0 && at <= now && now - at <= maxAge
export const dayInChina = time => Math.floor((time + 8 * 3_600_000) / 86_400_000)
// 每日额度的自然日失效时刻（UTC+8 次日 0 点）。上游不逐包/逐窗下发到期时间时，
// 按已确认的每日重置口径推导；与 dayInChina 的换日边界同口径。
export const nextChinaMidnight = now => (dayInChina(now) + 1) * 86_400_000 - 8 * 3_600_000

export const quotaRowActive = row => !!row && !row.error && !row.stale && row.enabled !== false && row.signedIn !== false && !row.reloginRequired
