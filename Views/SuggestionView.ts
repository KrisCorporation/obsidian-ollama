// ========================================
// views/suggestion/SuggestionView.ts
// ========================================

import { ItemView, WorkspaceLeaf, Notice, MarkdownView, TFile } from "obsidian";
import { ChatHeader, ChatInput, ChatHistory, ChatActions } from "./components";
import { ContextService, OllamaService } from "services";
import type { Message, FrontmatterConfig } from "types";
import type CanvasCloneLLMPlugin from "main";

export const VIEW_TYPE_LLM_SUGGEST = "llm-suggestion-view";

/**
 * Vue principale du chat LLM dans Obsidian
 * Gère :
 * - Interface du chat (header, input, historique, actions)
 * - Communication avec les services (contexte, Ollama)
 * - État de la conversation
 */
export class SuggestionView extends ItemView {
	plugin: CanvasCloneLLMPlugin;

	// ========================================
	// COMPOSANTS UI
	// ========================================
	private header: ChatHeader;
	private input: ChatInput;
	private chatHistoryDisplay: ChatHistory;
	private actions: ChatActions;

	// ========================================
	// SERVICES
	// ========================================
	private contextService: ContextService;
	private ollamaService: OllamaService;

	// ========================================
	// ÉTAT
	// ========================================
	private currentNote: TFile | null = null;
	private chatHistory: Message[] = [];
	private model: string = "";
	private isLoading: boolean = false;

	constructor(leaf: WorkspaceLeaf, plugin: CanvasCloneLLMPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.model = this.plugin.settings.model || "mistral";
	}

	// ========================================
	// LIFECYCLE METHODS
	// ========================================

	getViewType() {
		return VIEW_TYPE_LLM_SUGGEST;
	}

	getDisplayText() {
		return "Assistant LLM";
	}

	getIcon() {
		return "message-circle";
	}

	async onOpen() {
		const { contentEl } = this;
		contentEl.empty();

		// 1️⃣ Créer les composants UI
		this.header = new ChatHeader(contentEl, {
			onContextClick: () => this.handleContextClick(),
		});

		this.chatHistoryDisplay = new ChatHistory(
			contentEl,
			this.app,
			this,
			(idx: number) => this.editorModification(idx),
			{
				maxMessages: 100,
				autoScroll: true,
			},
		);

		this.input = new ChatInput(
			contentEl,
			() => this.sendMessage(),
			(e) => this.handleInputKeydown(e),
			{
				placeholder:
					"Pose une question ou donne une instruction à l'IA…",
				maxRows: 10,
				minRows: 1,
				showModel: true,
			},
		);

		// 2️⃣ Créer les boutons d'actions
		this.actions = new ChatActions(contentEl);
		this.actions.addButton("🔄 Réinitialiser", () => this.resetChat());
		this.actions.addButton("Appliquer la réponse", () =>
			this.applyLastResponse(),
		);

		// 3️⃣ Initialiser les services
		this.contextService = new ContextService(this.app, {
			cacheResults: true,
			maxContextSize: 50000,
		});
		this.ollamaService = new OllamaService(this.model);

		// 4️⃣ Définir le modèle actuel
		this.input.setModel(this.model);

		// 5️⃣ Rendre l'historique initial (vide)
		await this.chatHistoryDisplay.render(this.chatHistory);

		// 6️⃣ Focus sur l'input
		this.input.focus();
	}

	async onClose() {
		// Nettoyage
		this.header?.destroy();
		this.chatHistoryDisplay?.destroy();
		this.input?.destroy();
		this.chatHistory = [];
		this.currentNote = null;
		this.contextService?.clearCache();
	}

	private editorModification(idx: number) {
		console.log(this.chatHistory[idx]);

		const mdView = this.app.workspace
			.getLeavesOfType("markdown")
			.map((leaf) => leaf.view as MarkdownView)
			.find(
				(view) =>
					view.file?.path ===
					this.app.workspace.getActiveFile()?.path,
			);

		const editor = mdView?.editor;

		if (!editor) {
			new Notice("❌ Aucun éditeur Markdown actif.");
			return;
		}

		// Trouver le dernier message de l'assistant
		const lastAssistantMsg = this.chatHistory[idx];

		if (!lastAssistantMsg) {
			new Notice("❌ Aucune réponse de l'IA à appliquer.");
			return;
		}

		try {
			editor.replaceSelection(lastAssistantMsg.content);
			new Notice("✅ Texte remplacé dans l'éditeur");
		} catch (error) {
			new Notice(`❌ Erreur lors du remplacement : ${error.message}`);
			console.error("Erreur lors du remplacement:", error);
		}
	}

	// ========================================
	// EVENT HANDLERS - BOUTONS
	// ========================================

	/**
	 * Gère le click sur le bouton "charger la note"
	 */
	private async handleContextClick() {
		const file = this.app.workspace.getActiveFile();
		if (!file) {
			new Notice("❌ Aucune note active");
			return;
		}

		this.header.setContextButtonLoading(true);

		try {
			this.currentNote = file;
			// const content = await this.contextService.getActiveNoteContent();

			// Réinitialiser la conversation
			this.chatHistory = [];
			await this.chatHistoryDisplay.render(this.chatHistory);

			// Charger le contenu dans l'input
			// this.input.setValue(content);
			this.header.updateNotePath(file.path);

			new Notice(`✅ Note active : ${file.name}`);
		} catch (error) {
			new Notice(`❌ Erreur : ${error.message}`);
			console.error("Erreur lors du chargement de la note:", error);
		} finally {
			this.header.setContextButtonLoading(false);
		}
	}

	/**
	 * Réinitialise la conversation
	 */
	private async resetChat() {
		this.chatHistory = [];
		await this.chatHistoryDisplay.render(this.chatHistory);
		this.input.clear();
		new Notice("🔄 Conversation réinitialisée");
	}

	/**
	 * Applique la dernière réponse de l'IA à l'éditeur actif
	 */
	private async applyLastResponse() {
		// Trouver l'éditeur markdown actif
		const mdView = this.app.workspace
			.getLeavesOfType("markdown")
			.map((leaf) => leaf.view as MarkdownView)
			.find(
				(view) =>
					view.file?.path ===
					this.app.workspace.getActiveFile()?.path,
			);

		const editor = mdView?.editor;

		if (!editor) {
			new Notice("❌ Aucun éditeur Markdown actif.");
			return;
		}

		// Trouver le dernier message de l'assistant
		const lastAssistantMsg = [...this.chatHistory]
			.reverse()
			.find((m) => m.role === "assistant");

		if (!lastAssistantMsg) {
			new Notice("❌ Aucune réponse de l'IA à appliquer.");
			return;
		}

		try {
			editor.replaceSelection(lastAssistantMsg.content);
			new Notice("✅ Texte remplacé dans l'éditeur");
		} catch (error) {
			new Notice(`❌ Erreur lors du remplacement : ${error.message}`);
			console.error("Erreur lors du remplacement:", error);
		}
	}

	// ========================================
	// EVENT HANDLERS - CLAVIER
	// ========================================

	/**
	 * Gère les événements clavier du textarea
	 * - Enter seul : envoyer le message
	 * - Shift+Enter : nouvelle ligne
	 * - Escape : vider l'input
	 */
	private handleInputKeydown(e: KeyboardEvent) {
		// ==================
		// ENTER POUR ENVOYER
		// ==================
		if (e.key === "Enter") {
			// Shift+Enter = nouvelle ligne (laisser passer)
			if (e.shiftKey) {
				return;
			}

			// Enter seul = envoyer
			e.preventDefault();
			this.sendMessage();
			return;
		}

		// ==================
		// CTRL+ENTER ALTERNATIVE
		// ==================
		if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
			e.preventDefault();
			this.sendMessage();
			return;
		}

		// ==================
		// ESCAPE POUR VIDER
		// ==================
		if (e.key === "Escape") {
			const value = this.input.getValue();
			if (value.length > 0) {
				this.input.clear();
				e.preventDefault();
			}
			return;
		}

		// ==================
		// ARROW UP/DOWN POUR L'HISTORIQUE (optionnel)
		// ==================
		// À implémenter plus tard si souhaité
	}

	// ========================================
	// MESSAGE SENDING - LOGIC PRINCIPALE
	// ========================================

	/**
	 * Envoie un message à l'IA et gère la réponse
	 * Workflow :
	 * 1. Récupérer le message utilisateur
	 * 2. Ajouter à l'historique
	 * 3. Vérifier les restrictions (frontmatter)
	 * 4. Afficher le loader
	 * 5. Construire le prompt système
	 * 6. Envoyer à Ollama avec streaming
	 * 7. Afficher la réponse progressivement
	 * 8. Sauvegarder la conversation si demandé
	 */
	private async sendMessage() {
		// Éviter les envois multiples
		if (this.isLoading) {
			return;
		}

		const userMsg = this.input.getValue();
		if (!userMsg) return;

		this.isLoading = true;
		this.input.setLoading(true);

		try {
			// 1️⃣ Ajouter le message utilisateur
			this.chatHistory.push({ role: "user", content: userMsg });
			this.input.clear();
			await this.chatHistoryDisplay.addMessage(
				{ role: "user", content: userMsg },
				this.chatHistory.length - 1,
			);

			// 2️⃣ Vérifier les restrictions du frontmatter
			const frontmatter = await this.contextService.getNoteFrontmatter();

			if (frontmatter.ai_context === false) {
				const errorMsg: Message = {
					role: "assistant",
					content: "🚫 L'IA est désactivée pour cette note.",
				};
				this.chatHistory.push(errorMsg);
				await this.chatHistoryDisplay.addMessage(
					errorMsg,
					this.chatHistory.length - 1,
				);
				return;
			}

			if (frontmatter.ai_debug) {
				console.log("🐛 Debug frontmatter:", frontmatter);
			}

			// 3️⃣ Ajouter le message de chargement
			const pendingIndex = this.chatHistory.length;
			this.chatHistory.push({
				role: "assistant",
				content: "⏳ L'IA réfléchit...",
			});
			await this.chatHistoryDisplay.addMessage(
				{ role: "assistant", content: "⏳ L'IA réfléchit..." },
				pendingIndex,
			);

			// 4️⃣ Construire le prompt système
			const systemPrompt = await this.contextService.buildSystemPrompt();

			if (frontmatter.ai_debug) {
				console.log("🐛 Debug system prompt:", systemPrompt);
			}

			// Messages précédents (exclut le message de chargement)
			const userMessages = this.chatHistory.slice(0, -1);

			// 5️⃣ Envoyer à Ollama et recevoir les tokens
			let fullResponse = "";

			await this.ollamaService.chat(
				userMessages,
				systemPrompt,
				frontmatter,
				async (token) => {
					fullResponse += token;

					// 🔄 MISE À JOUR PROGRESSIVE (streaming)
					await this.chatHistoryDisplay.updateMessage(
						pendingIndex,
						fullResponse,
					);

					// Mettre à jour l'état aussi
					this.chatHistory[pendingIndex].content = fullResponse;
				},
			);

			// 6️⃣ Sauvegarder la conversation si demandé
			if (frontmatter.ai_save_conversation) {
				await this.saveConversation(frontmatter);
			}
		} catch (error) {
			console.error("❌ Erreur lors de l'envoi du message:", error);

			// Afficher l'erreur dans le chat
			const errorMsg = `❌ Erreur : ${error.message}`;
			const errorIndex = this.chatHistory.length - 1;

			if (errorIndex >= 0) {
				this.chatHistory[errorIndex].content = errorMsg;
				await this.chatHistoryDisplay.updateMessage(
					errorIndex,
					errorMsg,
				);
			}

			new Notice(`Erreur : ${error.message}`);
		} finally {
			this.isLoading = false;
			this.input.setLoading(false);
			this.input.focus();
		}
	}

	// ========================================
	// CONVERSATION MANAGEMENT
	// ========================================

	/**
	 * Sauvegarde la conversation actuelle dans un fichier
	 */
	private async saveConversation(frontmatter: FrontmatterConfig) {
		try {
			if (!this.currentNote) return;

			const conversationPath = this.currentNote.path.replace(
				/\.md$/,
				".conversation.json",
			);

			const conversationData = {
				note: this.currentNote.path,
				timestamp: new Date().toISOString(),
				messages: this.chatHistory,
				frontmatter,
			};

			const existingFile =
				this.app.vault.getAbstractFileByPath(conversationPath);

			if (existingFile && existingFile instanceof TFile) {
				await this.app.vault.modify(
					existingFile,
					JSON.stringify(conversationData, null, 2),
				);
			} else {
				await this.app.vault.create(
					conversationPath,
					JSON.stringify(conversationData, null, 2),
				);
			}

			console.log(`💾 Conversation sauvegardée : ${conversationPath}`);
		} catch (error) {
			console.error(
				"❌ Erreur lors de la sauvegarde de la conversation:",
				error,
			);
		}
	}

	/**
	 * Charge une conversation précédente
	 */
	private async loadConversation(conversationPath: string) {
		try {
			const file = this.app.vault.getAbstractFileByPath(conversationPath);
			if (!file || !(file instanceof TFile)) {
				throw new Error("Fichier de conversation non trouvé");
			}

			const content = await this.app.vault.read(file);
			const data = JSON.parse(content);

			this.chatHistory = data.messages || [];
			await this.chatHistoryDisplay.render(this.chatHistory);

			new Notice("✅ Conversation chargée");
		} catch (error) {
			console.error("❌ Erreur lors du chargement:", error);
			new Notice(`Erreur : ${error.message}`);
		}
	}

	// ========================================
	// UTILITIES
	// ========================================

	/**
	 * Change le modèle LLM actuellement utilisé
	 */
	private setModel(newModel: string) {
		this.model = newModel;
		this.ollamaService = new OllamaService(this.model);
		this.input.setModel(this.model);
		new Notice(`✅ Modèle changé en : ${this.model}`);
	}

	/**
	 * Retourne les infos actuelles de la vue
	 */
	private getViewInfo() {
		return {
			currentNote: this.currentNote?.path,
			messagesCount: this.chatHistory.length,
			model: this.model,
			isLoading: this.isLoading,
		};
	}

	/**
	 * Exporte la conversation en texte
	 */
	private exportConversationAsText(): string {
		let text = "# Conversation Export\n\n";
		text += `Note: ${this.currentNote?.path || "N/A"}\n`;
		text += `Date: ${new Date().toLocaleString()}\n\n`;

		for (const msg of this.chatHistory) {
			const role = msg.role === "user" ? "👤 Vous" : "🤖 Assistant";
			text += `## ${role}\n\n${msg.content}\n\n`;
		}

		return text;
	}
}
