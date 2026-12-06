<script setup lang="ts">
import type { ServerProject } from '~/types/database'
import projectIcon from '~/assets/misc/projectIcon.png'

const props = defineProps<{ project: ServerProject }>();

const manager = useWindowManager();
const session = useUserSession();

const isAuthor = computed(() => session.user.value?.id === props.project.author.hcaId);
const badges = computed(() => sortBadges(props.project.badges));

function limit(source: string, max: number) {
	return source.length > max ? source.slice(0, max).trimEnd() + '...' : source
}
</script>

<template>
	<div class="project">
		<!-- an img, not a css background: unquoted url() breaks on filenames with spaces or brackets -->
		<img class="project-thumb" :src="project.icon ? `/images/${project.icon}` : projectIcon" alt="" />
		<div class="project-main">
			<span>
				<span>
					<h2>{{ limit(project.title, 20 - badges.length * 2) }}</h2>
					<img v-for="badge in badges" :key="badge" class="logged-icon" :src="PROJECT_BADGES[badge].icon"
						:alt="PROJECT_BADGES[badge].label" :title="`${PROJECT_BADGES[badge].label}: ${PROJECT_BADGES[badge].description}`" />
				</span>

				<b>{{ (project.hackatimeSeconds / 3600).toFixed(1) }}h logged</b>
			</span>
			<p>{{ limit(project.description, 140) }}</p>
		</div>

		<div class="project-actions">
			<button @click="manager.open('project', { id: project.id })">Open</button>
			<button v-if="isAuthor" @click="manager.open('edit_project', { id: project.id })">Edit</button>
		</div>
	</div>
</template>

<style scoped>
.project {
	border: 2px solid var(--color-border-dark);
	background-color: var(--color-bg-light);
	padding: 12px;
	box-shadow: 4px 4px 0 var(--color-shadow-dark);

	display: grid;
	grid-template-columns: 90px minmax(0, 1fr);
	grid-template-areas:
		"thumb title"
		"actions actions";
	gap: 10px 14px;
	align-items: start;
}

.project-thumb {
	grid-area: thumb;
	width: 90px;
	height: 90px;
	box-sizing: border-box;
	object-fit: cover;
	background-color: var(--color-gray-medium);
	border: 1px solid var(--color-border-dark);
	/* inset box-shadow doesn't draw on an img, this gives the same inner white line */
	outline: 1px solid var(--color-white);
	outline-offset: -2px;
}

.project-main {
	grid-area: title;
	min-width: 0;
	display: flex;
	flex-direction: column;

	span {
		display: flex;
		flex-direction: row;
		justify-content: space-between;
		align-items: center;

		span {
			display: flex;
			flex-direction: row;
			gap: 5px;
			min-width: 0;

			h2 {
				margin: 0;
				overflow-wrap: anywhere;
				font-size: 19px;
				font-weight: 700;
				line-height: 1.25;
			}
		}
	}

	p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	b {
		text-align: center;
		/*white-space: nowrap;*/
		flex-shrink: 0;
	}
}

.project-actions {
	grid-area: actions;
	display: flex;
	align-items: center;
	gap: 10px;

	button {
		flex: 1;
	}

}

.logged-icon {
	width: 28px;
	height: 28px;
	object-fit: contain;
}
</style>
