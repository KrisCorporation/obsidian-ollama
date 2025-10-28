// ========================================
// views/suggestion/components/ChatHistory.ts
// ========================================

import { ItemView, MarkdownRenderer, TFile } from "obsidian";
import type { Message } from "types";

interface ChatHistoryConfig {
	maxMessages?: number; // Limite pour performance
	autoScroll?: boolean; // Auto scroll vers le dernier message
}

export class ChatHistory {
	private element: HTMLElement;
	private app: any;
	private view: ItemView;
	private config: ChatHistoryConfig;
	private messageElements: Map<number, HTMLElement> = new Map();
	private actionFcn: (idx: number) => void;

	constructor(
		parent: HTMLElement,
		app: any,
		view: ItemView,
		actionFcn: (idx: number) => void,
		config: ChatHistoryConfig = {},
	) {
		this.element = this.createContainer(parent);
		this.app = app;
		this.view = view;
		this.config = {
			maxMessages: config.maxMessages ?? 100,
			autoScroll: config.autoScroll ?? true,
		};
		this.actionFcn = actionFcn;
	}

	private createContainer(parent: HTMLElement): HTMLElement {
		return parent.createEl("div", {
			cls: "llm-chat-history",
		});
	}

	/**
	 * Rend tous les messages
	 * @param messages Array de messages à afficher
	 */
	async render(messages: Message[]): Promise<void> {
		this.element.empty();
		this.messageElements.clear();

		// Limiter le nombre de messages affichés (performance)
		const messagesToDisplay = messages.slice(-this.config.maxMessages!);

		for (let index = 0; index < messagesToDisplay.length; index++) {
			const msg = messagesToDisplay[index];
			const msgIndex = messages.length - messagesToDisplay.length + index;

			await this.renderMessage(msg, msgIndex);
		}

		// Auto scroll vers le bas
		if (this.config.autoScroll) {
			this.scrollToBottom();
		}
	}

	/**
	 * Rend un message individuel
	 * @param msg Le message à rendre
	 * @param index Index du message (pour les mises à jour)
	 */
	private async renderMessage(msg: Message, index: number): Promise<void> {
		const msgDiv = this.element.createDiv({
			cls: `chat-message ${msg.role}`,
		});

		// Data attribute pour identifier le message
		msgDiv.setAttribute("data-message-index", index.toString());

		// Conteneur pour le continfoinfoenu
		const contentDiv = msgDiv.createDiv({
			cls: "chat-message__content",
		});

		// Avatar/icône du rôle
		// const avatar = msgDiv.createDiv({
		// 	cls: "chat-message__avatar",
		// });
		// avatar.textContent = msg.role === "user" ? "👤" : "🤖";

		// Rendu markdown du contenu
		await MarkdownRenderer.renderMarkdown(
			msg.content,
			contentDiv,
			this.app.workspace.getActiveFile()?.path ?? "",
			this.view,
		);

		// Ajouter des classes spéciales pour certains contenus
		this.applyContentClasses(contentDiv, msg.content);

		// Ajouter les boutons d'action pour les messages de l'IA
		if (msg.role === "assistant") {
			await this.addMessageActions(msgDiv, msg.content, index);
		}

		// Stocker la référence
		this.messageElements.set(index, msgDiv);
	}

	/**
	 * Applique des classes spéciales selon le contenu
	 * (code, listes, etc.)
	 */
	private applyContentClasses(element: HTMLElement, content: string): void {
		// Si contient du code
		if (content.includes("```")) {
			element.classList.add("has-code");
		}

		// Si contient des listes
		if (content.includes("- ") || content.includes("* ")) {
			element.classList.add("has-list");
		}

		// Si contient des titres
		if (content.includes("#")) {
			element.classList.add("has-headers");
		}
	}

	/**
	 * Met à jour un message existant (utile pour le streaming)
	 * @param index Index du message
	 * @param newContent Nouveau contenu du message
	 */
	async updateMessage(index: number, newContent: string): Promise<void> {
		const msgElement = this.messageElements.get(index);
		if (!msgElement) return;

		// Trouver le conteneur de contenu
		const contentDiv = msgElement.querySelector(".chat-message__content");
		if (!contentDiv) return;

		// Nettoyer et re-rendre
		(contentDiv as HTMLElement).empty();

		await MarkdownRenderer.renderMarkdown(
			newContent,
			contentDiv as HTMLElement,
			this.app.workspace.getActiveFile()?.path ?? "",
			this.view,
		);

		this.applyContentClasses(contentDiv as HTMLElement, newContent);

		// Auto scroll si au bas
		if (this.isNearBottom()) {
			this.scrollToBottom();
		}
	}

	/**
	 * Ajoute un nouveau message sans tout re-rendre
	 * (pour performance en streaming)
	 */
	async addMessage(msg: Message, index: number): Promise<void> {
		const msgDiv = this.element.createDiv({
			cls: `chat-message ${msg.role}`,
		});

		msgDiv.setAttribute("data-message-index", index.toString());

		const contentDiv = msgDiv.createDiv({
			cls: "chat-message__content",
		});

		// const avatar = msgDiv.createDiv({
		// 	cls: "chat-message__avatar",
		// });
		// avatar.textContent = msg.role === "user" ? "👤" : "🤖";

		await MarkdownRenderer.renderMarkdown(
			msg.content,
			contentDiv,
			this.app.workspace.getActiveFile()?.path ?? "",
			this.view,
		);

		this.applyContentClasses(contentDiv, msg.content);
		this.messageElements.set(index, msgDiv);

		if (msg.role === "assistant") {
			await this.addMessageActions(msgDiv, msg.content, index);
		}

		if (this.config.autoScroll) {
			this.scrollToBottom();
		}
	}

	/**
	 * Vérifie si on est près du bas (pour auto-scroll intelligent)
	 */
	private isNearBottom(): boolean {
		const threshold = 100; // pixels
		return (
			this.element.scrollHeight -
				this.element.scrollTop -
				this.element.clientHeight <
			threshold
		);
	}

	/**
	 * Scroll vers le bas
	 */
	private scrollToBottom(): void {
		this.element.scrollTop = this.element.scrollHeight;
	}

	private async addMessageActions(
		msgDiv: HTMLElement,
		content: string,
		index: number,
	): Promise<void> {
		const actionsDiv = msgDiv.createDiv({
			cls: "chat-message__actions",
		});

		// Bouton copier
		const copyBtn = actionsDiv.createEl("button", {
			cls: "chat-message__action-btn chat-message__action-copy",
			title: "Copier le message",
		});
		copyBtn.innerHTML = "📋 Copier";
		copyBtn.addEventListener("click", async () => {
			await navigator.clipboard.writeText(content);
			copyBtn.textContent = "✅ Copié !";
			setTimeout(() => {
				copyBtn.innerHTML = "📋 Copier";
			}, 2000);
		});

		// Bouton insérer
		const insertBtn = actionsDiv.createEl("button", {
			cls: "chat-message__action-btn chat-message__action-insert",
			title: "Insérer dans l'éditeur",
		});
		insertBtn.innerHTML = "➕ Insérer";
		insertBtn.addEventListener("click", async () => {
			this.actionFcn(index);
			insertBtn.textContent = "✅ Inséré !";
			setTimeout(() => {
				insertBtn.innerHTML = "➕ Insérer";
			}, 2000);
		});
	}

	/**
	 * Retourne l'élément DOM
	 */
	getElement(): HTMLElement {
		return this.element;
	}

	/**
	 * Efface tous les messages
	 */
	clear(): void {
		this.element.empty();
		this.messageElements.clear();
	}

	/**
	 * Retourne le nombre de messages affichés
	 */
	getMessageCount(): number {
		return this.messageElements.size;
	}

	/**
	 * Exporte les messages sous forme de texte
	 */
	exportAsText(): string {
		let text = "";
		this.messageElements.forEach((element, index) => {
			const contentDiv = element.querySelector(".chat-message__content");
			if (contentDiv) {
				const role = element.classList.contains("chat-message--user")
					? "USER"
					: "ASSISTANT";
				text += `[${role}]\n${contentDiv.textContent}\n\n`;
			}
		});
		return text;
	}

	/**
	 * Détruit le composant
	 */
	destroy(): void {
		this.element.empty();
		this.messageElements.clear();
	}
}
