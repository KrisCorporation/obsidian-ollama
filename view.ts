import { ItemView, WorkspaceLeaf, Editor, Notice, MarkdownView, TFile, MarkdownRenderChild, MarkdownRenderer } from "obsidian";
import { parseYaml } from "obsidian";

export const VIEW_TYPE_LLM_SUGGEST = "llm-suggestion-view";

export class SuggestionView extends ItemView {
	plugin: any;
	container: HTMLElement;
	chatHistory: Array<{ role: "user" | "assistant", content: string }> = [];
	// pendingAssistantIndex: number;
	private pendingAssistantIndex: number | null = null;
	currentNote: TFile;
	notePathDisplay: HTMLDivElement;

	constructor(leaf: WorkspaceLeaf, plugin: any) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType() {
		return VIEW_TYPE_LLM_SUGGEST;
	}

	getDisplayText() {
		return "Assistant LLM"
	}

	async onOpen() {

		const { contentEl } = this;
		contentEl.empty();

		contentEl.createEl("h2", { text: "Assistant LLM (Chat)" });

		const activeFile = this.app.workspace.getActiveFile();
		const currentFilePath = activeFile?.path;

		this.notePathDisplay = contentEl.createEl("div", {
			text: this.app.workspace.getActiveFile()?.path ?? "Aucune note active."
		});


		const chatHistoryDiv = contentEl.createEl("div", { cls: "llm-chat-history" });

		const inputWrapper = contentEl.createEl("div", { cls: "llm-chat-input-wrapper" });


		const input = inputWrapper.createEl("textarea");
		input.rows = 2;
		input.placeholder = "Pose une question ou donne une instruction à l'IA…";
		input.style.flex = "1";

		const sendBtn = inputWrapper.createEl("button", { text: "Envoyer" });

		const contextButton = createEl("button", {
  text: "📎 Utiliser la note active",
  cls: "llm-use-note-button"
});
contentEl.appendChild(contextButton);
		contextButton.onclick = async () => {
			const noteContent = await this.getActiveNoteContent();
			if (noteContent) {
				input.value = noteContent;
				new Notice("Contenu de la note inséré dans le champ de saisie.");
			} else {
				new Notice("Aucun contenu trouvé dans la note active.");
			}
		};



		const renderHistory = async () => {
			chatHistoryDiv.empty();

			for (const msg of this.chatHistory) {
				const msgDiv = chatHistoryDiv.createDiv({ cls: `chat-message ${msg.role}` });

				const rendered = document.createElement("div");

				await MarkdownRenderer.renderMarkdown(
					msg.content,
					rendered,
					this.app.workspace.getActiveFile()?.path ?? "",
					this
				);

				msgDiv.appendChild(rendered);
			}

			chatHistoryDiv.scrollTop = chatHistoryDiv.scrollHeight;
		};

				contextButton.onclick = async () => {
			const file = this.app.workspace.getActiveFile();
			if (!file) {
				new Notice("Aucune note active");
				return;
			}

			this.currentNote = file;
			this.chatHistory = [];
			await renderHistory();
			new Notice(`Note active : ${file.name}`);
			this.notePathDisplay.setText(`Note active : ${file.path}`);

			};


		const sendMessage = async () => {
			const userMsg = input.value.trim();
			if (!userMsg) return;

			// Ajoute le message utilisateur
			this.chatHistory.push({ role: "user", content: userMsg });
			input.value = "";
			await renderHistory();

			// Message temporaire IA
			this.chatHistory.push({ role: "assistant", content: "⏳ L'IA réfléchit..." });
			this.pendingAssistantIndex = this.chatHistory.length - 1;
			await renderHistory();

			// Prépare le prompt système
			const systemParts: string[] = [];
			const frontmatter = await this.getNoteFrontmatter();

			if (frontmatter.ai_context === false) {
				this.chatHistory[this.pendingAssistantIndex] = {
					role: "assistant",
					content: "L’IA est désactivée pour cette note."
				};
				this.pendingAssistantIndex = null;
				await renderHistory();
				return;
			}

			// Contexte
			if (frontmatter.context_priority === "local_first") {
				const localContext = await this.getLocalContext();
				if (localContext) systemParts.push(`Contexte local :\n${localContext}`);
				const fullContext = await this.getFullContext();
				if (fullContext) systemParts.push(`Contexte global :\n${fullContext}`);
			} else {
				const fullContext = await this.getFullContext();
				if (fullContext) systemParts.push(`Contexte global :\n${fullContext}`);
				const localContext = await this.getLocalContext();
				if (localContext) systemParts.push(`Contexte local :\n${localContext}`);
			}

			if (frontmatter.long_term_memory !== false) {
				const noteMemory = await this.getNoteMemory();
				if (noteMemory) systemParts.push(`Mémoire de la note :\n${noteMemory}`);
			}

			const noteContent = await this.getActiveNoteContent();
			if (noteContent) systemParts.push(`Contenu de la note :\n${noteContent}`);

			const systemPrompt = systemParts.join("\n\n") + "\n\nRéponds de façon utile et concise.";

			// Crée les messages pour Ollama
			const messages = [
				{ role: "system", content: systemPrompt },
				...this.chatHistory.slice(0, this.pendingAssistantIndex!) // n'inclut pas le ⏳
			];

			const res = await fetch("http://localhost:11434/api/chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					model: "gemma3:1b",
					messages,
					stream: true
				}),
			});

			if (!res.body) {
				this.chatHistory[this.pendingAssistantIndex!] = {
					role: "assistant",
					content: "❌ Erreur réseau"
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
						const token = json.message?.content ?? json.response ?? "";
						if (token && this.pendingAssistantIndex !== null) {
							fullText += token;
							this.chatHistory[this.pendingAssistantIndex] = {
								role: "assistant",
								content: fullText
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

		// const sendMessage = async () => {
		//     const userMsg = input.value.trim();
		//     if (!userMsg) return;
		//     this.chatHistory.push({ role: "user", content: userMsg });
		//     renderHistory();
		//     input.value = "";

		//     // Ajoute le message temporaire pour l'UI seulement
		//     this.chatHistory.push({ role: "assistant", content: "⏳ L'IA réfléchit..." });
		//     this.pendingAssistantIndex = this.chatHistory.length - 1;
		// 	renderHistory();

		//     // Prépare le tableau messages pour Ollama SANS le message temporaire
		//     const systemParts: string[] = [];
		//     const frontmatter = await this.getNoteFrontmatter();

		//     if (frontmatter.ai_context === false) {
		//         this.chatHistory[this.chatHistory.length - 1] = { role: "assistant", content: "L’IA est désactivée pour cette note." };
		//         renderHistory();
		//         return;
		//     }

		//     // Priorité de contexte
		//     if (frontmatter.context_priority === "local_first") {
		//         const localContext = await this.getLocalContext();
		//         if (localContext) systemParts.push(`Contexte local :\n${localContext}`);
		//         const fullContext = await this.getFullContext();
		//         if (fullContext) systemParts.push(`Contexte global :\n${fullContext}`);
		//     } else {
		//         const fullContext = await this.getFullContext();
		//         if (fullContext) systemParts.push(`Contexte global :\n${fullContext}`);
		//         const localContext = await this.getLocalContext();
		//         if (localContext) systemParts.push(`Contexte local :\n${localContext}`);
		//     }
		//     if (frontmatter.long_term_memory !== false) {
		//         const noteMemory = await this.getNoteMemory();
		//         if (noteMemory) systemParts.push(`Mémoire de la note :\n${noteMemory}`);
		//     }
		//     const noteContent = await this.getActiveNoteContent();
		//     if (noteContent) systemParts.push(`Contenu de la note :\n${noteContent}`);

		//     const systemPrompt = systemParts.join("\n\n") + "\n\nRéponds de façon utile et concise.";

		//     // On retire le dernier message (temporaire) pour l'envoi à Ollama
		//     const messages = [
		//         { role: "system", content: systemPrompt },
		//         ...this.chatHistory.slice(0, -1) // retire le dernier assistant
		//     ];

		// 	const wholeJson = JSON.stringify({
		//             model: "gemma3:1b",
		//             messages,
		//             stream: false,
		//         })

		// 	console.log(wholeJson)	
		//     // Appel Ollama
		//     const res = await fetch("http://localhost:11434/api/chat", {
		//         method: "POST",
		//         headers: { "Content-Type": "application/json" },
		//         body: JSON.stringify({
		//             model: "gemma3:1b",
		//             messages,
		//             stream: true, // active le streaming
		//         }),
		//     });

		//     if (!res.body) {
		//         this.chatHistory[this.chatHistory.length - 1] = { role: "assistant", content: "❌ Erreur réseau" };
		//         renderHistory();
		//         return;
		//     }

		//     const reader = res.body.getReader();
		//     let fullText = "";
		//     let decoder = new TextDecoder();

		//     while (true) {
		//         const { done, value } = await reader.read();
		//         if (done) break;
		//         const chunk = decoder.decode(value, { stream: true });
		//         // Chaque chunk peut contenir plusieurs lignes JSON
		//         for (const line of chunk.split("\n")) {
		//             if (!line.trim()) continue;
		//             try {
		//                 const json = JSON.parse(line);
		//                 const token = json.message?.content ?? json.response ?? "";
		//                 if (token) {
		//                     fullText += token;
		//                     this.chatHistory[this.chatHistory.length - 1] = { role: "assistant", content: fullText };
		//                     renderHistory();
		//                 }
		//             } catch (e) {
		//                 // ignore les lignes incomplètes
		//             }
		//         }
		//     }
		// };

		sendBtn.onclick = sendMessage;
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter" && !e.shiftKey) {
				e.preventDefault();
				sendMessage();
			}
		});

		const resetBtn = contentEl.createEl("button", { text: "🔄 Réinitialiser la conversation" });
		resetBtn.onclick = () => {
			this.chatHistory = [];
			renderHistory();
		};


		// Optionnel : bouton pour appliquer la dernière suggestion à la sélection
		const applyBtn = contentEl.createEl("button", { text: "Remplacer la sélection par la dernière réponse" });
		applyBtn.onclick = () => {
			// // Utilise la méthode recommandée pour récupérer l'éditeur Markdown actif
			// const mdView = this.app.workspace.getActiveViewOfType(MarkdownView);
			// // const editor = mdView && mdView.editor ? mdView.editor : null;
			// // const editor = this.app.workspace.activeEditor?.editor
			// const editor = mdView?.editor;
			const mdView = this.app.workspace.getLeavesOfType("markdown")
				.map(leaf => leaf.view as MarkdownView)
				.find(view => view.file?.path === this.app.workspace.getActiveFile()?.path);
			const editor = mdView?.editor;

			console.log(
				"Editor:", editor, "Active View:", mdView
			)
			// Vérifie si l'éditeur est actif
			if (!editor) {
				new Notice("Aucun éditeur Markdown actif.");
				return;
			}
			const lastAssistantMsg = [...this.chatHistory].reverse().find(m => m.role === "assistant");
			if (lastAssistantMsg) {
				editor.replaceSelection(lastAssistantMsg.content);
				new Notice("Texte remplacé ✅");
			}
		};

		renderHistory();
	}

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
			const contextPath = folderPath ? `${folderPath}/context.md` : "context.md";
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
