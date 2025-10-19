/**
 * Configuration du frontmatter YAML pour les notes
 * Permet de personnaliser le comportement de l'IA par note
 */

export interface FrontmatterConfig {
	/**
	 * Active/désactive l'IA pour cette note
	 * @default true
	 * @example
	 * ---
	 * ai_context: false
	 * ---
	 */
	ai_context?: boolean;

	/**
	 * Définit la priorité entre le contexte local et global
	 * - "local_first" : charge d'abord le contexte local, puis global
	 * - "global_first" : charge d'abord le contexte global, puis local (par défaut)
	 * @default "global_first"
	 * @example
	 * ---
	 * context_priority: local_first
	 * ---
	 */
	context_priority?: "local_first" | "global_first";

	/**
	 * Active/désactive la mémoire long terme pour cette note
	 * Si activée, cherche un fichier "notename.memory.md"
	 * @default true
	 * @example
	 * ---
	 * long_term_memory: false
	 * ---
	 */
	long_term_memory?: boolean;

	/**
	 * Rôle/persona personnalisé pour l'IA
	 * Remplace le prompt système par défaut
	 * @example
	 * ---
	 * ai_role: "You are a technical writing expert"
	 * ---
	 */
	ai_role?: string;

	/**
	 * Modèle LLM spécifique pour cette note
	 * Sinon utilise le modèle par défaut des settings
	 * @example
	 * ---
	 * ai_model: "mistral"
	 * ---
	 */
	ai_model?: string;

	/**
	 * Langue pour les réponses de l'IA
	 * @default "fr"
	 * @example
	 * ---
	 * ai_language: "en"
	 * ---
	 */
	ai_language?: "fr" | "en" | "es" | "de";

	/**
	 * Température (créativité) de l'IA
	 * 0 = déterministe, 1 = créatif
	 * @default 0.7
	 * @example
	 * ---
	 * ai_temperature: 0.5
	 * ---
	 */
	ai_temperature?: number;

	/**
	 * Tags pour catégoriser la note
	 * Utiles pour filtrer/organiser
	 * @example
	 * ---
	 * ai_tags:
	 *   - technical
	 *   - important
	 * ---
	 */
	ai_tags?: string[];

	/**
	 * Contextes supplémentaires à inclure
	 * Chemins vers des fichiers spécifiques
	 * @example
	 * ---
	 * ai_extra_context:
	 *   - "folder/reference.md"
	 *   - "guidelines.md"
	 * ---
	 */
	ai_extra_context?: string[];

	/**
	 * Instrutions personnalisées pour cette note
	 * Ajoutées au prompt système
	 * @example
	 * ---
	 * ai_instructions: "Always format code with Prettier"
	 * ---
	 */
	ai_instructions?: string;

	/**
	 * Historique de conversation à charger
	 * Référence à un fichier .conversation.json
	 * @example
	 * ---
	 * ai_conversation_history: "previous-chat"
	 * ---
	 */
	ai_conversation_history?: string;

	/**
	 * Sauvegarder automatiquement la conversation
	 * @default false
	 * @example
	 * ---
	 * ai_save_conversation: true
	 * ---
	 */
	ai_save_conversation?: boolean;

	/**
	 * Limite de tokens pour les réponses
	 * @default 2048
	 * @example
	 * ---
	 * ai_max_tokens: 4096
	 * ---
	 */
	ai_max_tokens?: number;

	/**
	 * Afficher les logs de debug en console
	 * @default false
	 * @example
	 * ---
	 * ai_debug: true
	 * ---
	 */
	ai_debug?: boolean;
}
