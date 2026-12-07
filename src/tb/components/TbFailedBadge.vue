<!--
SPDX-FileCopyrightText: 2026 Sven Würth
SPDX-License-Identifier: AGPL-3.0-or-later
-->

<!--
Red mark on a task with the status FAILED (RFC 10051, set by other apps).
The task stays in "Open" with its status until somebody chooses another state.
-->
<template>
	<span v-if="failed"
		class="tb-failed"
		:title="tbt('Marked as failed, e.g. in another app. Choose a state to change it.')">
		<AlertCircleOutline :size="14" />
		{{ tbt('Failed') }}
	</span>
</template>

<script>
import { tbt } from '../l10n.js'
import { isFailed } from '../status.js'

import AlertCircleOutline from 'vue-material-design-icons/AlertCircleOutline.vue'

export default {
	name: 'TbFailedBadge',
	components: {
		AlertCircleOutline,
	},
	props: {
		task: {
			type: Object,
			required: true,
		},
	},
	computed: {
		failed() {
			return isFailed(this.task)
		},
	},
	methods: {
		tbt,
	},
}
</script>

<style lang="scss" scoped>
.tb-failed {
	display: inline-flex;
	flex: 0 0 auto;
	align-items: center;
	gap: 2px;
	padding: 0 6px;
	border: 1px solid currentColor;
	border-radius: 10px;
	color: var(--tb-viz-overdue, var(--color-error-text, var(--color-error)));
	font-size: 12px;
	font-weight: 600;
	line-height: 18px;
	white-space: nowrap;
}
</style>
