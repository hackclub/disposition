import type { AppDef } from "~/types/window"
import AdminNotifications from "./adminNotifications.vue"

export default {
    appId: 'admin_notifications',
    title: 'Notifications Dashboard',
    component: AdminNotifications,

    minWidth: 500,
    minHeight: 500,

    tool: false,
    hiddenUnlessAdmin: true,
    resizeable: true
} satisfies AppDef
