import { App, MarkdownView, Notice } from "obsidian";
import { diffLines } from "diff";
import { Decoration, EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { StateEffect } from "@codemirror/state";

export async function showVisualDiffWithActions(app: App, modified: string) {
	const view = app.workspace.getActiveViewOfType(MarkdownView);
	if (!view) return new Notice("Aucune note active");

	const editor = view.editor;
	const original = editor.getValue();
	const cm = (editor as any).cm as EditorView;

	const diffs = diffLines(original, modified);
	const decorations: { line: number; type: "added" | "removed" }[] = [];

	let lineNum = 0;
	for (const part of diffs) {
		const lines = part.value.split("\n");
		if (part.removed) {
			for (let i = 0; i < lines.length - 1; i++) {
				decorations.push({ line: lineNum + i, type: "removed" });
			}
		} else if (part.added) {
			for (let i = 0; i < lines.length - 1; i++) {
				decorations.push({ line: lineNum + i, type: "added" });
			}
		} else {
			lineNum += lines.length - 1;
		}
	}

	const plugin = ViewPlugin.fromClass(class {
		decorations;
		constructor(view: EditorView) {
			const lineCount = view.state.doc.lines;
			this.decorations = Decoration.set(
				decorations
					.filter(({ line }) => line >= 0 && line < lineCount) // <-- Ajout de la vérification
					.map(({ line, type }) => {
						const className = type === "added" ? "diff-added" : "diff-removed";
						const from = view.state.doc.line(line + 1)?.from;
						return Decoration.line({ class: className }).range(from);
					})
			);
		}
		update(_: ViewUpdate) {}
		destroy() {}
	}, {
		decorations: v => v.decorations,
	});


	cm.dispatch({
		effects: StateEffect.appendConfig.of([plugin]),
	});

	const container = document.createElement("div");
	container.className = "llm-diff-toolbar";

	const applyBtn = document.createElement("button");
	applyBtn.textContent = "✅ Appliquer";
	applyBtn.onclick = async () => {
		editor.setValue(modified);
		container.remove();
		new Notice("Modifications appliquées");
	};

	const cancelBtn = document.createElement("button");
	cancelBtn.textContent = "❌ Annuler";
	cancelBtn.onclick = () => {
		editor.setValue(original);
		container.remove();
		new Notice("Modifications annulées");
	};

	container.appendChild(applyBtn);
	container.appendChild(cancelBtn);

	const root = cm.dom.parentElement;
	root?.appendChild(container);
}
