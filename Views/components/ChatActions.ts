// ========================================
// views/suggestion/components/ChatActions.ts
// ========================================

import { setIcon } from "obsidian";

interface ActionButton {
	id: string;
	element: HTMLButtonElement;
	onClick: () => void;
	text: string;
	icon?: string;
	className?: string;
	enabled: boolean;
}

interface ChatActionsConfig {
	orientation?: "horizontal" | "vertical";
	showLabels?: boolean;
	iconSize?: "sm" | "md" | "lg";
}

/**
 * Composant pour gérer les boutons d'actions du chat
 * Permet de :
 * - Ajouter des boutons dynamiquement
 * - Activer/désactiver les boutons
 * - Grouper les actions
 */
export class ChatActions {
	private element: HTMLElement;
	private buttons: Map<string, ActionButton> = new Map();
	private config: Required<ChatActionsConfig>;

	constructor(parent: HTMLElement, config: ChatActionsConfig = {}) {
		this.config = {
			orientation: config.orientation ?? "horizontal",
			showLabels: config.showLabels ?? true,
			iconSize: config.iconSize ?? "md",
		};

		this.element = this.createContainer(parent);
	}

	// ========================================
	// CRÉATION DES ÉLÉMENTS
	// ========================================

	private createContainer(parent: HTMLElement): HTMLElement {
		const container = parent.createEl("div", {
			cls: `llm-chat-actions llm-chat-actions--${this.config.orientation}`,
		});

		// Data attributes pour styling
		container.setAttribute(
			"data-show-labels",
			String(this.config.showLabels),
		);
		container.setAttribute("data-icon-size", this.config.iconSize);

		return container;
	}

	// ========================================
	// AJOUTER DES BOUTONS
	// ========================================

	/**
	 * Ajoute un bouton aux actions
	 * @param text Texte affiché sur le bouton
	 * @param onClick Fonction appelée au click
	 * @param className Classes CSS additionnelles
	 * @param icon Icône Obsidian optionnelle
	 * @returns L'élément du bouton pour l'utiliser ailleurs
	 */
	addButton(
		text: string,
		onClick: () => void,
		className?: string,
		icon?: string,
	): HTMLButtonElement {
		const id = this.generateId(text);

		// Créer le bouton
		const button = this.element.createEl("button", {
			cls: `llm-action-button ${className || ""}`,
			text: this.config.showLabels ? text : "",
		});

		button.setAttribute("data-action", id);
		button.title = text; // Tooltip

		// Ajouter l'icône si fournie
		if (icon) {
			const iconSpan = button.createEl("span", {
				cls: "llm-action-icon",
			});
			setIcon(iconSpan, icon);

			// Si on affiche les labels, ajouter du texte après l'icône
			if (this.config.showLabels) {
				const labelSpan = button.createEl("span", {
					cls: "llm-action-label",
					text,
				});
			}
		}

		// Ajouter l'event listener
		button.addEventListener("click", onClick);

		// Stocker la référence
		this.buttons.set(id, {
			id,
			element: button,
			onClick,
			text,
			icon,
			className,
			enabled: true,
		});

		return button;
	}

	/**
	 * Ajoute un groupe de boutons
	 * @param groupName Nom du groupe (pour le CSS)
	 * @param buttons Array de { text, onClick, icon? }
	 */
	addButtonGroup(
		groupName: string,
		buttons: Array<{
			text: string;
			onClick: () => void;
			icon?: string;
			className?: string;
		}>,
	): void {
		const group = this.element.createEl("div", {
			cls: `llm-action-group llm-action-group--${groupName}`,
		});

		for (const btnConfig of buttons) {
			const button = group.createEl("button", {
				cls: "llm-action-button",
				text: this.config.showLabels ? btnConfig.text : "",
			});

			button.title = btnConfig.text;

			if (btnConfig.icon) {
				const iconSpan = button.createEl("span", {
					cls: "llm-action-icon",
				});
				setIcon(iconSpan, btnConfig.icon);
			}

			button.addEventListener("click", btnConfig.onClick);

			const id = `${groupName}-${this.generateId(btnConfig.text)}`;
			this.buttons.set(id, {
				id,
				element: button,
				onClick: btnConfig.onClick,
				text: btnConfig.text,
				icon: btnConfig.icon,
				className: btnConfig.className,
				enabled: true,
			});
		}
	}

	/**
	 * Ajoute un bouton avec un dropdown menu
	 */
	addDropdownButton(
		text: string,
		items: Array<{
			label: string;
			onClick: () => void;
			icon?: string;
		}>,
		icon?: string,
	): HTMLElement {
		const id = this.generateId(text);
		const container = this.element.createEl("div", {
			cls: "llm-action-dropdown",
		});

		// Bouton principal
		const button = container.createEl("button", {
			cls: "llm-action-button llm-dropdown-trigger",
			text: this.config.showLabels ? text : "",
		});

		button.setAttribute("data-action", id);
		button.title = text;

		if (icon) {
			const iconSpan = button.createEl("span", {
				cls: "llm-action-icon",
			});
			setIcon(iconSpan, icon);
		}

		// Menu
		const menu = container.createEl("div", {
			cls: "llm-dropdown-menu",
		});

		// Toggle du menu au click
		button.addEventListener("click", () => {
			menu.classList.toggle("visible");
		});

		// Fermer au click en dehors
		document.addEventListener("click", (e) => {
			if (!container.contains(e.target as Node)) {
				menu.classList.remove("visible");
			}
		});

		// Ajouter les items du menu
		for (const item of items) {
			const menuItem = menu.createEl("button", {
				cls: "llm-dropdown-item",
				text: item.label,
			});

			if (item.icon) {
				const iconSpan = menuItem.createEl("span", {
					cls: "llm-dropdown-icon",
				});
				setIcon(iconSpan, item.icon);
			}

			menuItem.addEventListener("click", () => {
				item.onClick();
				menu.classList.remove("visible");
			});
		}

		return container;
	}

	// ========================================
	// GÉRER LES BOUTONS
	// ========================================

	/**
	 * Active/désactive un bouton
	 */
	setButtonEnabled(actionId: string, enabled: boolean): void {
		const button = this.buttons.get(actionId);
		if (!button) return;

		button.element.disabled = !enabled;
		button.element.classList.toggle("disabled", !enabled);
		button.enabled = enabled;
	}

	/**
	 * Active tous les boutons
	 */
	enableAll(): void {
		this.buttons.forEach((button) => {
			button.element.disabled = false;
			button.element.classList.remove("disabled");
			button.enabled = true;
		});
	}

	/**
	 * Désactive tous les boutons
	 */
	disableAll(): void {
		this.buttons.forEach((button) => {
			button.element.disabled = true;
			button.element.classList.add("disabled");
			button.enabled = false;
		});
	}

	/**
	 * Change le texte d'un bouton
	 */
	setButtonText(actionId: string, newText: string): void {
		const button = this.buttons.get(actionId);
		if (!button) return;

		const labelSpan = button.element.querySelector(".llm-action-label");
		if (labelSpan) {
			labelSpan.textContent = newText;
		} else {
			button.element.textContent = newText;
		}

		button.element.title = newText;
		button.text = newText;
	}

	/**
	 * Change l'icône d'un bouton
	 */
	setButtonIcon(actionId: string, newIcon: string): void {
		const button = this.buttons.get(actionId);
		if (!button) return;

		const iconSpan = button.element.querySelector(".llm-action-icon");
		if (iconSpan) {
			iconSpan.empty();
			setIcon(iconSpan as HTMLElement, newIcon);
		}

		button.icon = newIcon;
	}

	/**
	 * Affiche un état de chargement sur un bouton
	 */
	setButtonLoading(actionId: string, isLoading: boolean): void {
		const button = this.buttons.get(actionId);
		if (!button) return;

		if (isLoading) {
			button.element.classList.add("loading");
			button.element.disabled = true;
		} else {
			button.element.classList.remove("loading");
			button.element.disabled = false;
		}
	}

	/**
	 * Change la couleur/style d'un bouton
	 */
	setButtonVariant(
		actionId: string,
		variant: "default" | "primary" | "danger" | "success",
	): void {
		const button = this.buttons.get(actionId);
		if (!button) return;

		button.element.classList.remove(
			"variant-default",
			"variant-primary",
			"variant-danger",
			"variant-success",
		);
		button.element.classList.add(`variant-${variant}`);
	}

	/**
	 * Supprime un bouton
	 */
	removeButton(actionId: string): void {
		const button = this.buttons.get(actionId);
		if (!button) return;

		button.element.remove();
		this.buttons.delete(actionId);
	}

	/**
	 * Supprime tous les boutons
	 */
	clearButtons(): void {
		this.buttons.forEach((button) => {
			button.element.remove();
		});
		this.buttons.clear();
	}

	// ========================================
	// UTILITIES
	// ========================================

	/**
	 * Génère un ID unique basé sur le texte
	 */
	private generateId(text: string): string {
		return text
			.toLowerCase()
			.replace(/\s+/g, "-")
			.replace(/[^a-z0-9-]/g, "");
	}

	/**
	 * Retourne l'élément DOM
	 */
	getElement(): HTMLElement {
		return this.element;
	}

	/**
	 * Retourne un bouton par son ID
	 */
	getButton(actionId: string): HTMLButtonElement | undefined {
		return this.buttons.get(actionId)?.element;
	}

	/**
	 * Retourne tous les boutons
	 */
	getAllButtons(): HTMLButtonElement[] {
		return Array.from(this.buttons.values()).map((b) => b.element);
	}

	/**
	 * Retourne le nombre de boutons
	 */
	getButtonCount(): number {
		return this.buttons.size;
	}

	/**
	 * Change l'orientation des boutons
	 */
	setOrientation(orientation: "horizontal" | "vertical"): void {
		this.element.classList.remove(
			"llm-chat-actions--horizontal",
			"llm-chat-actions--vertical",
		);
		this.element.classList.add(`llm-chat-actions--${orientation}`);
		this.config.orientation = orientation;
	}

	/**
	 * Toggle affichage des labels
	 */
	setShowLabels(show: boolean): void {
		this.element.setAttribute("data-show-labels", String(show));
		this.config.showLabels = show;
	}

	/**
	 * Nettoie le composant
	 */
	destroy(): void {
		this.buttons.forEach((button) => {
			button.element.remove();
		});
		this.buttons.clear();
		this.element.empty();
	}
}
