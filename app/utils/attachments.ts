// mirrors the server's rules in server/utils/attachments.ts, so the picker can skip files the server would reject
export const ATTACHMENT_ACCEPT = "image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime";

const MB = 1024 * 1024;

export function attachmentError(file: File): string | undefined {
    if (!ATTACHMENT_ACCEPT.split(",").includes(file.type)) return `${file.name}: only PNG, JPEG, WebP, MP4, WebM and MOV files can be attached`;

    const max = file.type.startsWith("video/") ? 100 * MB : 16 * MB;
    if (file.size > max) return `${file.name} is bigger than the ${max / MB}MB limit`;
}

// stored attachments are told apart by extension. the image list stays wide for files uploaded before
// pathnames were named after their checked type, when the extension came from the user's file name
export function attachmentKind(pathname: string): "image" | "video" | undefined {
    if (/\.(png|jpe?g|gif|webp|avif)$/i.test(pathname)) return "image";
    if (/\.(mp4|webm|mov)$/i.test(pathname)) return "video";
}
