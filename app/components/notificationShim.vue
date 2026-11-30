<template>
    <div class="shim">
        <slot></slot>
    </div>
</template>

<style scoped>
.shim {
    width: 100vw;
    height: 100dvh;

    margin: 0;
    padding: calc(35px + 10px) 10px;

    user-select: none;
    pointer-events: none;
    position: absolute;
    top: 0;
    left: 0;

    gap: 10px;

    display: flex;
    flex-direction: column;
    justify-content: end;
    align-items: end;
}

.shim > * {
    pointer-events: auto;
}

@media (max-width: 820px), (max-height: 520px) and (pointer: coarse) {
    .shim {
        z-index: 210;
        padding: calc(env(safe-area-inset-top) + 12px) 10px calc(48px + env(safe-area-inset-bottom));
        align-items: stretch;
    }
}
</style>
