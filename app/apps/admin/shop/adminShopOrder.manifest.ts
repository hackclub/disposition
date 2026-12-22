import type { AppDef } from "~/types/window"
import AdminShopOrder from "./adminShopOrder.vue"

export default {
    appId: 'admin_shop_view_order',
    title: 'View Order (admin)',
    component: AdminShopOrder,

    width: 700,
    height: 720,
    minWidth: 420,
    minHeight: 420,

    tool: true,
    resizeable: true,
    hidden: true
} satisfies AppDef
