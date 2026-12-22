import type { AppDef } from "~/types/window"
import AdminShopRequest from "./adminShopRequest.vue"

export default {
    appId: 'admin_shop_view_request',
    title: 'View Request (admin)',
    component: AdminShopRequest,

    width: 720,
    height: 760,
    minWidth: 480,
    minHeight: 420,

    tool: true,
    resizeable: true,
    hidden: true
} satisfies AppDef
