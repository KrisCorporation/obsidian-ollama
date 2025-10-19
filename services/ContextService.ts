// ========================================
// services/ContextService.ts
// ========================================

import { TFile, parseYaml } from "obsidian";
import type { FrontmatterConfig } from "../types";

interface ContextOptions {
	cacheResults?: boolean; // Cache les résultats pour éviter les lectures répétées
	maxContextSize?: number; // Limite de caractères pour le contexte
}

/**
 * Service responsable de la gestion des contextes
 * - Récupère les fichiers de contexte (global et local)
 * - Gère la mémoire long terme
 * - Parse le frontmatter YAML
 * - Construit le prompt système
 */
export class ContextService {
	private app: any;
	private options: Required<ContextOptions>;
	private cache: Map<string, { data: string; timestamp: number }> = new Map();

	constructor(app: any, options: ContextOptions = {}) {
		this.app = app;
		this.options = {
			cacheResults: options.cacheResults ?? true,
			maxContextSize: options.maxContextSize ?? 50000,
		};
	}

	/**
	 * Récupère le contexte global depuis fullcontext.md
	 */
	async getFullContext(): Promise<string> {
		const cacheKey = "fullcontext";

		// Vérifier le cache
		if (this.shouldUseCache(cacheKey)) {
			return this.cache.get(cacheKey)?.data ?? "";
		}

		try {
			const file = this.app.vault.getAbstractFileByPath("fullcontext.md");
			if (file && file instanceof TFile) {
				const content = await this.app.vault.read(file);
				this.setCacheEntry(cacheKey, content);
				return content;
			}
		} catch (error) {
			console.error(
				"Erreur lors de la lecture de fullcontext.md:",
				error,
			);
		}

		return "";
	}

	/**
	 * Récupère le contexte local (context.md le plus proche)
	 * Remonte l'arborescence depuis le dossier de la note active
	 */
	async getLocalContext(): Promise<string> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) return "";

		const cacheKey = `local-context-${activeFile.path}`;

		// Vérifier le cache
		if (this.shouldUseCache(cacheKey)) {
			return this.cache.get(cacheKey)?.data ?? "";
		}

		try {
			// Partir du dossier de la note et remonter jusqu'à la racine
			let pathParts = activeFile.path.split("/");
			pathParts.pop(); // Enlever le nom du fichier

			while (pathParts.length > 0) {
				const folderPath = pathParts.join("/");
				const contextPath = folderPath
					? `${folderPath}/context.md`
					: "context.md";

				const file = this.app.vault.getAbstractFileByPath(contextPath);
				if (file && file instanceof TFile) {
					const content = await this.app.vault.read(file);
					this.setCacheEntry(cacheKey, content);
					return content;
				}

				pathParts.pop(); // Remonter d'un niveau
			}
		} catch (error) {
			console.error(
				"Erreur lors de la lecture du contexte local:",
				error,
			);
		}

		return "";
	}

	/**
	 * Récupère la mémoire long terme associée à la note active
	 * Cherche un fichier "notename.memory.md"
	 */
	async getNoteMemory(): Promise<string> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) return "";

		const cacheKey = `memory-${activeFile.path}`;

		// Vérifier le cache
		if (this.shouldUseCache(cacheKey)) {
			return this.cache.get(cacheKey)?.data ?? "";
		}

		try {
			const memoryPath = activeFile.path.replace(/\.md$/, ".memory.md");
			const file = this.app.vault.getAbstractFileByPath(memoryPath);
			if (file && file instanceof TFile) {
				const content = await this.app.vault.read(file);
				this.setCacheEntry(cacheKey, content);
				return content;
			}
		} catch (error) {
			console.error("Erreur lors de la lecture de la mémoire:", error);
		}

		return "";
	}

	/**
	 * Récupère le contenu entier de la note active
	 */
	async getActiveNoteContent(): Promise<string> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) return "";

		try {
			return await this.app.vault.read(activeFile);
		} catch (error) {
			console.error(
				"Erreur lors de la lecture de la note active:",
				error,
			);
			return "";
		}
	}

	/**
	 * Parse le frontmatter YAML de la note active
	 */
	async getNoteFrontmatter(): Promise<FrontmatterConfig> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) return {};

		try {
			const content = await this.app.vault.read(activeFile);
			const match = content.match(/^---\n([\s\S]*?)\n---/);

			if (match) {
				try {
					return parseYaml(match[1]) as FrontmatterConfig;
				} catch (parseError) {
					console.error("Erreur lors du parsing YAML:", parseError);
					return {};
				}
			}
		} catch (error) {
			console.error("Erreur lors de la lecture du frontmatter:", error);
		}

		return {};
	}

	/**
	 * Construit le prompt système en combinant tous les contextes
	 * selon la priorité définie dans le frontmatter
	 */
	async buildSystemPrompt(): Promise<string> {
		const systemParts: string[] = [];
		const frontmatter = await this.getNoteFrontmatter();

		// Vérifier si l'IA est désactivée pour cette note
		if (frontmatter.ai_context === false) {
			throw new Error("L'IA est désactivée pour cette note.");
		}

		// Ajouter les contextes selon la priorité
		if (frontmatter.context_priority === "local_first") {
			// Priorité local → global
			const localContext = await this.getLocalContext();
			if (localContext) {
				systemParts.push(
					this.truncateContext(localContext, "Contexte local"),
				);
			}

			const fullContext = await this.getFullContext();
			if (fullContext) {
				systemParts.push(
					this.truncateContext(fullContext, "Contexte global"),
				);
			}
		} else {
			// Priorité global → local (par défaut)
			const fullContext = await this.getFullContext();
			if (fullContext) {
				systemParts.push(
					this.truncateContext(fullContext, "Contexte global"),
				);
			}

			const localContext = await this.getLocalContext();
			if (localContext) {
				systemParts.push(
					this.truncateContext(localContext, "Contexte local"),
				);
			}
		}

		// Ajouter la mémoire si activée
		if (frontmatter.long_term_memory !== false) {
			const noteMemory = await this.getNoteMemory();
			if (noteMemory) {
				systemParts.push(
					this.truncateContext(noteMemory, "Mémoire de la note"),
				);
			}
		}

		// Ajouter le contenu de la note
		const noteContent = await this.getActiveNoteContent();
		if (noteContent) {
			systemParts.push(
				this.truncateContext(noteContent, "Contenu de la note"),
			);
		}

		// Combiner tous les contextes avec le prompt final
		const finalPrompt =
			systemParts.join("\n\n") + "\n\nRéponds de façon utile et concise.";

		return finalPrompt;
	}

	/**
	 * Tronque un contexte et l'enveloppe avec un label
	 */
	private truncateContext(context: string, label: string): string {
		const maxSize = Math.floor(this.options.maxContextSize! / 3); // Partager entre les contextes

		if (context.length > maxSize) {
			return `${label}:\n${context.substring(0, maxSize)}...\n[contenu tronqué]`;
		}

		return `${label}:\n${context}`;
	}

	/**
	 * Invalide le cache
	 */
	clearCache(): void {
		this.cache.clear();
	}

	/**
	 * Invalide une entrée spécifique du cache
	 */
	clearCacheEntry(key: string): void {
		this.cache.delete(key);
	}

	/**
	 * Vérifie si une entrée du cache est valide (pas expirée)
	 * @param key Clé du cache
	 * @param maxAge Age max en millisecondes (par défaut 5 minutes)
	 */
	private shouldUseCache(
		key: string,
		maxAge: number = 5 * 60 * 1000,
	): boolean {
		if (!this.options.cacheResults) return false;

		const entry = this.cache.get(key);
		if (!entry) return false;

		const age = Date.now() - entry.timestamp;
		return age < maxAge;
	}

	/**
	 * Ajoute une entrée au cache
	 */
	private setCacheEntry(key: string, data: string): void {
		if (this.options.cacheResults) {
			this.cache.set(key, {
				data,
				timestamp: Date.now(),
			});
		}
	}

	/**
	 * Exporte les statistiques de cache (utile pour debug)
	 */
	getCacheStats(): {
		size: number;
		entries: string[];
	} {
		return {
			size: this.cache.size,
			entries: Array.from(this.cache.keys()),
		};
	}

	/**
	 * Retourne des infos sur les contextes actuels
	 */
	async getContextInfo(): Promise<{
		hasFullContext: boolean;
		hasLocalContext: boolean;
		hasMemory: boolean;
		frontmatter: FrontmatterConfig;
	}> {
		const fullContext = await this.getFullContext();
		const localContext = await this.getLocalContext();
		const memory = await this.getNoteMemory();
		const frontmatter = await this.getNoteFrontmatter();

		return {
			hasFullContext: fullContext.length > 0,
			hasLocalContext: localContext.length > 0,
			hasMemory: memory.length > 0,
			frontmatter,
		};
	}
}
