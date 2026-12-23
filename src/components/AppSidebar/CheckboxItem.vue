<!--
Nextcloud - Tasks

@author Raimund Schlüßler
@copyright 2021 Raimund Schlüßler <raimund.schluessler@mailbox.org>

This library is free software; you can redistribute it and/or
modify it under the terms of the GNU AFFERO GENERAL PUBLIC LICENSE
License as published by the Free Software Foundation; either
version 3 of the License, or any later version.

This library is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU AFFERO GENERAL PUBLIC LICENSE for more details.

You should have received a copy of the GNU Affero General Public
License along with this library. If not, see <http://www.gnu.org/licenses/>.

-->

<template>
	<!-- Tasks Board: the switch of Nextcloud instead of an own checkbox -->
	<div class="property__item" :class="{'property__item--disabled': readOnly}">
		<NcCheckboxRadioSwitch :id="id"
			type="switch"
			:model-value="checked"
			:disabled="readOnly"
			@update:model-value="$emit('setChecked', checked)">
			{{ propertyString }}
		</NcCheckboxRadioSwitch>
	</div>
</template>

<script>
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'

export default {
	components: {
		NcCheckboxRadioSwitch,
	},
	props: {
		id: {
			type: String,
			required: true,
		},
		checked: {
			type: Boolean,
			default: false,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		propertyString: {
			type: String,
			default: '',
		},
	},
	emits: ['setChecked'],
}
</script>

<style lang="scss" scoped>
.property__item {
	display: flex;
	align-items: center;
	width: 100%;
}
</style>
