import type { MountContext } from "sframe-sdk/contract"
import { relative, required } from "./attributes"
import { loadFilmTemplate } from "./template-parser"
type TemplateContext = Pick<MountContext, "assets" | "signal">
export function createTemplateLoader(root: HTMLElement, context: TemplateContext) {
  const files = new Map<string, Element>()
  for (const item of root.querySelectorAll("[data-film-resource]")) {
    const file = relative("", required(item, "data-clip-asset"))
    if (files.has(file)) throw Error("Duplicate resource " + file)
    files.set(file, item)
  }
  async function read(file: string) {
    context.signal.throwIfAborted()
    const item = files.get(file)
    if (!item) throw Error("Undeclared resource " + file)
    const text = item.getAttribute("data-film-text")
    if (text !== null) return text
    const response = await fetch(context.assets.url(file), { signal: context.signal, redirect: "error" })
    if (!response.ok) throw Error("Cannot read " + file)
    return response.text()
  }
  return (path: string) => loadFilmTemplate(read, path)
}
