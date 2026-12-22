// an order's tracking is always a link: the carrier's tracking page, or the hcb granted
// for orders that were fulfilled with a fallback grant instead of a package

export const TRACKING_LINK_MESSAGE = "Tracking has to be a link (https://...): the carrier's tracking page, or the HCB grant";
export const TRACKING_REQUIRED_MESSAGE = "Add a tracking link (or the HCB grant link) before marking the order fulfilled";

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
