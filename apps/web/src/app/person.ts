import { gatewayMe, isMember } from "@/core/client"
import { useAccounts, useOwnerName } from "@/core/queries"

/** Who you are, for the sidebar's account row and the phone's avatar: a team member's name on a gateway, else your own (the core's), else your first account's. */
export function usePersonName() {
  const { data: accounts = [] } = useAccounts()
  const { data: own } = useOwnerName(!isMember())
  return (isMember() ? gatewayMe()?.name : own) || accounts[0]?.displayName || accounts[0]?.address || "Vale"
}
