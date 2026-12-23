<script setup lang="ts">
import type { WindowInstance } from '~/types/window';
import type { ServerProject, ProjectBadge } from "~/types/database";
const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance, id: number }>()
const admin = hasPermissions(["projects"]);
const canSeeShips = hasPermissions(["ships"]);
if (!admin) manager.close(props.instance.id);

// comes back with every project column and deleted projects included. withdrawn ships and the ships' admin columns need the ships permission
const { data: project } = await useFetch<ServerProject & { hackatimeProjects?: string[], deletedAt?: Date | null }>(`/api/projects/${props.id}`, { key: `admin-project-${props.id}`, immediate: admin });

const allBadges = Object.keys(PROJECT_BADGES) as ProjectBadge[];
const selectedBadges = ref<ProjectBadge[]>([...(project.value?.badges ?? [])]);
const savingBadges = ref(false);
const badgesChanged = computed(() => {
    const saved = project.value?.badges ?? [];
    return selectedBadges.value.length !== saved.length || selectedBadges.value.some(badge => !saved.includes(badge));
});

async function saveBadges() {
    if (!project.value) return;
    const body = new FormData();
    // a lone "" tells the server to clear every badge
    if (selectedBadges.value.length) selectedBadges.value.forEach(badge => body.append("badges", badge));
    else body.append("badges", "");

    savingBadges.value = true;
    try {
        await $fetch(`/api/projects/${props.id}`, { method: "PATCH", body });
        await refreshNuxtData([`admin-project-${props.id}`, "admin-projects", `project-${props.id}`, "projects", "project-feed"]);
        manager.messageBox("Success!", `Badges for project ${props.id} have been updated!`, { info: true });
    } catch (e: any) {
        manager.messageBox("Error!", e.data?.message ?? "Update failed", { error: true });
    } finally {
        savingBadges.value = false;
    }
}
</script>

<template>
    <div class="content" v-if="admin && project">
        <div class="horizontal">
            <div class="vertical">
                <img v-if="project.icon" class="image" :src="`/images/${project.icon}`" alt="Project icon" />
            </div>
            <div class="vertical fields">
                <label>Title:</label>
                <p>{{ project.title }}</p>

                <label>Type:</label>
                <p>{{ project.type }}</p>

                <label>Author:</label>
                <p>@{{ project.author.username }} ({{ project.author.hcaId }})</p>

                <label>Created:</label>
                <p>{{ formatTimestamp(project.timestamp) }}</p>

                <label v-if="project.deletedAt">Deleted:</label>
                <p v-if="project.deletedAt">{{ formatTimestamp(project.deletedAt) }}</p>

                <label>Badges:</label>
                <div class="badges">
                    <label v-for="badge in allBadges" :key="badge" class="badge-option"
                        :title="PROJECT_BADGES[badge].description">
                        <input type="checkbox" :value="badge" v-model="selectedBadges" :disabled="savingBadges" />
                        <img :src="PROJECT_BADGES[badge].icon" alt="" />
                        {{ PROJECT_BADGES[badge].label }}
                    </label>
                    <button :disabled="!badgesChanged || savingBadges || !!project.deletedAt" @click="saveBadges">
                        {{ savingBadges ? "Saving..." : "Save badges" }}
                    </button>
                </div>

                <template v-if="project.hackatimeProjects">
                    <label>Hackatime:</label>
                    <p>{{ formatDuration(project.hackatimeSeconds) || "none / couldn't fetch" }} ({{
                        project.hackatimeProjects.join(", ") || "no projects linked" }})</p>
                </template>

                <button @click="manager.open('profile', { id: project.author.hcaId })">Open User Profile</button>
                <button @click="manager.open('project', { id: project.id })">Open Project Page</button>
            </div>
        </div>
        <div class="vertical">
            <label>Description</label>
            <p>{{ project.description }}</p>

            <label>Repository</label>
            <a v-if="project.repository" :href="project.repository" target="_blank">{{ project.repository }}</a>
            <p v-else>none</p>

            <label>Demo</label>
            <a v-if="project.demo" :href="project.demo" target="_blank">{{ project.demo }}</a>
            <p v-else>none</p>

            <label>Banner</label>
            <img v-if="project.banner" class="banner" :src="`/images/${project.banner}`" alt="Project banner" />
            <p v-else>none</p>

            <label>Ships</label>
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Status</th>
                        <th>Logged</th>
                        <th>Approved</th>
                        <th>Withdrawn</th>
                        <th>Timestamp</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="ship in project.ships" :key="ship.id">
                        <td>{{ ship.id }}</td>
                        <td>{{ ship.status }}{{ ship.changesRequested ? " (changes requested)" : "" }}</td>
                        <td>{{ formatDuration(ship.hackatimeSeconds) }}</td>
                        <td>{{ ship.overrideSeconds == null ? "" : formatDuration(ship.overrideSeconds) || "0:00" }}</td>
                        <td>{{ ship.withdrawnAt ? formatTimestamp(ship.withdrawnAt) : "" }}</td>
                        <td>{{ formatTimestamp(ship.timestamp) }}</td>
                        <td>
                            <button v-if="canSeeShips"
                                @click="manager.open('admin_ship', { projectId: project.id, id: ship.id })">View</button>
                        </td>
                    </tr>
                </tbody>
            </table>

            <label>Devlogs</label>
            <table class="admin-table">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Title</th>
                        <th>Ship</th>
                        <th>Timestamp</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="devlog in project.devlogs" :key="devlog.id">
                        <td>{{ devlog.id }}</td>
                        <td>{{ devlog.title }}</td>
                        <td>{{ devlog.linkedShip ?? "" }}</td>
                        <td>{{ formatTimestamp(devlog.timestamp) }}</td>
                        <td>
                            <button
                                @click="manager.open('devlog', { projectId: project.id, id: devlog.id })">View</button>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
    <div v-else style="text-align: center;">
        <p>sorry, not admin :(</p>
    </div>
</template>

<style scoped>
.image {
    width: 200px;
    height: 200px;
}

.banner {
    max-width: 100%;
    max-height: 150px;
    object-fit: contain;
    align-self: start;
}

.upload-div {
    display: flex;
    justify-content: end;
    align-items: end;
    width: 100%;
}

.description {
    min-height: 100px;
    max-height: 100px;

    width: 100%;
    min-width: 100%;
    max-width: 100%;
}

.badges {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;

    .badge-option {
        display: flex;
        align-items: center;
        gap: 4px;
        font-weight: normal;
        cursor: pointer;

        img {
            width: 20px;
            height: 20px;
            object-fit: contain;
        }
    }
}

.fields {
    width: 100%;
    gap: 6px !important;
    /* best css oat */
}

.horizontal {
    display: flex;
    flex-direction: row;
    gap: 3px;
}

.vertical {
    display: flex;
    flex-direction: column;

    gap: 3px;

    label {
        margin: 0;
        font-weight: bold;
    }

    p {
        margin: 0;
    }
}

.content {
    padding: 10px;
    gap: 5px;

    display: flex;
    flex-direction: column;

    height: 100%;
    overflow-y: auto;
}
</style>
