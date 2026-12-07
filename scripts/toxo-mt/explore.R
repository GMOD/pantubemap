# ggbandage and ggtubemap renderings of the Toxoplasma mtDNA demo data, one
# per way of drawing it, to compare the options side by side.
#
# Usage: Rscript scripts/toxo-mt/explore.R [out dir] [ggbandage source] [ggtubemap source]
# Writes NAME.png and index.tsv, naming what each varies.
args <- commandArgs(trailingOnly = TRUE)
out <- if (length(args) >= 1) args[[1]] else "tmp/toxo-mt-explore/r"
ggbandage_src <- if (length(args) >= 2) args[[2]] else "~/src/ggbandage"
ggtubemap_src <- if (length(args) >= 3) args[[3]] else "~/src/gmod/ggtubemap"
suppressMessages({
  library(ggplot2)
  pkgload::load_all(ggbandage_src, quiet = TRUE)
  pkgload::load_all(ggtubemap_src, quiet = TRUE)
})
dir.create(out, showWarnings = FALSE, recursive = TRUE)

data <- "exampleData/toxo-mt"
gfa <- file.path(data, "toxo-mt.gfa")
paper <- "exampleData/toxo-mt-paper/toxo-mt-paper-reads.gfa"
annotations <- file.path(data, "toxo-mt-annotations.bed")
genes_only <- file.path(data, "toxo-mt-genes.bed")
circles <- c(paste0("Circ", 1:11), "Circ2_Circ3")
index <- data.frame(name = character(), varies = character())

labelled <- function(layout, labels_tsv) {
  labels <- read.delim(labels_tsv, colClasses = "character")
  nodes <- layout$nodes[layout$nodes$mark == "node", ]
  by <- intersect(c("panel", "name"), names(nodes))
  nodes <- nodes[!is.na(nodes$name), ]
  centres <- aggregate(nodes[c("x", "y")], nodes[by], mean)
  merge(centres, labels, by.x = "name", by.y = "node")
}

save <- function(name, varies, plot, width, height) {
  ggsave(file.path(out, paste0(name, ".png")), plot, width = width, height = height,
         dpi = 100, bg = "white")
  index[nrow(index) + 1, ] <<- list(name, varies)
  message(name)
}

bandage <- function(name, varies, layout, labels = file.path(data, "node-labels.tsv"),
                    width = 10, height = 8) {
  plot <- autoplot(layout) +
    ggrepel::geom_text_repel(aes(x, y, label = label), data = labelled(layout, labels),
                             size = 3, fontface = "bold", min.segment.length = 0.2,
                             inherit.aes = FALSE)
  save(name, varies, plot, width, height)
}

progress <- function(names) {
  lapply(names, function(n) list(name = n, encoding = list(color = list(field = "progress"))))
}

bandage("bandage-force", "ggbandage: whole graph, force layout",
        bandage_layout(gfa))
bandage("bandage-depth", "ggbandage: whole graph, nodes by depth (circles passing)",
        bandage_layout(gfa, nodes = list(encoding = list(color = list(field = "depth")))))
bandage("bandage-stress", "ggbandage: stress engine",
        bandage_layout(gfa, layout = list(mode = "force", engine = "stress")))
bandage("bandage-cob-carriers", "ggbandage: Circ7, Circ5 and Circ10 lifted together",
        bandage_layout(gfa, walks = c("Circ7", "Circ5", "Circ10")))
bandage("bandage-circles-progress", "ggbandage: a panel per circle, shaded start to end",
        bandage_layout(gfa, walks = progress(circles), facet = "walk", ncol = 4,
                       width = 1600, height = 1200),
        width = 16, height = 12)
bandage("bandage-circles-flat", "ggbandage: a panel per circle, one flat colour",
        bandage_layout(gfa, walks = circles, facet = "walk", ncol = 4,
                       width = 1600, height = 1200),
        width = 16, height = 12)
bandage("bandage-join-passes", "ggbandage: Circ2_Circ3 coloured by pass, as it steps J and B twice",
        bandage_layout(gfa, walks = list(list(name = "Circ2_Circ3",
                                              encoding = list(color = list(field = "pass"))))))
bandage("bandage-paper-depth", "ggbandage: graph rebuilt from the paper, nodes by depth of ME49 reads",
        bandage_layout(paper, nodes = list(encoding = list(color = list(field = "depth")))),
        labels = "exampleData/toxo-mt-paper/node-labels.tsv")
bandage("bandage-paper-stress", "ggbandage: rebuilt graph, stress engine, by depth",
        bandage_layout(paper, layout = list(mode = "force", engine = "stress"),
                       nodes = list(encoding = list(color = list(field = "depth")))),
        labels = "exampleData/toxo-mt-paper/node-labels.tsv")

tubemap <- function(name, varies, ref, length, haplotypes, genes = annotations, ...) {
  graph <- read_gfa(file.path(data, sprintf("toxo-mt.%s.walks.gz", ref)),
                    region = sprintf("%s:1-%d", ref, length), haplotypes = haplotypes)
  tm <- tubemap_layout(graph, genes = genes, ...)
  size <- tubemap_size(tm, legend = 1.5)
  save(name, varies, autoplot(tm), min(size[[1]], 30), min(size[[2]], 20))
}
LOG <- list(encoding = list(width = list(scale = list(type = "log"))))
tubemap("tubemap-cob-log", "ggtubemap: cob, log widths, no merge",
        "Circ7", 1959, c("Circ5", "Circ10"), transform = character(), nodes = LOG)
tubemap("tubemap-cob-merged", "ggtubemap: cob, log widths, merged",
        "Circ7", 1959, c("Circ5", "Circ10"), nodes = LOG)
tubemap("tubemap-cob-identity", "ggtubemap: cob, a base per character",
        "Circ7", 1959, c("Circ5", "Circ10"), transform = character())
tubemap("tubemap-cob-genes-only", "ggtubemap: cob, gene lane without blocks",
        "Circ7", 1959, c("Circ5", "Circ10"), genes = genes_only,
        transform = character(), nodes = LOG)
tubemap("tubemap-cob-all-banded", "ggtubemap: cob, every circle banded",
        "Circ7", 1959, NULL, transform = character(), nodes = LOG,
        tubes = list(stat = "band"))
tubemap("tubemap-cob-thin", "ggtubemap: cob, tubes 6 px wide",
        "Circ7", 1959, c("Circ5", "Circ10"), transform = character(), nodes = LOG,
        tubes = list(encoding = list(strokeWidth = list(value = 6))))
tubemap("tubemap-coxIII-join", "ggtubemap: coxIII across the Circ2 + Circ3 join",
        "Circ2_Circ3", 2241, c("Circ2", "Circ3"), transform = character(), nodes = LOG)

# One panel per circle, that circle dark and drawn over the rest in grey
each <- tubemap_layout(read_gfa(file.path(data, "toxo-mt.Circ7.walks.gz"), region = "Circ7:1-1959"),
                       transform = character(), nodes = LOG,
                       tubes = list(encoding = list(strokeWidth = list(value = 6))))
focused <- do.call(rbind, lapply(levels(each$shapes$haplotype), function(circle) {
  s <- each$shapes[each$shapes$part == "tubes", ]
  s$focus <- factor(circle, levels(each$shapes$haplotype))
  s$shown <- s$haplotype == circle
  s[order(s$shown), ]
}))
size <- tubemap_size(each)
save("tubemap-highlight-each", "ggtubemap: a panel per circle, raised in black over the rest in grey",
     ggplot(each) +
       geom_tubemap_tubes(aes(fill = shown), data = focused) +
       geom_tubemap_nodes() +
       scale_fill_manual(values = c("grey82", "grey10"), guide = "none") +
       facet_wrap(vars(focus), ncol = 3) +
       coord_tubemap(each) +
       theme_tubemap() +
       theme(strip.text = element_text(size = 12, face = "bold", hjust = 0)),
     size[["width"]] * 3 / 2, size[["height"]] * 4 / 2 + 1)

write.table(index, file.path(out, "index.tsv"), sep = "\t", quote = FALSE, row.names = FALSE)
