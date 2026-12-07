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

data <- "exampleData/toxo-mt-paper"
gfa <- file.path(data, "toxo-mt-paper.gfa")
me49 <- file.path(data, "toxo-mt-paper-reads.gfa")
annotations <- file.path(data, "toxo-mt-paper-annotations.bed")
genes_only <- file.path(data, "toxo-mt-paper-genes.bed")
circles <- paste0("circle", 1:9)
index <- data.frame(name = character(), varies = character())

save <- function(name, varies, plot, width, height) {
  ggsave(file.path(out, paste0(name, ".png")), plot, width = width, height = height,
         dpi = 100, bg = "white")
  index[nrow(index) + 1, ] <<- list(name, varies)
  message(name)
}

bandage <- function(name, varies, layout, width = 10, height = 8) {
  save(name, varies, autoplot(layout), width, height)
}

# A layout with each node named for its block, from node-labels.tsv
named <- function(gfa, reference = NULL, ...) {
  source <- list(nodes = list(url = file.path(data, "node-labels.tsv")), reference = reference)
  bandage_layout(gfa, data = source[lengths(source) > 0], labels = list(nodes = list(field = "label")), ...)
}

progress <- function(names) {
  lapply(names, function(n) list(name = n, encoding = list(color = list(field = "progress"))))
}

bandage("bandage-force", "ggbandage: whole graph, force layout",
        named(gfa))
bandage("bandage-depth", "ggbandage: whole graph, nodes by depth (circles passing)",
        named(gfa, nodes = list(encoding = list(color = list(field = "depth")))))
bandage("bandage-stress", "ggbandage: stress engine",
        named(gfa, layout = list(mode = "force", engine = "stress")))
bandage("bandage-cob-carriers", "ggbandage: circle7, circle5 and circle4 lifted together",
        named(gfa, walks = c("circle7", "circle5", "circle4")))
bandage("bandage-circles-progress", "ggbandage: a panel per circle, shaded start to end",
        named(gfa, walks = progress(circles), facet = "walk", ncol = 3,
              width = 1200, height = 1200),
        width = 12, height = 12)
bandage("bandage-circles-flat", "ggbandage: a panel per circle, one flat colour",
        named(gfa, walks = circles, facet = "walk", ncol = 3, width = 1200, height = 1200),
        width = 12, height = 12)
bandage("bandage-join-passes", "ggbandage: circle9 coloured by pass, as it steps J and B twice",
        named(gfa, walks = list(list(name = "circle9", encoding = list(color = list(field = "pass"))))))
bandage("bandage-me49-depth", "ggbandage: the ME49 read walks, nodes by depth of reads",
        named(me49, nodes = list(encoding = list(color = list(field = "depth")))))
bandage("bandage-me49-stress", "ggbandage: the ME49 read walks, stress engine, by depth",
        named(me49, layout = list(mode = "force", engine = "stress"),
              nodes = list(encoding = list(color = list(field = "depth")))))

# A panel per circle, each laid out along circle7 on its own reference with its
# whole genes outlined, so the panels share one map
holders <- unique(read.delim(genes_only, header = FALSE)[[1]])
along <- lapply(circles, function(w) {
  named(gfa, reference = w, walks = w, genes = if (w %in% holders) genes_only,
        layout = list(mode = "force", along = "circle7"), width = 400, height = 280)
})
panels <- along[[1]]
for (t in c("nodes", "edges", "arrows", "tips", "labels", "genes", "exons")) {
  panels[[t]] <- do.call(rbind, lapply(seq_along(circles), function(i) {
    d <- along[[i]][[t]]
    d$panel <- factor(rep(circles[i], nrow(d)), circles)
    d
  }))
}
save("bandage-circles-along", "ggbandage: a panel per circle along circle7, each with its whole genes",
     ggplot(panels) +
       geom_bandage_edges(lifted = FALSE) +
       geom_bandage_nodes(lifted = FALSE) +
       geom_bandage_genes(key = NULL) +
       geom_bandage_edges(lifted = TRUE) +
       geom_bandage_nodes(lifted = TRUE) +
       geom_bandage_labels() +
       facet_wrap(vars(panel), ncol = 3) +
       coord_fixed(clip = "off") +
       theme_void() +
       theme(strip.text = element_text(size = 12, face = "bold", hjust = 0)),
     12, 11)

tubemap <- function(name, varies, ref, length, haplotypes, genes = annotations, ...) {
  graph <- read_gfa(file.path(data, sprintf("toxo-mt-paper.%s.walks.gz", ref)),
                    region = sprintf("%s:1-%d", ref, length), haplotypes = haplotypes)
  tm <- tubemap_layout(graph, genes = genes, ...)
  size <- tubemap_size(tm, legend = 1.5)
  save(name, varies, autoplot(tm), min(size[[1]], 30), min(size[[2]], 20))
}
LOG <- list(encoding = list(width = list(scale = list(type = "log"))))
tubemap("tubemap-cob-log", "ggtubemap: cob, log widths, no merge",
        "circle7", 1959, c("circle5", "circle4"), transform = character(), nodes = LOG)
tubemap("tubemap-cob-merged", "ggtubemap: cob, log widths, merged",
        "circle7", 1959, c("circle5", "circle4"), nodes = LOG)
tubemap("tubemap-cob-identity", "ggtubemap: cob, a base per character",
        "circle7", 1959, c("circle5", "circle4"), transform = character())
tubemap("tubemap-cob-genes-only", "ggtubemap: cob, gene lane without blocks",
        "circle7", 1959, c("circle5", "circle4"), genes = genes_only,
        transform = character(), nodes = LOG)
tubemap("tubemap-cob-all-banded", "ggtubemap: cob, every circle banded",
        "circle7", 1959, NULL, transform = character(), nodes = LOG,
        tubes = list(stat = "band"))
tubemap("tubemap-cob-thin", "ggtubemap: cob, tubes 6 px wide",
        "circle7", 1959, c("circle5", "circle4"), transform = character(), nodes = LOG,
        tubes = list(encoding = list(strokeWidth = list(value = 6))))
tubemap("tubemap-coxIII-join", "ggtubemap: coxIII across the circle1 + circle2 join",
        "circle9", 2241, c("circle2", "circle1"), transform = character(), nodes = LOG)

# One panel per circle, that circle dark and drawn over the rest in grey
each <- tubemap_layout(read_gfa(file.path(data, "toxo-mt-paper.circle7.walks.gz"), region = "circle7:1-1959"),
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
