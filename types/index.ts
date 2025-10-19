export type { FrontmatterConfig } from "./Frontmatter";

export interface OllamaSettings {
	ollamaUrl: string;
	model: string;
}

export interface Message {
	role: "user" | "assistant";
	content: string;
}

export const DEFAULT_SETTINGS: OllamaSettings = {
	ollamaUrl: "http://localhost:11434",
	model: "gemma3:1b",
};
