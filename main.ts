import { Notice, Plugin } from "obsidian";
import { SuggestionView, VIEW_TYPE_LLM_SUGGEST } from "./Views/SuggestionView";
import { showVisualDiffWithActions } from "_old/showDiff";
import { DEFAULT_SETTINGS, OllamaSettings } from "types";
import { OllamaSettingTab } from "./settings/SettingTab";
import "./styles.css";

export default class CanvasCloneLLMPlugin extends Plugin {
	settings: OllamaSettings;

	async onload() {
		await this.loadSettings();

		this.registerView(
			VIEW_TYPE_LLM_SUGGEST,
			(leaf) => new SuggestionView(leaf, this),
		);

		this.addCommand({
			id: "open-llm-editor",
			name: "Ouvrir le volet LLM",
			callback: () => {
				this.activateView();
			},
		});

		this.addRibbonIcon("pencil", "Test diff LLM", async () => {
			const file = this.app.workspace.getActiveFile();
			if (!file) return new Notice("Aucune note active");

			const original = await this.app.vault.read(file);
			const modified = original + "\n\nTest ajouté par LLM 🤖";

			await showVisualDiffWithActions(this.app, modified);
		});

		this.addSettingTab(new OllamaSettingTab(this.app, this));
	}

	async activateView() {
		const leaves = this.app.workspace.getLeavesOfType(
			VIEW_TYPE_LLM_SUGGEST,
		);

		// Si un panneau est déjà ouvert → l'activer
		if (leaves.length > 0) {
			this.app.workspace.revealLeaf(leaves[0]);
			return;
		}

		// Sinon, en créer un à droite
		const leaf = this.app.workspace.getRightLeaf(false);
		if (!leaf) {
			new Notice("❌ Impossible d’ouvrir le panneau.");
			return;
		}

		await leaf.setViewState({
			type: VIEW_TYPE_LLM_SUGGEST,
			active: true,
		});
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData(),
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
