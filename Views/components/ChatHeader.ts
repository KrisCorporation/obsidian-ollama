import { setIcon } from "obsidian";

export interface ChatHeaderConfig {
	onContextClick: () => void;
	initialNotePath?: string;
}

export class ChatHeader {
	private element: HTMLElement;
	private notePathDisplay: HTMLDivElement;
	private contextButton: HTMLButtonElement;
	private config: ChatHeaderConfig;

	constructor(parent: HTMLElement, config: ChatHeaderConfig) {
		this.config = config;
		this.element = this.createHeader(parent);
		this.contextButton = this.createContextButton();
		this.notePathDisplay = this.createNotePathDisplay();
		this.attachEventListeners();
	}

	private createHeader(parent: HTMLElement): HTMLElement {
		return parent.createEl("div", {
			cls: "llm-chat-header",
		});
	}

	private createContextButton(): HTMLButtonElement {
		const info = this.element.createDiv({
			cls: "llm-chat-header-info",
		});

		const button = info.createEl("button", {
			cls: "llm-context-btn",
		});

		setIcon(button, "file-plus");
		button.title = "Charger le contenu de la note active";

		return button;
	}

	private createNotePathDisplay(): HTMLDivElement {
		const info = this.element.querySelector(".llm-chat-header-info");
		if (!info) throw new Error("Header info not found");

		const display = (info as HTMLElement).createEl("div", {
			cls: "llm-note-path-display",
			text: this.config.initialNotePath ?? "Aucune note active.",
		});

		return display;
	}

	private attachEventListeners(): void {
		this.contextButton.addEventListener("click", () => {
			this.config.onContextClick();
		});
	}

	/**
	 * Met à jour le chemin de la note affichée
	 * @param notePath Le chemin complet du fichier
	 */
	public updateNotePath(notePath: string): void {
		this.notePathDisplay.setText(`Note active : ${notePath}`);
		this.notePathDisplay.title = notePath; // Pour tooltip sur hover
	}

	/**
	 * Retourne l'élément DOM du header
	 */
	public getElement(): HTMLElement {
		return this.element;
	}

	/**
	 * Désactive/active le bouton context
	 */
	public setContextButtonEnabled(enabled: boolean): void {
		this.contextButton.disabled = !enabled;
		this.contextButton.classList.toggle("disabled", !enabled);
	}

	/**
	 * Change le texte du bouton context (pour feedback utilisateur)
	 */
	public setContextButtonLoading(isLoading: boolean): void {
		if (isLoading) {
			this.contextButton.classList.add("loading");
			this.contextButton.disabled = true;
		} else {
			this.contextButton.classList.remove("loading");
			this.contextButton.disabled = false;
		}
	}

	/**
	 * Détruit le composant et nettoie les listeners
	 */
	public destroy(): void {
		this.contextButton.removeEventListener("click", () => {});
		this.element.empty();
	}
}
