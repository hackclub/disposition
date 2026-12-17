import type { AppDef } from "~/types/window"
import AdminShopOrder from "./adminShopOrder.vue"

export default {
    appId: 'admin_shop_view_order',
    title: 'View Order (admin)',
    component: AdminShopOrder,

    width: 640,
    height: 760,
    minWidth: 500,
    minHeight: 600,

    tool: true,
    resizeable: true,
    hidden: true
} satisfies AppDef
