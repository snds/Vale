import { create } from "zustand"

/** "Open a link", from the list's head, the phone's top row and the empty list: one form, wherever it is asked for. */
export const useLinkForm = create<{ open: boolean }>(() => ({ open: false }))
export const openTeamLinkForm = () => useLinkForm.setState({ open: true })
