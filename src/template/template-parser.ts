import type { CharacterDefinition } from "sframe-character-sdk/character-schema"
import type { Shape } from "./vector-art"
import { relative, required, numeric } from "./attributes"
import { palette, geometry } from "./vector-art"
export async function loadFilmTemplate(read: (path: string) => Promise<string>, path: string) {
  const bones: CharacterDefinition["bones"] = []
  const parts: CharacterDefinition["parts"] = []
  const anchors: CharacterDefinition["anchors"] = []
  const shapes: Shape[] = []
  const ids = new Set<string>()

  async function parse(file: string, stack: string[], parent?: string, prefix = "") {
    if (stack.includes(file) || stack.length >= 32) throw Error("Cyclic or deep template " + file)
    try {
      const html = await read(file)
      if (/<!doctype|<\/?(?:html|head|body|script|style|link)\b/i.test(html))
        throw Error("Expected a template fragment")
      const container = document.createElement("template")
      container.innerHTML = html.trim()
      const template = container.content.firstElementChild
      if (
        !(template instanceof HTMLTemplateElement) ||
        container.content.childNodes.length !== 1 ||
        template.dataset.filmApi !== "1"
      )
        throw Error("Expected one template with data-film-api=1")
      const content = template.content.cloneNode(true) as DocumentFragment
      const svg = content.firstElementChild
      if (content.childElementCount !== 1 || svg?.localName !== "svg") throw Error("Expected one SVG")
      const id = required(template, "data-film-object")
      const label = required(template, "data-film-label")
      const kind = required(template, "data-film-kind")
      if (
        !/^[A-Za-z][\w-]*$/.test(id) ||
        !["character", "prop", "part", "environment", "group"].includes(kind)
      )
        throw Error("Invalid object " + id)
      if (parent && kind !== "part") throw Error("Expected part at " + parent)
      const style = template.dataset.filmStyle
      const colors = palette(style ? await read(relative(file, style)) : "")
      function unique(raw: string) {
        const key = prefix + raw
        if (!/^[a-zA-Z][\w-]*$/.test(key) || ids.has(key)) throw Error("Invalid or duplicate ID " + key)
        ids.add(key)
        return key
      }
      async function visit(group: Element, parentId?: string) {
        for (const el of group.children) {
          if (el.localName !== "g") {
            if (el.children.length) throw Error("Shape cannot contain elements")
            const node = geometry(el, colors, unique(required(el, "id")), parentId)
            shapes.push({ node, source: { file, key: required(el, "id") }, variant: el.getAttribute("data-variant") })
            continue
          }
          const x = numeric(el, "data-x", 0),
            y = numeric(el, "data-y", 0)
          if (el.hasAttribute("data-film-anchor")) {
            if (!parentId || el.children.length) throw Error("Invalid anchor")
            anchors.push({ id: prefix + required(el, "data-film-anchor"), boneId: parentId, local: [x, y] })
            continue
          }
          const part = unique(required(el, "data-film-object"))
          bones.push({
            id: part,
            parentId,
            x,
            y,
            zIndex: numeric(el, "data-z", 0),
            rotation: numeric(el, "data-rotation", 0),
          })
          parts.push({
            id: part,
            parentId,
            name: required(el, "data-film-label"),
            roles: [part],
            selectable: el.getAttribute("data-film-selectable") !== "false",
          })
          const src = el.getAttribute("data-film-src")
          if (src !== null) {
            if (el.children.length) throw Error("External part must be empty")
            await parse(relative(file, src), [...stack, file], part, part + "_")
          } else await visit(el, part)
        }
      }
      await visit(svg, parent)
      return { id, label, kind }
    } catch (error) {
      throw Error(file + ": " + String(error))
    }
  }
  const descriptor = await parse(relative("", path), [])
  return { ...descriptor, bones, parts, anchors, shapes }
}

export type Template = Awaited<ReturnType<typeof loadFilmTemplate>>
