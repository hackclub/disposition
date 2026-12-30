export function isTrackingLink(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:";
    } catch {
        return false;
    }
}

export function isHcbLink(value: string | null | undefined): boolean {
    if (!value) return false;
    try {
        return new URL(value).hostname === "hcb.hackclub.com";
    } catch {
        return false;
    }
}

// a fulfilled order has to say where it went
export function needsTracking(status: string | null | undefined, tracking: string | null | undefined): boolean {
    return status === "fulfilled" && !tracking?.trim();
}
