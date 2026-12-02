/** Decoded after the tags are stripped, `&amp;` last so "&amp;lt;" reads "&lt;". */
const ENTITIES: [RegExp, string][] = [
  [/&lt;/g, "<"],
  [/&gt;/g, ">"],
  [/&quot;/g, '"'],
  [/&#39;/g, "'"],
  [/&nbsp;/g, " "],
  [/&amp;/g, "&"],
];
const plain = (value: unknown) =>
  typeof value === "string"
    ? ENTITIES.reduce((text, [entity, char]) => text.replace(entity, char), value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
    : "";

/**
 * What an Odoo button handed back instead of acting: a warning to show, or a window for a person
 * to fill in. Added to "Odoo did not move …" so staff see Odoo's reason. Empty when there is none.
 */
export function odooAnswerText(answer: unknown): string {
  if (!answer || typeof answer !== "object") return "";
  const action = answer as { type?: unknown; name?: unknown; res_model?: unknown; params?: { title?: unknown; message?: unknown } };
  const message = [plain(action.params?.title), plain(action.params?.message)].filter(Boolean).join(" — ");
  if (message) return ` Odoo said: ${message}`;
  if (action.type === "ir.actions.act_window" && plain(action.res_model)) {
    return ` Odoo opened “${plain(action.name) || plain(action.res_model)}” (${plain(action.res_model)}) instead, which needs a person in Odoo.`;
  }
  return "";
}
