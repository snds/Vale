import { create } from "zustand"

import { useBookingLinks } from "@/core/queries"

/**
 * What Booking links has open (ADR-0101, ADR-0134): the link on its page, the
 * form, and the preview. One store, so the sidebar, the page and the phone's
 * top bar ask for the same things.
 */
export const useBooking = create<{ open: string | null; editing: { id: string | null } | null; preview: string | null }>(() => ({ open: null, editing: null, preview: null }))
export const openBookingLink = (id: string | null) => useBooking.setState({ open: id })
export const newBookingLink = () => useBooking.setState({ editing: { id: null } })
export const editBookingLink = (id: string) => useBooking.setState({ editing: { id } })
export const previewBookingLink = (id: string) => useBooking.setState({ preview: id })
export const closeBooking = () => useBooking.setState({ open: null, editing: null, preview: null })

/** The link on the page: the one picked, else the first. */
export function useOpenLink() {
  const { data: links = [] } = useBookingLinks()
  const open = useBooking((s) => s.open)
  return links.find((l) => l.id === open) ?? links[0] ?? null
}
