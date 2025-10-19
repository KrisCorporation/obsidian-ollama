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
// Ce que veux faire :
// - Faire une meilleur sturcture du code
//
//
//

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

		// const header = contentEl.createEl("div", { cls: "llm-chat-header" });
		// const info = header.createDiv({ cls: "llm-chat-header-info" });
		//		const test = header.createDiv({ text: "Test", cls: "bg-slate-500" });

		// HEADER PART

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

		const chatHistoryDiv = contentEl.createEl("div", {
			cls: "llm-chat-history",
		});

		const inputWrapper = contentEl.createEl("div", {
			cls: "llm-chat-input-wrapper",
		});

		const input = inputWrapper.createEl("textarea");
		input.rows = 1;
		input.placeholder =
			"Pose une question ou donne une instruction à l'IA…";
		input.addEventListener("input", () => {
			// Ajuste la hauteur du textarea en fonction de son contenu
			input.style.height = "auto"; // Réinitialise la hauteur
			input.style.height = `${input.scrollHeight}px`; // Ajuste à la nouvelle hauteur
		});

		const chatActions = inputWrapper.createEl("div", {
			cls: "llm-actions-info",
		});
		const infoList = chatActions.createEl("div", { cls: "llm-info-list" });

		const currentModel = infoList.createEl("div", {
			cls: "llm-current-model",
		});
		const iconRobot = currentModel.createEl("span", {
			cls: "llm-icon-robot",
		});

		currentModel.textContent = `${this.model}`;
		setIcon(iconRobot, "bot");

		const sendBtn = chatActions.createEl("button", {});
		setIcon(sendBtn, "send");
		sendBtn.classList.add("llm-send-button");

		const renderHistory = async () => {
			chatHistoryDiv.empty();

			for (const msg of this.chatHistory) {
				const msgDiv = chatHistoryDiv.createDiv({
					cls: `chat-message ${msg.role}`,
				});

				const rendered = document.createElement("div");

				await MarkdownRenderer.renderMarkdown(
					msg.content,
					rendered,
					this.app.workspace.getActiveFile()?.path ?? "",
					this,
				);

				msgDiv.appendChild(rendered);
			}

			chatHistoryDiv.scrollTop = chatHistoryDiv.scrollHeight;
		};

		// contextButton.onclick = async () => {
		// 	const file = this.app.workspace.getActiveFile();
		// 	if (!file) {
		// 		new Notice("Aucune note active");
		// 		return;
		// 	}

		// 	this.currentNote = file;
		// 	this.chatHistory = [];
		// 	await renderHistory();
		// 	new Notice(`Note active : ${file.name}`);
		// 	this.notePathDisplay.setText(`Note active : ${file.path}`);
		// };

		const sendMessage = async () => {
			const userMsg = input.value.trim();
			if (!userMsg) return;

			// Ajoute le message utilisateur
			this.chatHistory.push({ role: "user", content: userMsg });
			input.value = "";
			await renderHistory();

			// Message temporaire IA
			this.chatHistory.push({
				role: "assistant",
				content: "⏳ L'IA réfléchit...",
			});
			this.pendingAssistantIndex = this.chatHistory.length - 1;
			await renderHistory();

			// Prépare le prompt système
			const systemParts: string[] = [];
			const frontmatter = await this.getNoteFrontmatter();

			if (frontmatter.ai_context === false) {
				this.chatHistory[this.pendingAssistantIndex] = {
					role: "assistant",
					content: "L’IA est désactivée pour cette note.",
				};
				this.pendingAssistantIndex = null;
				await renderHistory();
				return;
			}

			// Contexte
			if (frontmatter.context_priority === "local_first") {
				const localContext = await this.getLocalContext();
				if (localContext)
					systemParts.push(`Contexte local :\n${localContext}`);
				const fullContext = await this.getFullContext();
				if (fullContext)
					systemParts.push(`Contexte global :\n${fullContext}`);
			} else {
				const fullContext = await this.getFullContext();
				if (fullContext)
					systemParts.push(`Contexte global :\n${fullContext}`);
				const localContext = await this.getLocalContext();
				if (localContext)
					systemParts.push(`Contexte local :\n${localContext}`);
			}

			if (frontmatter.long_term_memory !== false) {
				const noteMemory = await this.getNoteMemory();
				if (noteMemory)
					systemParts.push(`Mémoire de la note :\n${noteMemory}`);
			}

			const noteContent = await this.getActiveNoteContent();
			if (noteContent)
				systemParts.push(`Contenu de la note :\n${noteContent}`);

			const systemPrompt =
				systemParts.join("\n\n") +
				"\n\nRéponds de façon utile et concise.";

			// Crée les messages pour Ollama
			const messages = [
				{ role: "system", content: systemPrompt },
				...this.chatHistory.slice(0, this.pendingAssistantIndex!), // n'inclut pas le ⏳
			];

			console.log(
				"Messages envoyés à l'IA :",
				JSON.stringify(messages, null, 2),
			);

			const res = await fetch("http://localhost:11434/api/chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					model: this.model,
					messages,
					stream: true,
				}),
			});

			if (!res.body) {
				this.chatHistory[this.pendingAssistantIndex!] = {
					role: "assistant",
					content: "❌ Erreur réseau",
				};
				this.pendingAssistantIndex = null;
				await renderHistory();
				return;
			}

			const reader = res.body.getReader();
			const decoder = new TextDecoder();
			let fullText = "";

			while (true) {
				const { done, value } = await reader.read();
				if (done) break;

				const chunk = decoder.decode(value, { stream: true });
				for (const line of chunk.split("\n")) {
					if (!line.trim()) continue;
					try {
						const json = JSON.parse(line);
						const token =
							json.message?.content ?? json.response ?? "";
						if (token && this.pendingAssistantIndex !== null) {
							fullText += token;
							this.chatHistory[this.pendingAssistantIndex] = {
								role: "assistant",
								content: fullText,
							};
							await renderHistory();
						}
					} catch (_) {
						// ignore les erreurs de JSON partiel
					}
				}
			}

			this.pendingAssistantIndex = null;
		};

		sendBtn.onclick = sendMessage;
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter" && !e.shiftKey) {
				e.preventDefault();
				sendMessage();
			}
		});

		const resetBtn = contentEl.createEl("button", {
			text: "🔄 Réinitialiser la conversation",
		});
		resetBtn.onclick = () => {
			this.chatHistory = [];
			renderHistory();
		};

		// Optionnel : bouton pour appliquer la dernière suggestion à la sélection
		const applyBtn = contentEl.createEl("button", {
			text: "Remplacer la sélection par la dernière réponse",
		});
		applyBtn.onclick = () => {
			// // Utilise la méthode recommandée pour récupérer l'éditeur Markdown actif
			// const mdView = this.app.workspace.getActiveViewOfType(MarkdownView);
			// // const editor = mdView && mdView.editor ? mdView.editor : null;
			// // const editor = this.app.workspace.activeEditor?.editor
			// const editor = mdView?.editor;
			const mdView = this.app.workspace
				.getLeavesOfType("markdown")
				.map((leaf) => leaf.view as MarkdownView)
				.find(
					(view) =>
						view.file?.path ===
						this.app.workspace.getActiveFile()?.path,
				);
			const editor = mdView?.editor;

			console.log("Editor:", editor, "Active View:", mdView);
			// Vérifie si l'éditeur est actif
			if (!editor) {
				new Notice("Aucun éditeur Markdown actif.");
				return;
			}
			const lastAssistantMsg = [...this.chatHistory]
				.reverse()
				.find((m) => m.role === "assistant");
			if (lastAssistantMsg) {
				editor.replaceSelection(lastAssistantMsg.content);
				new Notice("Texte remplacé ✅");
			}
		};

		renderHistory();
	}

	// ============ Gestion du Contexte ============

	// Récupère le contexte global depuis le fichier fullcontext.md
	async getFullContext(): Promise<string> {
		const file = this.app.vault.getAbstractFileByPath("fullcontext.md");
		if (file && file instanceof TFile) {
			return await this.app.vault.read(file);
		}
		return "";
	}

	// Récupère le contexte local (context.md le plus proche du dossier de la note active)
	async getLocalContext(): Promise<string> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) return "";

		// On part du dossier de la note et on remonte jusqu'à la racine
		let pathParts = activeFile.path.split("/");
		pathParts.pop(); // enlève le nom du fichier

		while (pathParts.length > 0) {
			const folderPath = pathParts.join("/");
			const contextPath = folderPath
				? `${folderPath}/context.md`
				: "context.md";
			const file = this.app.vault.getAbstractFileByPath(contextPath);
			if (file && file instanceof TFile) {
				return await this.app.vault.read(file);
			}
			pathParts.pop();
		}
		return "";
	}

	// Récupère la mémoire long terme associée à la note active
	async getNoteMemory(): Promise<string> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) return "";

		// Cherche un fichier "nom.memory.md" à côté de la note
		const memoryPath = activeFile.path.replace(/\.md$/, ".memory.md");
		const file = this.app.vault.getAbstractFileByPath(memoryPath);
		if (file && file instanceof TFile) {
			return await this.app.vault.read(file);
		}
		return "";
	}

	// Récupère le contenu de la note active
	async getActiveNoteContent(): Promise<string> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) return "";
		return await this.app.vault.read(activeFile);
	}

	// Récupère le frontmatter de la note active
	async getNoteFrontmatter(): Promise<any> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) return {};
		const content = await this.app.vault.read(activeFile);
		const match = content.match(/^---\n([\s\S]*?)\n---/);
		if (match) {
			try {
				return parseYaml(match[1]);
			} catch (e) {
				return {};
			}
		}
		return {};
	}
}
