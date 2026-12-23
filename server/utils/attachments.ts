import { parse } from "node:path";
import { ATTACHMENT_TYPES, attachmentError } from "~~/shared/utils/attachments";

export function validateAttachment(file: File) {
    const error = attachmentError(file);
    if (error) throw createError({ statusCode: 400, message: error });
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
