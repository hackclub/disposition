import type { AppDef } from "~/types/window"
import AdminShop from "./adminShop.vue"

export default {
    appId: 'admin_shop',
    title: 'Shop Dashboard',
    component: AdminShop,

    width: 920,
    height: 640,
    minWidth: 520,
    minHeight: 380,

    tool: false,
    resizeable: true,
    hiddenUnlessPermissions: ["orders", "requests", "items"]
} satisfies AppDef
