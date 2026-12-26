export function checkTree(
  items: readonly { id: string; parentId?: string }[],
  path: string,
  fail: (path: string, message: string) => void,
) {
  const byId = new Map(items.map((item) => [item.id, item]))
  if (byId.size !== items.length) fail(path, "Duplicate ID")
  const done = new Set<string>()
  for (const item of items) {
    const visiting = new Set<string>()
    let current = item
    while (!done.has(current.id)) {
      if (visiting.has(current.id)) {
        fail(path, "Parent cycle at " + current.id)
        break
      }
      visiting.add(current.id)
      if (!current.parentId) break
      const parent = byId.get(current.parentId)
      if (!parent) {
        fail(path, "Unknown parent " + current.parentId)
        break
      }
      current = parent
    }
    for (const id of visiting) done.add(id)
  }
}
