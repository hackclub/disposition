<script setup lang="ts">
import type { LocalAttachment } from '~/composables/useLocalAttachments'

// stored pathnames, or files picked but not uploaded yet (e.g. the new devlog preview)
const props = defineProps<{ attachments: (string | LocalAttachment)[] }>();

const media = computed(() => props.attachments.flatMap(a => {
    if (typeof a !== 'string') return [{ src: a.url, video: a.video }];
    const kind = attachmentKind(a);
    return kind ? [{ src: `/images/${a}`, video: kind === 'video' }] : [];
}));
</script>

<template>
    <div v-if="media.length" class="attachments">
        <template v-for="m in media" :key="m.src">
            <video v-if="m.video" class="media" :src="m.src" controls preload="metadata"></video>
            <a v-else :href="m.src" target="_blank" rel="noopener">
                <img class="media" :src="m.src" alt="">
            </a>
        </template>
    </div>
</template>

<style scoped>
.attachments {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.media {
    display: block;
    width: 148px;
    height: 129px;
    object-fit: cover;
    background: var(--color-panel-bg);
}

video.media {
    object-fit: contain;
    background: var(--color-black);
}
</style>
