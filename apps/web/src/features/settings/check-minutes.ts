/** The intervals the core snaps to (ADR-0055). */
export const CHECK_MINUTES = [2, 5, 15, 30, 60]
export const everyMinutes = (m: number) => (m === 60 ? "Every hour" : `Every ${m} minutes`)
