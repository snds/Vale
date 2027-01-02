import { createContext } from "react"

/**
 * The way back from a detail whose list takes the whole width until something
 * opens (`MasterDetail`'s `listFills`). The detail's `ColumnHead` draws it.
 */
export const DetailBack = createContext<(() => void) | null>(null)
