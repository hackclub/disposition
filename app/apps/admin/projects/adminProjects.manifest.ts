import type { AppDef } from "~/types/window"
import AdminProjects from "./adminProjects.vue"

export default {
    appId: 'admin_projects',
    title: 'Projects Dashboard',
    component: AdminProjects,

    minWidth: 600,
    minHeight: 500,

    tool: false,
    resizeable: true,
    hiddenUnlessPermissions: ["projects", "ships", "devlogs"]
} satisfies AppDef
