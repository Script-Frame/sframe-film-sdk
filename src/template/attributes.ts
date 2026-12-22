export function required(element: Element, name: string) {
  const value = element.getAttribute(name)?.trim()
  if (!value) throw Error(element.localName + " requires " + name)
  return value
}

export function numeric(element: Element, name: string, initial?: number) {
  if (!element.hasAttribute(name) && initial !== undefined) return initial
  const value = Number(required(element, name))
  if (!Number.isFinite(value)) throw Error("Invalid number " + name)
  return value
}

export function relative(file: string, path: string) {
  if (!/^(?:\.\/)?[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(html|css)$/.test(path))
    throw Error("Invalid template path " + path)
  return file.slice(0, file.lastIndexOf("/") + 1) + path.replace(/^\.\//, "")
}

// A small declarative CSS subset. Never attach author styles to the host document.
