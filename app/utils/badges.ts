import type { ProjectBadge } from "~/types/database"
import platinumIcon from "~/assets/icons/badge.png"
import harmonicIcon from "~/assets/icons/harmonic.png"

// display info for each project badge, in the order they should show up
export const PROJECT_BADGES: Record<ProjectBadge, { label: string, description: string, icon: string }> = {
    platinum: { label: "Platinum", description: "A super cool project", icon: platinumIcon },
    harmonic: { label: "Harmonic", description: "A music-related project", icon: harmonicIcon },
}

export function sortBadges(badges: ProjectBadge[] | null | undefined): ProjectBadge[] {
    const order = Object.keys(PROJECT_BADGES) as ProjectBadge[]
    return order.filter(badge => badges?.includes(badge))
}
