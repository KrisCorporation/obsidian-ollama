import { Notice, Plugin } from "obsidian";
import { SuggestionView, VIEW_TYPE_LLM_SUGGEST } from "./view";

export default class CanvasCloneLLMPlugin extends Plugin {
	async onload() {
		this.registerView(
			VIEW_TYPE_LLM_SUGGEST,
			(leaf) => new SuggestionView(leaf, this)
		);

		this.addCommand({
			id: "open-llm-editor",
			name: "Ouvrir le volet LLM",
			callback: () => {
				this.activateView();
			},
		});
	}

async activateView() {
	const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_LLM_SUGGEST);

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

}
