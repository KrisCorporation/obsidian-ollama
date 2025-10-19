// ========================================
// views/suggestion/components/ChatInput.ts
// ========================================

import { setIcon } from "obsidian";

interface ChatInputConfig {
	placeholder?: string;
	maxRows?: number;
	minRows?: number;
	showModel?: boolean;
}

/**
 * Composant d'input pour le chat
 * Gère :
 * - Textarea auto-redimensionnable
 * - Bouton d'envoi
 * - Affichage du modèle actuel
 * - Event listeners (Enter pour envoyer)
 */
export class ChatInput {
	private element: HTMLElement;
	private textarea: HTMLTextAreaElement;
	private sendButton: HTMLButtonElement;
	private modelDisplay: HTMLDivElement;
	private config: Required<ChatInputConfig>;

	constructor(
		parent: HTMLElement,
		onSend: () => void,
		onKeydown?: (e: KeyboardEvent) => void,
		config: ChatInputConfig = {},
	) {
		this.config = {
			placeholder:
				config.placeholder ??
				"Pose une question ou donne une instruction à l'IA…",
			maxRows: config.maxRows ?? 10,
			minRows: config.minRows ?? 1,
			showModel: config.showModel ?? true,
		};

		this.element = this.createWrapper(parent);
		this.textarea = this.createTextarea(onKeydown);
		this.modelDisplay = this.createModelDisplay();
		this.sendButton = this.createSendButton(onSend);

		this.attachEventListeners();
	}

	// ========================================
	// CRÉATION DES ÉLÉMENTS
	// ========================================

	private createWrapper(parent: HTMLElement): HTMLElement {
		return parent.createEl("div", {
			cls: "llm-chat-input-wrapper",
		});
	}

	private createTextarea(
		onKeydown?: (e: KeyboardEvent) => void,
	): HTMLTextAreaElement {
		const textarea = this.element.createEl("textarea", {
			cls: "llm-chat-textarea",
		});

		textarea.placeholder = this.config.placeholder;
		textarea.rows = this.config.minRows;

		// Event listener pour auto-resize
		textarea.addEventListener("input", () => {
			this.autoResize();
		});

		// Event listener optionnel pour keydown
		if (onKeydown) {
			textarea.addEventListener("keydown", onKeydown);
		}

		return textarea;
	}

	private createModelDisplay(): HTMLDivElement {
		const actions = this.element.createEl("div", {
			cls: "llm-chat-actions",
		});

		const infoList = actions.createEl("div", {
			cls: "llm-info-list",
		});

		const modelDiv = infoList.createEl("div", {
			cls: "llm-current-model",
		});

		const iconRobot = modelDiv.createEl("span", {
			cls: "llm-icon-robot",
		});

		setIcon(iconRobot, "bot");
		modelDiv.createEl("span", {
			cls: "llm-model-name",
			text: "Chargement...",
		});

		return modelDiv;
	}

	private createSendButton(onSend: () => void): HTMLButtonElement {
		const actions = this.element.querySelector(".llm-chat-actions");
		if (!actions) throw new Error("Actions container not found");

		const sendBtn = (actions as HTMLElement).createEl("button", {
			cls: "llm-send-button",
		});

		setIcon(sendBtn, "send");
		sendBtn.title = "Envoyer le message (Entrée)";

		sendBtn.addEventListener("click", () => {
			onSend();
		});

		return sendBtn;
	}

	// ========================================
	// AUTO-RESIZE DU TEXTAREA
	// ========================================

	private autoResize(): void {
		// Réinitialiser la hauteur pour recalculer
		this.textarea.style.height = "auto";

		// Calculer la nouvelle hauteur basée sur le scrollHeight
		const newHeight = Math.min(
			this.textarea.scrollHeight,
			this.config.maxRows * 24, // Approximativement 24px par ligne
		);

		this.textarea.style.height = `${newHeight}px`;

		// Afficher/masquer la scrollbar si nécessaire
		if (this.textarea.scrollHeight > newHeight) {
			this.textarea.style.overflowY = "auto";
		} else {
			this.textarea.style.overflowY = "hidden";
		}
	}

	// ========================================
	// PUBLIC METHODS
	// ========================================

	/**
	 * Récupère la valeur du textarea
	 */
	getValue(): string {
		return this.textarea.value.trim();
	}

	/**
	 * Définit la valeur du textarea
	 */
	setValue(value: string): void {
		this.textarea.value = value;
		this.autoResize();
	}

	/**
	 * Vide le textarea
	 */
	clear(): void {
		this.textarea.value = "";
		this.textarea.style.height = "auto";
	}

	/**
	 * Ajoute du texte à la fin du textarea
	 */
	append(text: string): void {
		this.textarea.value += text;
		this.autoResize();
	}

	/**
	 * Met à jour l'affichage du modèle
	 */
	setModel(model: string): void {
		const modelName = this.modelDisplay.querySelector(".llm-model-name");
		if (modelName) {
			modelName.textContent = model;
		}
	}

	/**
	 * Active/désactive l'input
	 */
	setEnabled(enabled: boolean): void {
		this.textarea.disabled = !enabled;
		this.sendButton.disabled = !enabled;

		if (enabled) {
			this.element.classList.remove("disabled");
		} else {
			this.element.classList.add("disabled");
		}
	}

	/**
	 * Affiche un état de chargement
	 */
	setLoading(isLoading: boolean): void {
		if (isLoading) {
			this.sendButton.classList.add("loading");
			this.sendButton.disabled = true;
			const icon = this.sendButton.querySelector("svg");
			if (icon) {
				icon.classList.add("spin");
			}
		} else {
			this.sendButton.classList.remove("loading");
			this.sendButton.disabled = false;
			const icon = this.sendButton.querySelector("svg");
			if (icon) {
				icon.classList.remove("spin");
			}
		}
	}

	/**
	 * Focus sur le textarea
	 */
	focus(): void {
		this.textarea.focus();
	}

	/**
	 * Retourne le nombre de caractères
	 */
	getCharCount(): number {
		return this.textarea.value.length;
	}

	/**
	 * Retourne le nombre de lignes
	 */
	getLineCount(): number {
		return this.textarea.value.split("\n").length;
	}

	/**
	 * Retourne l'élément DOM
	 */
	getElement(): HTMLElement {
		return this.element;
	}

	/**
	 * Sélectionne tout le texte
	 */
	selectAll(): void {
		this.textarea.select();
	}

	/**
	 * Remplace le texte sélectionné
	 */
	replaceSelection(text: string): void {
		const start = this.textarea.selectionStart;
		const end = this.textarea.selectionEnd;
		const value = this.textarea.value;

		this.textarea.value =
			value.substring(0, start) + text + value.substring(end);
		this.autoResize();

		// Positionner le curseur après le texte inséré
		this.textarea.setSelectionRange(
			start + text.length,
			start + text.length,
		);
	}

	/**
	 * Ajoute un event listener personnalisé
	 */
	on(
		event: "input" | "keydown" | "keyup" | "focus" | "blur",
		callback: (e: Event) => void,
	): void {
		this.textarea.addEventListener(event, callback);
	}

	/**
	 * Nettoie les event listeners
	 */
	destroy(): void {
		this.textarea.remove();
		this.sendButton.remove();
		this.element.empty();
	}

	// ========================================
	// PRIVATE METHODS
	// ========================================

	private attachEventListeners(): void {
		// Rien à faire ici pour l'instant
		// Les listeners sont attachés dans createTextarea et createSendButton
	}
}
