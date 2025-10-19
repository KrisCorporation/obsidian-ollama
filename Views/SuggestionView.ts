import {
	ItemView,
	WorkspaceLeaf,
	Editor,
	Notice,
	MarkdownView,
	TFile,
	MarkdownRenderChild,
	MarkdownRenderer,
	setIcon,
} from "obsidian";
import { parseYaml } from "obsidian";
import { Message } from "types";
import CanvasCloneLLMPlugin from "main";

export const VIEW_TYPE_LLM_SUGGEST = "llm-suggestion-view";

import { ChatHeader, ChatHistory } from "./components";
import { ContextService } from "services/ContextService";

export class SuggestionView extends ItemView {
	private header: ChatHeader;
	plugin: CanvasCloneLLMPlugin;
	private chatHistoryDisplay: ChatHistory;
	container: HTMLElement;
	chatHistory: Message[] = [];
	// pendingAssistantIndex: number;
	private pendingAssistantIndex: number | null = null;
	currentNote: TFile;
	notePathDisplay: HTMLDivElement;
	model = ""; // Modèle par défaut
	contextService: ContextService;

	constructor(leaf: WorkspaceLeaf, plugin: any) {
		super(leaf);
		this.plugin = plugin;
		this.model = this.plugin.settings.model;
	}

	getViewType() {
		return VIEW_TYPE_LLM_SUGGEST;
	}

	getDisplayText() {
		return "Assistant LLM";
	}

	getIcon() {
		return "message-circle";
	}

	private async handleContextClick() {
		this.header.setContextButtonLoading(true);

		try {
			const file = this.app.workspace.getActiveFile();
			if (file) {
				this.currentNote = file;
				this.chatHistory = [];

				const info = await this.contextService.getContextInfo();

				console.log(info);
				// Vider l'affichage
				await this.chatHistoryDisplay.render(this.chatHistory);

				this.header.updateNotePath(file.path);
			}
		} finally {
			this.header.setContextButtonLoading(false);
		}
	}

	async onOpen() {
		// ============ Partie graphique ============

		const { contentEl } = this;
		contentEl.empty();

		this.header = new ChatHeader(contentEl, {
			onContextClick: () => this.handleContextClick(),
			initialNotePath: "Aucune note active",
		});

		this.chatHistoryDisplay = new ChatHistory(contentEl, this.app, this, {
			maxMessages: 100,
			autoScroll: true,
		});

		this.contextService = new ContextService(this.app, {
			cacheResults: true,
			maxContextSize: 50000,
		});
	}
}
