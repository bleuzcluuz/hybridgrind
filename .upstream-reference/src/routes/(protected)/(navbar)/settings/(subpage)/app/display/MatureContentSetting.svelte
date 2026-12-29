<script lang="ts">
	import { MATURE_CONTENT_SETTING_ID } from "#lib/components/mature-content/mature-content.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { t } from "#lib/i18n/index.ts";
	import {
		matureContentShown,
		setMatureContentShown,
	} from "#lib/platform/mature-content-opt-in.svelte.ts";

	let confirming = $state(false);
</script>

<SwitchField
	id={MATURE_CONTENT_SETTING_ID}
	title={t("settings.app.showMatureContent.title")}
	description={t("settings.app.showMatureContent.description")}
	bind:checked={
		matureContentShown,
		(checked: boolean) => {
			if (checked) confirming = true;
			else setMatureContentShown(false);
		}
	}
/>
<AlertDialog.Root bind:open={confirming}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("settings.app.showMatureContent.confirm.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("settings.app.showMatureContent.confirm.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel size="lg" data-autofocus>
				{t("common.actions.cancel")}
			</AlertDialog.Cancel>
			<AlertDialog.Action
				size="lg"
				onclick={() => {
					setMatureContentShown(true);
					confirming = false;
				}}
			>
				{t("settings.app.showMatureContent.confirm.action")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
