import type { AppDef } from "~/types/window"
import AdminShopAddItem from "./adminShopAddItem.vue"

export default {
    appId: 'admin_shop_add_item',
    title: 'Add Shop Item',
    component: AdminShopAddItem,

    width: 620,
    height: 700,
    minWidth: 480,
    minHeight: 420,

    tool: true,
    resizeable: true,
    hidden: true
} satisfies AppDef
