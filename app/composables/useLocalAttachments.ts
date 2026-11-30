export type LocalAttachment = { file: File, url: string, video: boolean };

// this owns the picked files and their preview urls for a form
// it lives in the form, not the picker so that the URLs survive the picker unmounting (e.g. while a preview is shown)
export function useLocalAttachments() {
    const manager = useWindowManager();
    const attachments = ref<LocalAttachment[]>([]);

    function add(files: Iterable<File>) {
        const skipped: string[] = [];
        for (const file of files) {
            const error = attachmentError(file);
            if (error) skipped.push(error);
            else attachments.value.push({ file, url: URL.createObjectURL(file), video: file.type.startsWith('video/') });
        }
        if (skipped.length) manager.messageBox('Some files were skipped', skipped.join('\n'), { error: true });
    }

    function remove(index: number) {
        const [removed] = attachments.value.splice(index, 1);
        if (removed) URL.revokeObjectURL(removed.url);
    }

    onBeforeUnmount(() => attachments.value.forEach(a => URL.revokeObjectURL(a.url)));

    return { attachments, add, remove };
}
