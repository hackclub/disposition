import { parse } from "node:path";

// what devlog and ship attachments may be: MIME type -> the extension the file is stored under
const ATTACHMENT_TYPES: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
};

const MB = 1024 * 1024;

export function validateAttachment(file: File) {
    if (!(file.type in ATTACHMENT_TYPES)) throw createError({
        statusCode: 400,
        message: `${file.name}: only PNG, JPEG, WebP, MP4, WebM and MOV files can be attached`
    });

    const max = file.type.startsWith("video/") ? 100 * MB : 16 * MB;
    if (file.size > max) throw createError({
        statusCode: 400,
        message: `${file.name} is bigger than the ${max / MB}MB limit`
    });
}

// uploads devlog/ship attachments, all or nothing: if one fails, the ones that made it are deleted again
export async function uploadAttachments(files: File[], prefix: string) {
    const valid = files.filter(file => file.size > 0);
    valid.forEach(validateAttachment); // check every file before uploading any

    const results = await Promise.allSettled(valid.map(file => {
        // name the blob after its checked type, so the extension always says what the file really is
        const name = `${parse(file.name).name || "attachment"}.${ATTACHMENT_TYPES[file.type]}`;
        return blob.put(name, file, { addRandomSuffix: true, prefix });
    }));

    const uploaded = results.flatMap(r => r.status === "fulfilled" ? [r.value.pathname] : []);
    const failed = results.find(r => r.status === "rejected");
    if (failed) {
        await deleteAttachments(uploaded);
        throw failed.reason;
    }
    return uploaded;
}

export async function deleteAttachments(pathnames: string[]) {
    await Promise.all(pathnames.map(pathname => blob.del(pathname).catch(console.error)));
}
