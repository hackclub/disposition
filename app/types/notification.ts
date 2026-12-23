import type { NotificationType } from "~~/shared/types/notification";

export type NotificationInstance = {
    id: string,
    serverId: number,
    type: NotificationType,
    title: string,
    description: string,
    timestamp: Date,
    read: boolean,
    author?: {
        id: string
        username: string,
    },
}