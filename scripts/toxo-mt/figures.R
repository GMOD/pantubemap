# Figures of the Toxoplasma gondii mtDNA demo, drawn with ggbandage, ggtubemap
# and ggplot2 from exampleData/toxo-mt-paper, which scripts/toxo-mt/from-paper.sh
# writes.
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

out <- "docs/images/toxo-mt"
dir.create(out, showWarnings = FALSE, recursive = TRUE)
paper <- list(dir = "exampleData/toxo-mt-paper", prefix = "toxo-mt-paper")
file_of <- function(g, suffix) file.path(g$dir, paste0(g$prefix, suffix))
named <- function(g) list(nodes = list(url = file.path(g$dir, "node-labels.tsv")))
naming <- list(nodes = list(field = "label"), lengths = list(show = FALSE), loops = list(show = FALSE))

genes_whole <- c("cob", "coxI", "coxIII")
class_ink <- c("cob whole" = "#D55E00", "coxI whole" = "#0072B2", "coxIII whole" = "#009E73",
               "piece of cob" = "#EEBF99", "piece of coxI" = "#99C7E0",
               "piece of coxIII" = "#99D8C7", "no gene" = "#3a3a3a")
gene_ink <- c(cob = "#D55E00", coxI = "#0072B2", coxIII = "#009E73",
              "coxI + coxIII" = "#56B4E9", "no gene" = "#9a9a9a")

save <- function(p, file, width, height) {
  ggsave(file.path(out, file), p, width = width, height = height, dpi = 100, bg = "white")
  message(file.path(out, file))
}

read_genes <- function(g) {
  read.delim(file_of(g, "-genes.bed"), header = FALSE, quote = "",
             col.names = c("walk", "start", "end", "name", "score", "strand"))
}

node_labels <- function(g) {
  labels <- read.delim(file.path(g$dir, "node-labels.tsv"), colClasses = "character")
  setNames(trimws(labels$label), labels$node)
}

# Each step of each circle, classed by the gene it helps build, whole or a
# piece, as bandage_synteny_rows() classes a block
step_classes <- function(g) {
  bandage_synteny_rows(file_of(g, ".gfa"), genes = file_of(g, "-gene-parts.bed"))$blocks
}

# Where `part` meets the rest of `whole` inside the drawn row: its start or its
# end, whichever is not an end of the row, its steps read round either way
join_at <- function(g, whole, part) {
  steps <- bandage_walk_steps(file_of(g, ".gfa"))
  w <- steps[steps$walk == whole, ]
  p <- steps[steps$walk == part, ]
  key <- function(node, strand) paste0(node, strand)
  flip <- c("+" = "-", "-" = "+")
  wanted <- list(key(p$node, p$strand), rev(key(p$node, flip[p$strand])))
  n <- nrow(w)
  for (i in seq_len(n)) for (target in wanted) {
    idx <- ((i - 1 + seq_along(target) - 1) %% n) + 1
    if (identical(key(w$node[idx], w$strand[idx]), target)) {
      bounds <- c(w$start[idx[1]], w$end[idx[length(idx)]])
      return(bounds[bounds > 0 & bounds < max(w$end)][1])
    }
  }
  NA
}

# Every circle as a row of block arrows from its start, coloured by the gene
# each block builds, in the order of synteny-ribbons.tsv, with ribbons joining
# the graph nodes adjacent rows share. The ribbons bandage_synteny_rows()
# finds in the paths must be the table from-paper.sh writes, row for row.
synteny_rows <- function(g, labels, file, joins = NULL, width = 14, height = 7.5) {
  expected <- read.delim(file.path(g$dir, "synteny-ribbons.tsv"), colClasses = c(node = "character"))
  rows <- bandage_synteny_rows(file_of(g, ".gfa"), walks = unique(c(expected$upper, expected$lower)),
                               blocks = file_of(g, "-blocks.bed"), genes = file_of(g, "-gene-parts.bed"),
                               joins = joins)
  found <- rows$ribbons[names(expected)]
  if (!identical(do.call(paste, found), do.call(paste, expected))) {
    stop("the ribbons of the paths differ from synteny-ribbons.tsv")
  }
  rows$rows$label <- labels[rows$rows$walk]
  axis <- scale_x_continuous("bp along each circle, read from block J, where the build starts every circle that has one",
                             labels = scales::label_comma(), expand = expansion(mult = c(0.005, 0.02)))
  p <- suppressMessages(autoplot(rows) + axis) +
    labs(caption = "A grey ribbon joins sequence on the same graph node in adjacent rows") +
    theme(axis.text.y = element_text(size = 12), axis.title.x = element_text(size = 13),
          plot.caption = element_text(size = 12, hjust = 0))
  save(p, file, width, height)
}

# The whole graph, each node named for its block and coloured by the gene it
# builds on some circle
gene_map <- function(g, gfa, file, title = NULL) {
  steps <- step_classes(g)
  whole <- steps[steps$whole, ]
  built <- tapply(whole$gene, whole$name, function(x) paste(sort(unique(x)), collapse = " + "))
  layout <- bandage_layout(gfa, data = named(g), labels = naming, width = 900, height = 720)
  gene <- built[layout$nodes$name]
  layout$nodes$gene <- factor(ifelse(is.na(gene), "no gene", gene), names(gene_ink))
  p <- ggplot(layout) +
    geom_bandage_edges(over_nodes = FALSE) +
    geom_bandage_nodes(aes(colour = gene)) +
    geom_bandage_edges(over_nodes = TRUE) +
    geom_bandage_arrows() +
    geom_bandage_labels() +
    scale_colour_manual(NULL, values = gene_ink, drop = FALSE) +
    coord_fixed(xlim = layout$pane$x, ylim = layout$pane$y, expand = FALSE) +
    labs(title = title) +
    theme_void() +
    theme(legend.position = "top", legend.text = element_text(size = 12),
          plot.title = element_text(size = 13, margin = margin(b = 6)),
          plot.title.position = "plot", plot.margin = margin(8, 8, 8, 12)) +
    guides(colour = guide_legend(override.aes = list(linewidth = 3)))
  save(p, file, 9, 7.6)
}

# A panel for each circle over one map, its own lane coloured by the gene each
# node helps build there
circle_grid <- function(g, walks, file, ncol = 4) {
  steps <- step_classes(g)
  steps <- steps[order(steps$class), ]
  best <- steps[!duplicated(paste(steps$walk, steps$name)), ]
  rows <- ceiling(length(walks) / ncol)
  layout <- bandage_layout(file_of(g, ".gfa"), walks = walks, facet = "walk", ncol = ncol,
                           data = named(g), labels = naming, width = 400 * ncol, height = 280 * rows)
  lane <- layout$nodes$mark == "lane"
  found <- match(paste(layout$nodes$walk, layout$nodes$name), paste(best$walk, best$name))
  layout$nodes$cls <- factor(as.character(best$class[found]), names(class_ink))
  layout$nodes$width[lane] <- layout$nodes$width[lane] * 1.7
  genes <- read_genes(g)
  on <- tapply(genes$name, genes$walk, paste, collapse = ", ")
  title <- setNames(paste0(walks, ifelse(is.na(on[walks]), "", paste0(": ", on[walks], " whole"))), walks)
  for (t in c("nodes", "edges", "arrows", "tips")) {
    layout[[t]]$panel <- factor(as.character(layout[[t]]$panel), walks)
  }
  p <- ggplot(layout) +
    geom_bandage_edges(lifted = FALSE) +
    geom_bandage_nodes(lifted = FALSE) +
    geom_bandage_edges(aes(colour = I("#3a3a3a")), lifted = TRUE) +
    geom_bandage_nodes(aes(colour = cls), lanes = TRUE) +
    geom_bandage_arrows(aes(fill = I("white")), lifted = TRUE) +
    geom_bandage_labels() +
    scale_colour_manual(NULL, values = class_ink, drop = FALSE) +
    facet_wrap(vars(panel), ncol = ncol, labeller = as_labeller(title)) +
    coord_fixed(xlim = range(layout$nodes$x), ylim = range(layout$nodes$y), clip = "off") +
    theme_void() +
    theme(legend.position = "top", legend.text = element_text(size = 13),
          strip.text = element_text(size = 14, face = "bold", hjust = 0, margin = margin(b = 4)),
          panel.spacing = unit(14, "pt"), plot.margin = margin(8, 8, 8, 8)) +
    guides(colour = guide_legend(nrow = 1, override.aes = list(linewidth = 3)))
  save(p, file, 15, 3.7 * rows)
}

# A tube map of one circle beside others, each node named for its block, over
# a lane of the whole genes, or of `genes`, a gene file's suffix
gene_tubemap <- function(g, ref, haplotypes, file, region = NULL, context = NULL,
                         genes = "-genes.bed") {
  labels <- node_labels(g)
  steps <- bandage_walk_steps(file_of(g, ".gfa"))
  size <- max(steps$end[steps$walk == ref])
  graph <- read_gfa(file_of(g, sprintf(".%s.walks.gz", ref)),
                    region = sprintf("%s:%s", ref, region %||% sprintf("1-%d", size)),
                    haplotypes = haplotypes, context = context)
  tm <- tubemap_layout(graph, transform = character(), genes = file_of(g, genes),
                       nodes = list(encoding = list(width = list(scale = list(type = "log")))))
  n <- tm$nodes
  letters <- data.frame(x = (n$left + n$right) / 2, y = n$y + n$content_height / 2,
                        label = labels[n$name])
  p <- autoplot(tm) +
    geom_label(aes(x, y, label = label), data = letters[!is.na(letters$label) & nzchar(letters$label), ],
               inherit.aes = FALSE, fontface = "bold", size = 4, linewidth = 0,
               fill = alpha("white", 0.85))
  dims <- tubemap_size(tm, legend = 1)
  save(p, file, dims[["width"]], dims[["height"]])
}

# Every circle threaded through the graph from its own P line, which the build
# turns to start at the hub block J, so none wraps round its own start. The
# circles holding a whole gene are coloured by it and drawn over the others.
threaded <- function(g, reference, file, width_of = NULL) {
  lines <- readLines(file_of(g, ".gfa"))
  segs <- strsplit(grep("^S\t", lines, value = TRUE), "\t")
  nodes <- data.frame(name = vapply(segs, `[`, "", 2), seq = vapply(segs, `[`, "", 3))
  paths <- strsplit(grep("^P\t", lines, value = TRUE), "\t")
  tracks <- lapply(paths, function(x) {
    steps <- strsplit(x[3], ",")[[1]]
    list(name = x[2], sequence = ifelse(endsWith(steps, "-"), paste0("-", sub("-$", "", steps)),
                                        sub("\\+$", "", steps)))
  })
  names(tracks) <- vapply(tracks, `[[`, "", "name")
  tracks <- unname(c(tracks[reference], tracks[setdiff(names(tracks), reference)]))
  tracks[[1]]$index_of_first_base <- 0L
  strokes <- list(value = 6)
  if (!is.null(width_of)) {
    for (i in seq_along(tracks)) tracks[[i]]$frequency <- width_of[[tracks[[i]]$name]]
    strokes <- list(field = "frequency")
  }
  tm <- tubemap_layout(list(nodes = nodes, tracks = tracks), transform = character(),
                       nodes = list(encoding = list(width = list(scale = list(type = "log")))),
                       tubes = list(encoding = list(strokeWidth = strokes)))
  genes <- read_genes(g)
  carried <- tapply(genes$name, genes$walk, function(x) paste(x, "whole"))
  carrier <- carried[as.character(tm$shapes$haplotype)]
  tm$shapes$carrier <- factor(ifelse(is.na(carrier), "no whole gene", carrier),
                            c(paste(genes_whole, "whole"), "no whole gene"))
  tm$shapes <- tm$shapes[order(tm$shapes$carrier != "no whole gene"), ]
  labels <- node_labels(g)
  n <- tm$nodes
  letters <- data.frame(x = (n$left + n$right) / 2, y = n$y + n$content_height / 2,
                        label = labels[n$name])
  p <- autoplot(tm, tubes = aes(fill = carrier), ruler = FALSE, genes = FALSE) +
    scale_fill_manual(NULL, values = c(class_ink[paste(genes_whole, "whole")],
                                       "no whole gene" = "#cfcfcf"), drop = FALSE) +
    geom_label(aes(x, y, label = label), data = letters[!is.na(letters$label) & nzchar(letters$label), ],
               inherit.aes = FALSE, fontface = "bold", size = 3.6, linewidth = 0,
               fill = alpha("white", 0.85)) +
    theme(legend.text = element_text(size = 13))
  dims <- tubemap_size(tm, legend = 1)
  save(p, file, dims[["width"]], dims[["height"]])
}

gene_span <- function(g, walk, gene) {
  genes <- read_genes(g)
  hit <- genes[genes$walk == walk & genes$name == gene, ][1, ]
  sprintf("%d-%d", hit$start + 1, hit$end)
}

circles <- read.delim(file.path(paper$dir, "circles.tsv"))
reads_of <- setNames(sprintf("%s  %d read%s", circles$name, circles$reads,
                             ifelse(circles$reads == 1, "", "s")), circles$name)
synteny_rows(paper, reads_of, "synteny-rows.png",
             joins = data.frame(walk = "circle9", at = join_at(paper, "circle9", "circle2"),
                                label = "circle1 | circle2"))
gene_map(paper, file_of(paper, "-reads.gfa"), "gene-map-bandage.png",
         title = "Line width: corrected ME49 reads through each block")
circle_grid(paper, c("circle7", "circle8", "circle3", "circle9", "circle1", "circle2",
                     "circle4", "circle5", "circle6"), "circles-bandage.png", ncol = 3)
threaded(paper, "circle7", "threaded-circles.png")
gene_tubemap(paper, "circle7", c("circle5", "circle4"), "cob-tubemap.png")
gene_tubemap(paper, "circle3", "circle6", "coxI-tubemap.png")
gene_tubemap(paper, "circle9", c("circle2", "circle1"), "coxIII-tubemap.png",
             region = gene_span(paper, "circle9", "coxIII"), context = 0)
gene_tubemap(paper, "circle9", c("circle2", "circle1"), "coxIII-loop-tubemap.png",
             genes = "-gene-parts.bed")
