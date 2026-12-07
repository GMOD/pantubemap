# Figures of the Toxoplasma gondii mtDNA demo, drawn with ggbandage and
# ggtubemap from exampleData/toxo-mt, which scripts/toxo-mt/build.sh writes.
#
# Usage: Rscript scripts/toxo-mt/figures.R [ggbandage source] [ggtubemap source]
# Loads both packages from source with pkgload; the defaults are the GMOD
# checkouts beside this repo.
args <- commandArgs(trailingOnly = TRUE)
ggbandage_src <- if (length(args) >= 1) args[[1]] else "~/src/ggbandage"
ggtubemap_src <- if (length(args) >= 2) args[[2]] else "~/src/gmod/ggtubemap"
suppressMessages({
  library(ggplot2)
  pkgload::load_all(ggbandage_src, quiet = TRUE)
  pkgload::load_all(ggtubemap_src, quiet = TRUE)
})

data <- "exampleData/toxo-mt"
out <- "docs/images/toxo-mt"
dir.create(out, showWarnings = FALSE, recursive = TRUE)
gfa <- file.path(data, "toxo-mt.gfa")
labels <- read.delim(file.path(data, "node-labels.tsv"), colClasses = "character")
circles <- sub("\t.*", "", sub("^P\t", "", grep("^P\t", readLines(gfa), value = TRUE)))
circles <- circles[order(as.integer(sub("_.*", "", sub("Circ", "", circles))), nchar(circles))]

block_labels <- function(layout) {
  nodes <- layout$nodes[layout$nodes$mark == "node", ]
  centres <- aggregate(cbind(x, y) ~ panel + name, data = nodes, FUN = mean)
  merge(centres, labels, by.x = "name", by.y = "node")
}

circle_walks <- lapply(circles, function(name) {
  list(name = name, encoding = list(color = list(field = "progress")))
})
g <- bandage_layout(gfa, walks = circle_walks, facet = "walk", ncol = 4,
                    width = 1600, height = 1200)
p <- autoplot(g) +
  ggrepel::geom_text_repel(aes(x, y, label = label), data = block_labels(g),
            size = 3, fontface = "bold", min.segment.length = 0.2, inherit.aes = FALSE)
ggsave(file.path(out, "circles-bandage.png"), p, width = 16, height = 12, dpi = 100, bg = "white")

lifted <- function(layout, file, width = 10, height = 8) {
  p <- autoplot(layout) +
    ggrepel::geom_text_repel(aes(x, y, label = label), data = block_labels(layout),
                             size = 3.5, fontface = "bold", min.segment.length = 0.2,
                             inherit.aes = FALSE)
  ggsave(file.path(out, file), p, width = width, height = height, dpi = 100, bg = "white")
}
lifted(bandage_layout(gfa, walks = c("Circ7", "Circ5", "Circ10")), "cob-carriers-bandage.png")
lifted(bandage_layout(gfa, walks = list(list(name = "Circ2_Circ3",
                                             encoding = list(color = list(field = "pass"))))),
       "join-passes-bandage.png")

genes <- file.path(data, "toxo-mt-annotations.bed")
gene_view <- function(ref, length, haplotypes, file) {
  graph <- read_gfa(file.path(data, sprintf("toxo-mt.%s.walks.gz", ref)),
                    region = sprintf("%s:1-%d", ref, length), haplotypes = haplotypes)
  tm <- tubemap_layout(graph, transform = character(), genes = genes,
                       nodes = list(encoding = list(width = list(scale = list(type = "log")))))
  ggsave(file.path(out, file), autoplot(tm), width = 14, height = 6, dpi = 100, bg = "white")
}
gene_view("Circ7", 1959, c("Circ5", "Circ10"), "cob-tubemap.png")
gene_view("Circ6", 1725, c("Circ4", "Circ9"), "coxI-tubemap.png")
gene_view("Circ2_Circ3", 2241, c("Circ2", "Circ3"), "coxIII-tubemap.png")

paper <- "exampleData/toxo-mt-paper/toxo-mt-paper.gfa"
paper_labels <- read.delim("exampleData/toxo-mt-paper/node-labels.tsv", colClasses = "character")
g <- bandage_layout(paper, width = 1000, height = 800,
                    nodes = list(encoding = list(color = list(field = "depth"))))
paper_nodes <- g$nodes[g$nodes$mark == "node", ]
paper_centres <- merge(aggregate(cbind(x, y) ~ name, data = paper_nodes, FUN = mean),
                       paper_labels, by.x = "name", by.y = "node")
p <- autoplot(g) +
  ggrepel::geom_text_repel(aes(x, y, label = label), data = paper_centres,
            size = 4, fontface = "bold", min.segment.length = 0.2, inherit.aes = FALSE)
ggsave(file.path(out, "paper-bandage.png"), p, width = 10, height = 8, dpi = 100, bg = "white")
