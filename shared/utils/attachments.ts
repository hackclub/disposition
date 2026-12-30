export const ATTACHMENT_TYPES: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
};
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";

const MB = 1024 * 1024;

export function attachmentError(file: File): string | undefined {
    if (!Object.hasOwn(ATTACHMENT_TYPES, file.type)) return `${file.name}: only PNG, JPEG, WebP, MP4, WebM and MOV files can be attached`;

    const max = file.type.startsWith("video/") ? 100 * MB : 16 * MB;
    if (file.size > max) return `${file.name} is bigger than the ${max / MB}MB limit`;
}

export function imageError(file: File): string | undefined {
    if (!IMAGE_ACCEPT.split(",").includes(file.type)) return `${file.name}: only PNG, JPEG and WebP images can be used`;
    if (file.size > 16 * MB) return `${file.name} is bigger than the 16MB limit`;
}

export function attachmentKind(pathname: string): "image" | "video" | undefined {
    if (/\.(png|jpe?g|gif|webp|avif)$/i.test(pathname)) return "image";
    if (/\.(mp4|webm|mov)$/i.test(pathname)) return "video";
}
