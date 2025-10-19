import { App, PluginSettingTab, Setting } from "obsidian";
import OllamaPlugin from "../main";

export class OllamaSettingTab extends PluginSettingTab {
	plugin: OllamaPlugin;

	constructor(app: App, plugin: OllamaPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.createEl("h2", { text: "Paramètres Ollama" });

		new Setting(containerEl).setName("URL Ollama").addText((text) =>
			text
				.setPlaceholder("http://localhost:11434")
				.setValue(this.plugin.settings.ollamaUrl)
				.onChange(async (value) => {
					this.plugin.settings.ollamaUrl = value;
					await this.plugin.saveSettings();
				}),
		);

		new Setting(containerEl).setName("Modèle").addText((text) =>
			text
				.setPlaceholder("llama2")
				.setValue(this.plugin.settings.model)
				.onChange(async (value) => {
					this.plugin.settings.model = value;
					await this.plugin.saveSettings();
				}),
		);
	}
}
