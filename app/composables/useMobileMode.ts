// Phones, and narrow/coarse-pointer windows, get the mobile shell. The match
// runs after mount so SSR keeps rendering the desktop shell and hydration stays
// clean.
const MOBILE_QUERY = "(max-width: 820px), (max-height: 520px) and (pointer: coarse)";

export const useMobileMode = () => {
    const isMobile = useState<boolean>("mobile-mode", () => false);
    const ready = useState<boolean>("mobile-mode-ready", () => false);

    onMounted(() => {
        if (ready.value) return;
        ready.value = true;

        const media = window.matchMedia(MOBILE_QUERY);
        isMobile.value = media.matches;
        media.addEventListener("change", (event) => {
            isMobile.value = event.matches;
        });
    });

    return { isMobile };
};
