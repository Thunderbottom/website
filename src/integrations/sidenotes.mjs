// Keep Markdown's numbered links and backlinks, but move each definition out
// of the endnote list and next to the block where it is first cited.
const element = (tagName, properties, children) => ({
  type: "element",
  tagName,
  properties,
  children,
});

function* elements(node) {
  if (node.type === "element") yield node;
  for (const child of node.children ?? []) yield* elements(child);
}

export const sidenotes = {
  name: "sidenotes",
  after(root, ctx) {
    const path = ctx.fileURL?.pathname.match(
      /\/src\/content\/(blog|notes)\/(.+)\.mdx?$/,
    );
    if (!path) return;

    const section = root.children.find(
      (node) => node.properties?.dataFootnotes,
    );
    const list = section?.children.find((node) => node.tagName === "ol");
    if (!list) return;

    // Several notes can be rendered together on the notes index.
    const prefix = `${path[1]}-${path[2].replace(/[^a-z0-9/-]/gi, "-").replaceAll("/", "--")}-`;
    const definitions = new Map(
      list.children
        .filter((node) => node.tagName === "li")
        .map((node) => [`#${node.properties.id}`, node]),
    );
    const placed = new Set();
    const fragment = (href) => `#${prefix}${href.slice(1)}`;

    // Keep a conventional footnote section if its notes cite one another;
    // there is no unambiguous reading block to attach those definitions to.
    if (
      [...elements(section)].some((node) => node.properties.dataFootnoteRef)
    ) {
      const nodes = [...elements(root)];
      const label = section.children.find((node) => node.properties?.id)
        ?.properties.id;
      const ids = new Set([
        label,
        ...Array.from(definitions.keys(), (href) => href.slice(1)),
      ]);
      for (const node of nodes) {
        if (node.properties.dataFootnoteRef) ids.add(node.properties.id);
      }
      for (const node of nodes) {
        const { id, href, dataFootnoteRef, ariaDescribedBy } = node.properties;
        if (ids.has(id)) ctx.setProperty(node, "id", `${prefix}${id}`);
        if (
          typeof href === "string" &&
          href.startsWith("#") &&
          ids.has(href.slice(1))
        ) {
          ctx.setProperty(node, "href", fragment(href));
        }
        if (dataFootnoteRef && Array.isArray(ariaDescribedBy)) {
          ctx.setProperty(
            node,
            "ariaDescribedBy",
            ariaDescribedBy.map((value) =>
              ids.has(value) ? `${prefix}${value}` : value,
            ),
          );
        }
      }
      return;
    }

    for (const block of root.children) {
      if (block === section) continue;
      const notes = [];
      for (const link of elements(block)) {
        if (!link.properties.dataFootnoteRef) continue;
        const { id, href } = link.properties;
        const note = definitions.get(href);
        if (!note) continue;
        const number = ctx.textContent(link);
        ctx.setField(link, "properties", {
          ...link.properties,
          className: ["sidenote-ref"],
          id: `${prefix}${id}`,
          href: fragment(href),
          ariaDescribedBy: undefined,
          ariaLabel: `Note ${number}`,
        });

        if (placed.has(href)) continue;
        placed.add(href);
        const content = structuredClone(note.children);
        for (const child of content) {
          for (const back of elements(child)) {
            if (!("dataFootnoteBackref" in back.properties)) continue;
            back.properties.href = fragment(back.properties.href);
          }
        }
        notes.push(
          element(
            "div",
            {
              className: ["sidenote"],
              id: `${prefix}${note.properties.id}`,
              role: "note",
              ariaLabel: `Note ${number}`,
              tabIndex: -1,
            },
            [
              element(
                "span",
                { className: ["sidenote-number"], ariaHidden: "true" },
                [{ type: "text", value: number }],
              ),
              element("div", { className: ["sidenote-body"] }, content),
            ],
          ),
        );
      }
      if (notes.length) {
        ctx.wrapNode(
          block,
          element("div", { className: ["sidenote-row"] }, [
            element("div", { className: ["sidenote-group"] }, notes),
          ]),
        );
      }
    }

    // Leave native endnotes intact for documents without a placeable reference.
    // This also preserves unusual definitions only referenced by other notes.
    if (placed.size === definitions.size) ctx.removeNode(section);
    else for (const href of placed) ctx.removeNode(definitions.get(href));
  },
};
