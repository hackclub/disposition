import type { AppDef } from "~/types/window"
import AdminShopEditItem from "./adminShopEditItem.vue"

export default {
    appId: 'admin_shop_edit_item',
    title: 'Edit Shop Item',
    component: AdminShopEditItem,

    width: 620,
    height: 700,
    minWidth: 480,
    minHeight: 420,

    tool: true,
    resizeable: true,
    hidden: true,
} satisfies AppDef
