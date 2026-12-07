import type { AppDef } from "~/types/window"
import Artist from "./artist.vue"

export default {
    appId: 'artist',
    title: 'View Artist',
    component: Artist,

    minWidth: 500,
    minHeight: 600,

    tool: true,
    resizeable: true
} satisfies AppDef
