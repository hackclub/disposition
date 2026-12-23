<script setup lang="ts">
import type { LocalAttachment } from '~/composables/useLocalAttachments'

withDefaults(defineProps<{
    attachments: LocalAttachment[],
    emptyLabel?: string, // shown as a wide button while nothing is picked, instead of the "+ Add" tile
    tileSize?: number,
}>(), {
    tileSize: 72,
})

const emit = defineEmits<{ add: [files: File[]], remove: [index: number] }>()

const input = ref<HTMLInputElement | null>(null)

function onChange() {
    if (!input.value?.files) return
    emit('add', [...input.value.files])
    input.value.value = '' // picking the same file again still fires change
}
</script>

<template>
    <div class="attachment-picker" :style="{ '--tile': `${tileSize}px` }">
        <input ref="input" type="file" :accept="Object.keys(ATTACHMENT_TYPES).join()" multiple hidden @change="onChange">

        <div v-for="(a, i) in attachments" :key="a.url" class="tile" :title="a.file.name">
            <video v-if="a.video" :src="a.url" muted preload="metadata"></video>
            <img v-else :src="a.url" alt="">
            <span v-if="a.video" class="badge">▶</span>
            <button type="button" class="remove" title="Remove" @click="emit('remove', i)">&times;</button>
        </div>

        <button type="button" class="add" :class="{ wide: emptyLabel && !attachments.length }" @click="input?.click()">
            {{ emptyLabel && !attachments.length ? emptyLabel : '+ Add' }}
        </button>
    </div>
</template>

<style scoped>
.attachment-picker {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.tile {
    position: relative;
    width: var(--tile);
    height: var(--tile);

    img,
    video {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
        border: 1px solid var(--color-gray-dark);
        box-sizing: border-box;
        background: var(--color-black);
    }

    .badge {
        position: absolute;
        left: 3px;
        bottom: 3px;
        padding: 0 4px;
        font-size: 10px;
        color: var(--color-white);
        background: rgb(0 0 0 / 0.6);
        pointer-events: none;
    }

    .remove {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 18px;
        min-width: 0;
        height: 18px;
        padding: 0;
        line-height: 1;
    }
}

.add {
    width: var(--tile);
    height: var(--tile);

    &.wide {
        width: 100%;
        height: 42px;
    }
}
</style>
