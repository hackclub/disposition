import type { AppDef } from "~/types/window"
import Items from "./items.vue"

export default {
    appId: 'items',
    title: 'All Items',
    component: Items,
    height: 650,
    minWidth: 600,
    minHeight: 310,

    tool: true,
    resizeable: true
} satisfies AppDef
