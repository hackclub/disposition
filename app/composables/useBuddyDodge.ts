import type { Ref } from "vue";

// how far past the cursor a buddy lands, and how long before it dodges again
const GAP = 70;
const COOLDOWN = 450;
const MARGIN = 20;

// buddies hop out from under the cursor, so they never sit on top of what you're pointing at.
// they don't take clicks either (pointer-events: none), so this only listens on the document
export function useBuddyDodge(el: Ref<HTMLElement | null>, walkTo: (x: number) => void, minX: number) {
    let mouseX = 0, mouseY = 0;
    let frame = 0;
    let lastDodge = 0;
    let recheck: ReturnType<typeof setTimeout> | undefined;

    function check() {
        frame = 0;
        const box = el.value?.getBoundingClientRect();
        if (!box) return;

        // the art doesn't fill its box, so only the middle of it counts as touching the buddy
        const pad = box.width * 0.2;
        if (mouseX < box.left + pad || mouseX > box.right - pad || mouseY < box.top + pad || mouseY > box.bottom) return;

        const now = performance.now();
        if (now - lastDodge < COOLDOWN) return;

        // land with the cursor just outside the hitbox, away from the side it came from;
        // if that side runs off screen, jump to the other one
        const toRight = mouseX - pad + GAP;
        const toLeft = mouseX - box.width + pad - GAP;
        const maxX = window.innerWidth - box.width - MARGIN;
        const options = mouseX < box.left + box.width / 2 ? [toRight, toLeft] : [toLeft, toRight];
        const target = options.find(x => x >= minX && x <= maxX);
        if (target === undefined) return;

        lastDodge = now;
        walkTo(target);
        // a cursor that stopped moving sends no events, so look again once the hop is done
        clearTimeout(recheck);
        recheck = setTimeout(check, COOLDOWN + 20);
    }

    function onMouseMove(e: MouseEvent) {
        mouseX = e.clientX;
        mouseY = e.clientY;
        if (!frame) frame = requestAnimationFrame(check);
    }

    onMounted(() => document.addEventListener("mousemove", onMouseMove, { passive: true }));
    onBeforeUnmount(() => {
        document.removeEventListener("mousemove", onMouseMove);
        cancelAnimationFrame(frame);
        clearTimeout(recheck);
    });
}
