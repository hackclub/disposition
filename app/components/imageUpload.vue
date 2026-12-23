<script setup lang="ts">
import placeholder from '~/assets/icons/item-image-placeholder.svg';

const props = defineProps<{ windowId: string, src?: string, error?: string }>();
const emit = defineEmits<{ image: [file: File] }>();

const manager = useWindowManager();
const fileInput = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);
const previewUrl = ref<string | null>(null);

function setImage(file: File | undefined) {
    if (!file) return;
    const error = imageError(file);
    if (error) return void manager.messageBox("Error!", error, { error: true });

    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = URL.createObjectURL(file);
    emit("image", file);
}

function onDrop(e: DragEvent) {
    isDragging.value = false;
    setImage(e.dataTransfer?.files?.[0]);
}

function onPaste(e: ClipboardEvent) {
    if (!manager.isFocused(props.windowId)) return;

    const file = [...e.clipboardData?.files ?? []].find(f => f.type.startsWith("image/"));
    if (!file) return;

    e.preventDefault();
    setImage(file);
}

onMounted(() => document.addEventListener("paste", onPaste));
onBeforeUnmount(() => {
    document.removeEventListener("paste", onPaste);
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
});
</script>

<template>
    <div class="image-upload">
        <input ref="fileInput" type="file" :accept="IMAGE_ACCEPT" v-show="false"
            @change="(e) => setImage((e.target as HTMLInputElement).files?.[0])" />

        <img class="drag-and-drop" :class="{ dragging: isDragging }" :src="previewUrl ?? src ?? placeholder"
            alt="Image" @dragover.prevent="isDragging = true" @dragleave.prevent="isDragging = false"
            @drop.prevent="onDrop" />
        <button type="button" @click="fileInput?.click()">Upload from files</button>
        <span class="error" v-if="error">{{ error }}</span>
    </div>
</template>

<style scoped>
.image-upload {
    display: flex;
    flex-direction: column;
    gap: 3px;
}

.drag-and-drop {
    width: 250px;
    height: 250px;
    border: 2px dashed var(--color-gray-dark);
    box-sizing: border-box;
}

.drag-and-drop.dragging {
    border-color: blue;
}

.error {
    color: var(--color-accent-red, #c33);
    font-size: 0.85em;
}
</style>
