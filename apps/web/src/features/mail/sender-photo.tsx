import { InitialTile } from "@unicron/ui"
import { isMember } from "@/core/client"
import { useContacts } from "@/core/queries"
import type { ContactSummary, MessageSummary } from "@/core/types"

import { initials } from "./format"

/** Each list of contacts read once into a photo by address, however many rows ask. */
const read = new WeakMap<ContactSummary[], Map<string, string>>()
function photosOf(contacts: ContactSummary[]) {
  let photos = read.get(contacts)
  if (!photos) {
    photos = new Map()
    for (const c of contacts) if (c.photo) for (const e of c.emails) photos.set(e.value.toLowerCase(), c.photo)
    read.set(contacts, photos)
  }
  return photos
}

/**
 * Who a message is from, before it in the list, where Appearance asks for it (ADR-0133): the photo you
 * keep of them in Contacts, or their initials. Nothing is fetched from anywhere for it.
 */
export function SenderPhoto({ message: m }: { message: MessageSummary }) {
  return isMember() ? <InitialTile initials={initials(m.from)} /> : <ContactPhoto from={m.from} />
}

function ContactPhoto({ from }: { from: MessageSummary["from"] }) {
  const { data } = useContacts("")
  return <InitialTile initials={initials(from)} src={data && photosOf(data).get(from.email.toLowerCase())} />
}
