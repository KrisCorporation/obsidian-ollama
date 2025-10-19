// ========================================
// services/OllamaService.ts
// ========================================

import type { Message, FrontmatterConfig } from "../types";

interface OllamaOptions {
	temperature?: number;
	top_p?: number;
	top_k?: number;
	num_predict?: number;
	repeat_penalty?: number;
	repeat_last_n?: number;
}

interface OllamaResponse {
	model: string;
	created_at: string;
	message: {
		role: string;
		content: string;
	};
	done: boolean;
	total_duration?: number;
	load_duration?: number;
	prompt_eval_count?: number;
	prompt_eval_duration?: number;
	eval_count?: number;
	eval_duration?: number;
}

/**
 * Service pour communiquer avec Ollama
 * Gère :
 * - Streaming des réponses
 * - Parsing des tokens
 * - Gestion des erreurs
 * - Configuration des paramètres
 */
export class OllamaService {
	private model: string;
	private baseUrl: string;
	private options: OllamaOptions;
	private isConnected: boolean = false;

	constructor(
		model: string,
		baseUrl: string = "http://localhost:11434",
		options: OllamaOptions = {},
	) {
		this.model = model;
		this.baseUrl = baseUrl;
		this.options = {
			temperature: options.temperature ?? 0.7,
			top_p: options.top_p ?? 0.9,
			top_k: options.top_k ?? 40,
			num_predict: options.num_predict ?? 2048,
			repeat_penalty: options.repeat_penalty ?? 1.1,
			repeat_last_n: options.repeat_last_n ?? 64,
		};
	}

	// ========================================
	// CONNECTION CHECK
	// ========================================

	/**
	 * Vérifie si Ollama est accessible
	 */
	async checkConnection(): Promise<boolean> {
		try {
			const response = await fetch(`${this.baseUrl}/api/tags`, {
				method: "GET",
			});

			if (response.ok) {
				this.isConnected = true;
				console.log("✅ Connexion à Ollama établie");
				return true;
			}
		} catch (error) {
			console.error("❌ Impossible de se connecter à Ollama:", error);
			this.isConnected = false;
		}

		return false;
	}

	/**
	 * Récupère la liste des modèles disponibles
	 */
	async getAvailableModels(): Promise<string[]> {
		try {
			const response = await fetch(`${this.baseUrl}/api/tags`);
			const data = await response.json();

			if (data.models && Array.isArray(data.models)) {
				return data.models.map((m: any) => m.name);
			}
		} catch (error) {
			console.error(
				"❌ Erreur lors de la récupération des modèles:",
				error,
			);
		}

		return [];
	}

	/**
	 * Vérifie si un modèle spécifique existe
	 */
	async modelExists(modelName: string): Promise<boolean> {
		const models = await this.getAvailableModels();
		return models.includes(modelName);
	}

	// ========================================
	// CHAT STREAMING - MAIN METHOD
	// ========================================

	/**
	 * Envoie un message à Ollama avec streaming
	 * @param messages Historique des messages
	 * @param systemPrompt Le prompt système
	 * @param frontmatter Configuration de la note (pour les paramètres personnalisés)
	 * @param onChunk Callback appelé à chaque token reçu
	 * @returns La réponse complète
	 */
	async chat(
		messages: Message[],
		systemPrompt: string,
		frontmatter: FrontmatterConfig,
		onChunk: (token: string) => void,
	): Promise<string> {
		// Vérifier la connexion
		if (!this.isConnected) {
			const connected = await this.checkConnection();
			if (!connected) {
				throw new Error(
					"Impossible de se connecter à Ollama. Assurez-vous qu'Ollama est lancé sur http://localhost:11434",
				);
			}
		}

		// Vérifier le modèle
		const model = frontmatter.ai_model || this.model;
		const modelOk = await this.modelExists(model);
		if (!modelOk) {
			throw new Error(
				`Le modèle '${model}' n'existe pas. Modèles disponibles : ${(await this.getAvailableModels()).join(", ")}`,
			);
		}

		// Construire les options
		const options = this.buildOptions(frontmatter);

		// Construire les messages pour l'API
		const apiMessages = [
			{ role: "system", content: systemPrompt },
			...messages,
		];

		// Log debug si demandé
		if (frontmatter.ai_debug) {
			console.log("🐛 OllamaService - Messages sent:", apiMessages);
			console.log("🐛 OllamaService - Options:", options);
		}

		// Faire la requête
		const response = await fetch(`${this.baseUrl}/api/chat`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				model,
				messages: apiMessages,
				stream: true,
				options,
			}),
		});

		if (!response.ok) {
			const error = await response.text();
			throw new Error(`Erreur Ollama (${response.status}): ${error}`);
		}

		if (!response.body) {
			throw new Error("Pas de réponse du serveur Ollama");
		}

		// Parser le stream
		return await this.parseStream(response.body, onChunk, frontmatter);
	}

	// ========================================
	// STREAM PARSING
	// ========================================

	/**
	 * Parse le stream de réponse d'Ollama
	 * @param body ReadableStream de la réponse
	 * @param onChunk Callback pour chaque token
	 * @param frontmatter Config pour les logs debug
	 */
	private async parseStream(
		body: ReadableStream<Uint8Array>,
		onChunk: (token: string) => void,
		frontmatter: FrontmatterConfig,
	): Promise<string> {
		const reader = body.getReader();
		const decoder = new TextDecoder();
		let fullText = "";
		let buffer = "";

		try {
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;

				// Décoder les bytes en texte
				const chunk = decoder.decode(value, { stream: true });
				buffer += chunk;

				// Traiter chaque ligne JSON
				const lines = buffer.split("\n");

				// Garder la dernière ligne incomplète dans le buffer
				buffer = lines.pop() || "";

				for (const line of lines) {
					if (!line.trim()) continue;

					try {
						const json: OllamaResponse = JSON.parse(line);

						// Extraire le token de la réponse
						if (json.message?.content) {
							const token = json.message.content;
							fullText += token;

							// Appeler le callback
							onChunk(token);

							// Log debug
							if (frontmatter.ai_debug) {
								console.log("🐛 Token reçu:", token);
							}
						}

						// Vérifier si c'est la dernière réponse
						if (json.done) {
							this.logStats(json, frontmatter);
						}
					} catch (parseError) {
						// Ignorer les erreurs de parsing JSON
						// C'est normal si la ligne n'est pas complète
						if (frontmatter.ai_debug) {
							console.warn("🐛 Erreur parsing JSON:", line);
						}
					}
				}
			}

			// Traiter ce qui reste dans le buffer
			if (buffer.trim()) {
				try {
					const json: OllamaResponse = JSON.parse(buffer);
					if (json.message?.content) {
						const token = json.message.content;
						fullText += token;
						onChunk(token);
					}
				} catch (parseError) {
					// Ignorer
				}
			}

			return fullText;
		} finally {
			reader.releaseLock();
		}
	}

	// ========================================
	// OPTIONS BUILDING
	// ========================================

	/**
	 * Construit les options Ollama à partir du frontmatter
	 */
	private buildOptions(frontmatter: FrontmatterConfig): OllamaOptions {
		return {
			temperature: frontmatter.ai_temperature ?? this.options.temperature,
			top_p: this.options.top_p,
			top_k: this.options.top_k,
			num_predict: frontmatter.ai_max_tokens ?? this.options.num_predict,
			repeat_penalty: this.options.repeat_penalty,
			repeat_last_n: this.options.repeat_last_n,
		};
	}

	/**
	 * Affiche les stats de réponse
	 */
	private logStats(
		response: OllamaResponse,
		frontmatter: FrontmatterConfig,
	): void {
		if (!frontmatter.ai_debug) return;

		console.group("📊 Ollama Stats");
		console.log("Modèle:", response.model);
		console.log("Tokens générés:", response.eval_count);
		console.log("Durée génération:", response.eval_duration);
		console.log("Tokens prompt:", response.prompt_eval_count);
		console.log("Durée prompt:", response.prompt_eval_duration);
		console.log("Durée totale:", response.total_duration);
		console.groupEnd();
	}

	// ========================================
	// CONFIGURATION
	// ========================================

	/**
	 * Change le modèle par défaut
	 */
	setModel(newModel: string): void {
		this.model = newModel;
		console.log(`✅ Modèle changé en : ${this.model}`);
	}

	/**
	 * Récupère le modèle actuel
	 */
	getModel(): string {
		return this.model;
	}

	/**
	 * Change la température par défaut
	 */
	setTemperature(temperature: number): void {
		if (temperature < 0 || temperature > 1) {
			throw new Error("La température doit être entre 0 et 1");
		}
		this.options.temperature = temperature;
	}

	/**
	 * Change le nombre max de tokens par défaut
	 */
	setMaxTokens(maxTokens: number): void {
		if (maxTokens <= 0) {
			throw new Error("Max tokens doit être > 0");
		}
		this.options.num_predict = maxTokens;
	}

	/**
	 * Change l'URL de base d'Ollama
	 */
	setBaseUrl(newUrl: string): void {
		this.baseUrl = newUrl;
		this.isConnected = false; // Force une vérification au prochain appel
		console.log(`✅ URL Ollama changée en : ${this.baseUrl}`);
	}

	/**
	 * Récupère les options actuelles
	 */
	getOptions(): OllamaOptions {
		return { ...this.options };
	}

	// ========================================
	// UTILITIES
	// ========================================

	/**
	 * Vérifie si une connexion est établie
	 */
	isConnectedToOllama(): boolean {
		return this.isConnected;
	}

	/**
	 * Estime le nombre de tokens dans un texte (approximation)
	 * Rule of thumb : 1 token ≈ 4 caractères
	 */
	estimateTokens(text: string): number {
		return Math.ceil(text.length / 4);
	}

	/**
	 * Formate les stats de la réponse pour l'affichage
	 */
	formatStats(response: OllamaResponse): string {
		const totalDurationMs = (response.total_duration || 0) / 1_000_000;
		const evalDurationMs = (response.eval_duration || 0) / 1_000_000;
		const evalCount = response.eval_count || 0;

		const tokensPerSecond =
			evalDurationMs > 0
				? (evalCount / (evalDurationMs / 1000)).toFixed(1)
				: "0";

		return (
			`⏱️ ${totalDurationMs.toFixed(2)}ms | ` +
			`🤖 ${evalCount} tokens | ` +
			`⚡ ${tokensPerSecond} tokens/s`
		);
	}

	/**
	 * Crée une instance avec les settings par défaut d'Obsidian
	 */
	static fromSettings(settings: any): OllamaService {
		return new OllamaService(
			settings.model || "mistral",
			settings.ollamaUrl || "http://localhost:11434",
			{
				temperature: settings.temperature ?? 0.7,
				num_predict: settings.maxTokens ?? 2048,
			},
		);
	}
}
