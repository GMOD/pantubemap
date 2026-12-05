#### haplotubemap

Pangenome graph viewer. Runs in-browser — no server needed, nothing uploaded.

> **haplotubemap** is a fork of the excellent
> [sequenceTubeMap / IVG](https://github.com/vgteam/sequenceTubeMap) by the
> vgteam. Same core tube-map visualization, with a server-free in-browser mode,
> ribbon-style reads, MUI rewrite, and other additions on top.

**Opening data** — the Examples menu for built-ins, or File → Open… for your own
`.gbz.db`, `.walks.gz` and `.gam` files. File → Manage tracks adds, removes and
recolors tracks. File → Gene file… draws genes from a GFF3, GTF or BED URL.

[How to prepare your own files →](https://github.com/cmdcolin/haplotubemap/blob/main/docs/data.md#option-2--in-browser)

---

#### Region format

|                  | Example                   |
| ---------------- | ------------------------- |
| Coordinate range | `GRCh38#chr1:10000-20000` |
| Start + length   | `chr1:1000+500`           |
| Node ID range    | `node:42-55`              |

The coordinates follow the last `:`, so a path name may contain `:` or `#`.
Commas in numbers are ignored. A node ID range needs a `.gbz.db` file or a vg
server. Use **Paths in this graph** to browse path names.

---

#### Keyboard shortcuts

| Key           | Action                                          |
| ------------- | ----------------------------------------------- |
| `+` / `-`     | Zoom the tube map in and out                    |
| `[` / `]`     | Previous / next region from the loaded BED file |
| Shift + ← / → | Shift the region left or right by half a window |
| `/`           | Jump to the region input                        |
| Escape        | Close the open context menu or the legend       |

Shortcuts are ignored while you are typing in a text field.

#### Mouse and trackpad

| Gesture                         | Action             |
| ------------------------------- | ------------------ |
| Drag                            | Pan the tube map   |
| Scroll up or down, or pinch     | Zoom in and out    |
| Swipe sideways with two fingers | Pan left and right |

---

**BED file** — jump between pre-extracted regions with Prev / Next.

**Simplify** — hides small snarls (SNPs, indels). Server backend only.

---

[Docs & source →](https://github.com/cmdcolin/haplotubemap) ·
[URL parameters →](https://github.com/cmdcolin/haplotubemap/blob/main/docs/urlparams.md)
