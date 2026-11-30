<script setup lang="ts">
</script>

<template>
    <div class="content">
        <div class="header">
            <div class="striped-bg">
                <img src="~/assets/logos/docs.png" alt="DispoVer Logo" class="logo" />
                <span>
                    <h2>DispoVer</h2>
                    <p>hey kid, you want some... information?</p>
                </span>
            </div>

            <div class="spacer"></div>
        </div>

        <div class="main">
            <div>
                <p>Disposition is a Hack Club YSWS event sponsored by <NuxtLink
                        to="https://hackclub.enterprise.slack.com/team/U0BCQD74Y03" external>Archer</NuxtLink>
                </p>

                <p>Organized with 🖤 by <NuxtLink to="https://hackclub.enterprise.slack.com/team/U0A9S13HQF3" external>Andrew</NuxtLink>
                    and <NuxtLink to="https://hackclub.enterprise.slack.com/team/U0AFWJX9CP2" external>Alex</NuxtLink>
                </p>

                <p>
                    <NuxtLink to="https://github.com/hackclub/disposition" external>Website</NuxtLink> developed by
                    <NuxtLink to="https://hackclub.enterprise.slack.com/team/U0A9S13HQF3" external>Andrew</NuxtLink>,
                    <NuxtLink to="https://hackclub.enterprise.slack.com/team/U0A9M9LC5PV" external>Luca</NuxtLink> and
                    <NuxtLink to="https://misleadingname.cc" external>MisleadingName</NuxtLink>
                </p>

                <div class="links">
                    <NuxtLink to="https://hackclub.com/privacy-and-terms" external>Terms & Privacy Policy</NuxtLink>
                    <NuxtLink to="https://forms.hackclub.com/bounty" external>Fulfillment Bounty</NuxtLink>
                    <NuxtLink to="https://security.hackclub.com" external>Security Bounty</NuxtLink>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.logo {
    width: 64px;
    height: 64px;

    filter: drop-shadow(0 0 0.2rem var(--color-black));
}

.header {
    display: flex;
    flex-direction: column;

    font-family: 'Joan', serif;
    user-select: none;
    border-bottom: 1px solid var(--color-border-dark);

    h2 {
        font-weight: normal;
    }
}

.striped-bg {
    width: 100%;

    background: repeating-linear-gradient(0deg,
            var(--color-gray-light) 0px,
            var(--color-gray-light) 6px,
            var(--color-gray-medium) 6px,
            var(--color-gray-medium) 7px);
    height: 80px;

    display: flex;
    flex-direction: row;
    justify-content: start;
    align-items: center;
    padding-left: 7px;
    gap: 2px;

    span {
        display: flex;
        justify-content: center;
        align-items: start;
        flex-direction: column;

        p {
            margin: 0;
            filter: drop-shadow(1px 1px 5px var(--color-black));
        }

        h2 {
            margin: 0;
            font-weight: normal;
            filter: drop-shadow(1px 1px 5px var(--color-black));
        }
    }
}

.spacer {
    width: 100%;
    height: 12px;
    border: 1px solid var(--color-border-light);
    background-color: var(--color-panel-bg);
}

.content {
    width: 100%;
    height: 100%;
    background-color: var(--color-white);
    display: flex;
    flex-direction: column;
}

.main {
    padding: 10px;
    flex: 1;
    background: linear-gradient(135deg, var(--color-bg-light), var(--color-panel-bg));

    div {
        box-sizing: border-box;
        width: 100%;
        padding: 14px;
        border: 2px solid var(--color-border-light);
        background-color: var(--color-white);
        box-shadow: inset 0 0 0 1px var(--color-panel-bg), 2px 2px 0 var(--color-shadow-dark);

        font-family: 'Fira Sans', sans-serif;
        margin: 0;
        font-size: 13px;
        line-height: 1.55;
        user-select: none;
        white-space: pre-wrap;

        .links {
            width: 100%;
            text-align: center;
            display: flex;
            flex-direction: row;
            gap: 15px;
            justify-content: center;
            align-items: center;
        }
    }
}
</style>