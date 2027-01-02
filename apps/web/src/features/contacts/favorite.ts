import type { ContactSummary } from "@/core/types"

/**
 * A favorite is a card with the label "Favorites" (ADR-0139). The label is the card's own, so it
 * travels with it to the server and to the other devices, and another app that knows labels shows it
 * too. Vale draws it as a place of its own, and leaves it out of the labels.
 */
export const FAVORITES = "Favorites"

const is = (label: string) => label.toLowerCase() === FAVORITES.toLowerCase()

export const isFavorite = (c: Pick<ContactSummary, "labels">) => c.labels.some(is)

/** A card's labels without the one that makes it a favorite. */
export const plainLabels = (labels: string[]) => labels.filter((l) => !is(l))

/** The labels a card has once it is a favorite, or is not. */
export const withFavorite = (labels: string[], on: boolean) => (on ? [...plainLabels(labels), FAVORITES] : plainLabels(labels))
