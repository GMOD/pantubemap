# Figures of the Toxoplasma gondii mtDNA demo, drawn with ggbandage, ggtubemap
# and ggplot2 from exampleData/toxo-mt and exampleData/toxo-mt-paper, which
# scripts/toxo-mt/build.sh and from-paper.sh write.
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
mempang <- list(dir = "exampleData/toxo-mt", prefix = "toxo-mt")
paper <- list(dir = "exampleData/toxo-mt-paper", prefix = "toxo-mt-paper")
file_of <- function(g, suffix) file.path(g$dir, paste0(g$prefix, suffix))

genes_whole <- c("cob", "coxI", "coxIII")
classes <- c(genes_whole, paste(genes_whole, "piece"), "no gene")
class_ink <- c(cob = "#D55E00", coxI = "#0072B2", coxIII = "#009E73",
               "cob piece" = "#F2B999", "coxI piece" = "#9DC3E0", "coxIII piece" = "#99D8C7",
               "no gene" = "#3a3a3a")
class_names <- c("cob whole", "coxI whole", "coxIII whole", "piece of cob", "piece of coxI",
                 "piece of coxIII", "no gene")
gene_ink <- c(cob = "#D55E00", coxI = "#0072B2", coxIII = "#009E73",
              "coxI + coxIII" = "#56B4E9", "no gene" = "#9a9a9a")
OVERLAP <- 30

save <- function(p, file, width, height) {
  ggsave(file.path(out, file), p, width = width, height = height, dpi = 100, bg = "white")
  message(file.path(out, file))
}

read_bed <- function(path) {
  d <- read.delim(path, header = FALSE, quote = "",
                  col.names = c("walk", "start", "end", "name", "score", "strand"))
  unstranded <- d$strand == "."
  d$strand[unstranded] <- ifelse(startsWith(d$name[unstranded], "-"), "-", "+")
  d$name <- sub("^-", "", d$name)
  d$whole <- d$name %in% genes_whole
  d$family <- sub(" .*", "", d$name)
  d
}

path_steps <- function(gfa) {
  lines <- readLines(gfa)
  segs <- strsplit(grep("^S\t", lines, value = TRUE), "\t")
  len <- setNames(vapply(segs, function(x) nchar(x[3]), 1L), vapply(segs, `[`, "", 2))
  paths <- strsplit(grep("^P\t", lines, value = TRUE), "\t")
  do.call(rbind, lapply(paths, function(x) {
    steps <- strsplit(x[3], ",")[[1]]
    node <- sub("[+-]$", "", steps)
    size <- len[node]
    data.frame(walk = x[2], node = node, strand = substring(steps, nchar(steps)),
               start = cumsum(c(0, head(size, -1))), end = cumsum(size))
  }))
}

overlapping <- function(genes, walk, start, end) {
  over <- genes[genes$walk == walk & genes$start < end & genes$end > start, ]
  over[pmin(over$end, end) - pmax(over$start, start) >= OVERLAP, ]
}

span_class <- function(genes, walk, start, end) {
  over <- overlapping(genes, walk, start, end)
  if (any(over$whole)) over$family[over$whole][1]
  else if (nrow(over)) paste(over$family[1], "piece")
  else "no gene"
}

node_genes <- function(g) {
  steps <- path_steps(file_of(g, ".gfa"))
  genes <- read_bed(file_of(g, "-genes.bed"))
  found <- lapply(split(steps, steps$node), function(s) {
    families <- unlist(lapply(seq_len(nrow(s)), function(i)
      overlapping(genes, s$walk[i], s$start[i], s$end[i])$family))
    families <- genes_whole[genes_whole %in% families]
    if (length(families)) paste(families, collapse = " + ") else "no gene"
  })
  unlist(found)
}

node_labels <- function(g) {
  labels <- read.delim(file.path(g$dir, "node-labels.tsv"), colClasses = "character")
  setNames(trimws(labels$label), labels$node)
}

# Where `part` meets the rest of `whole` inside the drawn row: its start or its
# end, whichever is not an end of the row, its steps read round either way
join_at <- function(g, whole, part) {
  steps <- path_steps(file_of(g, ".gfa"))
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

# A ribbon between adjacent rows for each graph node both rows pass, joining
# the two passes; each pass pairs once, and a ribbon twists where the rows read
# the node in opposite directions
node_ribbons <- function(g, order, y, half, steps = 24) {
  st <- path_steps(file_of(g, ".gfa"))
  t <- seq(0, 1, length.out = steps)
  ease <- t * t * (3 - 2 * t)
  ribbons <- list()
  for (k in seq_len(length(order) - 1)) {
    a <- st[st$walk == order[k], ]
    b <- st[st$walk == order[k + 1], ]
    used <- rep(FALSE, nrow(b))
    top <- y[[order[k]]] - half
    bottom <- y[[order[k + 1]]] + half
    for (i in seq_len(nrow(a))) {
      j <- which(b$node == a$node[i] & !used)[1]
      if (!is.na(j)) {
        used[j] <- TRUE
        same <- a$strand[i] == b$strand[j]
        to_left <- if (same) b$start[j] else b$end[j]
        to_right <- if (same) b$end[j] else b$start[j]
        left <- a$start[i] + (to_left - a$start[i]) * ease
        right <- a$end[i] + (to_right - a$end[i]) * ease
        rows <- top + (bottom - top) * t
        ribbons[[length(ribbons) + 1]] <- data.frame(
          id = length(ribbons) + 1, x = c(left, rev(right)), y = c(rows, rev(rows)))
      }
    }
  }
  do.call(rbind, ribbons)
}

# Every circle as a bar of block arrows from its start, coloured by the gene
# each block builds; with ribbons, also the graph nodes adjacent rows share
block_rows <- function(g, order, labels, file, joins = NULL, ribbons = FALSE,
                       width = 14, height = 7) {
  blocks <- read_bed(file_of(g, "-blocks.bed"))
  genes <- read_bed(file_of(g, "-gene-parts.bed"))
  blocks$cls <- factor(mapply(span_class, list(genes), blocks$walk, blocks$start, blocks$end), classes)
  b <- blocks
  whole <- genes[genes$whole, ]
  y <- setNames(rev(seq_along(order)), order)
  b$y <- y[b$walk]
  whole$y <- y[whole$walk]
  half <- if (ribbons) 0.22 else 0.33
  tip <- 22
  arrows <- do.call(rbind, lapply(seq_len(nrow(b)), function(i) {
    s <- b$start[i]
    e <- b$end[i]
    k <- min(tip, (e - s) / 2)
    forward <- b$strand[i] == "+"
    xs <- if (forward) c(s, e - k, e, e - k, s) else c(s, s + k, e, e, s + k)
    ys <- b$y[i] + if (forward) c(-half, -half, 0, half, half) else c(0, -half, -half, half, half)
    data.frame(id = i, x = xs, y = ys, cls = b$cls[i])
  }))
  marks <- if (is.null(joins)) list() else {
    joins$y <- y[joins$walk]
    list(
      geom_segment(aes(x = at, xend = at, y = y - half - 0.12, yend = y + half + 0.12),
                   data = joins, linewidth = 0.9, linetype = "22"),
      geom_text(aes(at, y - half - 0.2, label = label), data = joins, size = 3.4, vjust = 1)
    )
  }
  shared <- if (ribbons) list(
    geom_polygon(aes(x, y, group = id), data = node_ribbons(g, order, y, half),
                 fill = "grey55", alpha = 0.35, colour = "white", linewidth = 0.4),
    labs(caption = "A grey ribbon joins sequence on the same graph node in adjacent rows")
  ) else list()
  p <- ggplot() +
    shared +
    geom_polygon(aes(x, y, group = id, fill = cls), data = arrows, colour = "white", linewidth = 0.7) +
    geom_text(aes((start + end) / 2, y, label = ifelse(end - start >= 55, name, "")),
              data = b, size = 3.7, fontface = "bold",
              colour = ifelse(b$cls %in% genes_whole, "white", "grey15")) +
    geom_segment(aes(x = start, xend = end, y = y + half + 0.07, yend = y + half + 0.07, colour = name),
                 data = whole, linewidth = 1.2, show.legend = FALSE) +
    geom_label(aes((start + end) / 2, y + half + 0.07, label = name, colour = name),
               data = whole[!duplicated(whole$walk), ], size = 3.8, fontface = "bold.italic",
               linewidth = 0, label.padding = unit(0.1, "lines"), show.legend = FALSE) +
    marks +
    scale_colour_manual(values = class_ink) +
    scale_fill_manual(NULL, values = replace(class_ink, "no gene", "#dcdcdc"), drop = FALSE,
                      labels = class_names) +
    guides(fill = guide_legend(nrow = 1)) +
    scale_y_continuous(NULL, breaks = y, labels = labels[order], expand = expansion(add = c(0.5, 0.7))) +
    scale_x_continuous("bp along each circle, read from block J, where the build starts every circle that has one",
                       labels = scales::label_comma(), expand = expansion(mult = c(0.005, 0.02))) +
    theme_minimal(base_size = 13) +
    theme(panel.grid = element_blank(), legend.position = "top",
          axis.text.y = element_text(face = "bold", size = 12, colour = "grey10"),
          axis.ticks.x = element_line(), plot.caption = element_text(size = 12, hjust = 0))
  save(p, file, width, height)
}

centres <- function(layout, mark, labels) {
  n <- layout$nodes[layout$nodes$mark == mark, ]
  key <- paste(n$panel, n$name)
  mid <- do.call(rbind, lapply(split(n, key), function(d) d[ceiling(nrow(d) / 2), ]))
  mid$label <- labels[mid$name]
  mid[!is.na(mid$label) & nzchar(mid$label), ]
}

# The whole graph, each node coloured by the gene it builds on some circle
gene_map <- function(g, gfa, file, title = NULL) {
  genes_of <- node_genes(g)
  labels <- node_labels(g)
  gene_of <- function(name) factor(ifelse(is.na(genes_of[name]), "no gene", genes_of[name]), names(gene_ink))
  layout <- bandage_layout(gfa, labels = list(lengths = list(show = FALSE)), width = 900, height = 720)
  layout$nodes$gene <- gene_of(layout$nodes$name)
  lab <- centres(layout, "node", labels)
  lab$gene <- gene_of(lab$name)
  p <- ggplot(layout) +
    geom_bandage_edges(over_nodes = FALSE) +
    geom_bandage_nodes(aes(colour = gene)) +
    geom_bandage_edges(over_nodes = TRUE) +
    geom_bandage_arrows() +
    geom_label(aes(x, y, label = label, colour = gene), data = lab, inherit.aes = FALSE,
               size = 4.2, fontface = "bold", linewidth = 0, fill = alpha("white", 0.85),
               label.padding = unit(0.1, "lines"), show.legend = FALSE) +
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

# A panel for each circle, its own lane coloured by the gene each block builds
circle_grid <- function(g, order, file, ncol = 4) {
  steps <- path_steps(file_of(g, ".gfa"))
  genes <- read_bed(file_of(g, "-gene-parts.bed"))
  labels <- node_labels(g)
  visit <- function(walk, name) {
    s <- steps[steps$walk == walk & steps$node == name, ]
    found <- mapply(span_class, list(genes), s$walk, s$start, s$end)
    found[which.min(match(found, classes))]
  }
  rows <- ceiling(length(order) / ncol)
  layout <- bandage_layout(file_of(g, ".gfa"), walks = order, facet = "walk", ncol = ncol,
                           labels = list(lengths = list(show = FALSE)),
                           width = 400 * ncol, height = 280 * rows)
  lane <- layout$nodes$mark == "lane"
  keys <- unique(layout$nodes[lane, c("walk", "name")])
  keys$cls <- mapply(visit, keys$walk, keys$name)
  key_of <- function(d) match(paste(d$walk, d$name), paste(keys$walk, keys$name))
  layout$nodes$cls <- factor(keys$cls[key_of(layout$nodes)], classes)
  layout$nodes$width[lane] <- layout$nodes$width[lane] * 1.7
  lab <- centres(layout, "lane", labels)
  whole <- genes[genes$whole, ]
  on <- tapply(whole$name, whole$walk, paste, collapse = ", ")
  title <- setNames(paste0(order, ifelse(is.na(on[order]), "", paste0(": ", on[order], " whole"))), order)
  for (t in c("nodes", "edges", "arrows", "tips")) {
    layout[[t]]$panel <- factor(as.character(layout[[t]]$panel), order)
  }
  lab$panel <- factor(as.character(lab$panel), order)
  p <- ggplot(layout) +
    geom_bandage_edges(lifted = FALSE) +
    geom_bandage_nodes(lifted = FALSE) +
    geom_bandage_edges(aes(colour = I("#3a3a3a")), lifted = TRUE) +
    geom_bandage_nodes(aes(colour = cls), lanes = TRUE) +
    geom_bandage_arrows(aes(fill = I("white")), lifted = TRUE) +
    geom_label(aes(x, y, label = label), data = lab, inherit.aes = FALSE,
               size = 3.6, fontface = "bold", linewidth = 0, fill = alpha("white", 0.85),
               label.padding = unit(0.08, "lines"), show.legend = FALSE) +
    scale_colour_manual(NULL, values = class_ink, drop = FALSE, labels = class_names) +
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
# a lane of the whole genes
gene_tubemap <- function(g, ref, haplotypes, file, region = NULL, context = NULL) {
  labels <- node_labels(g)
  size <- max(path_steps(file_of(g, ".gfa"))$end[path_steps(file_of(g, ".gfa"))$walk == ref])
  graph <- read_gfa(file_of(g, sprintf(".%s.walks.gz", ref)),
                    region = sprintf("%s:%s", ref, region %||% sprintf("1-%d", size)),
                    haplotypes = haplotypes, context = context)
  tm <- tubemap_layout(graph, transform = character(), genes = file_of(g, "-genes.bed"),
                       nodes = list(encoding = list(width = list(scale = list(type = "log")))))
  n <- tm$nodes
  letters <- data.frame(x = (n$left + n$right) / 2, y = n$y + n$content_height / 2,
                        label = labels[n$name])
  p <- autoplot(tm) +
    geom_label(aes(x, y, label = label), data = letters[!is.na(letters$label), ],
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
  genes <- read_bed(file_of(g, "-genes.bed"))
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
    scale_fill_manual(NULL, values = c(setNames(class_ink[genes_whole], paste(genes_whole, "whole")),
                                       "no whole gene" = "#cfcfcf"), drop = FALSE) +
    geom_label(aes(x, y, label = label), data = letters[!is.na(letters$label), ],
               inherit.aes = FALSE, fontface = "bold", size = 3.6, linewidth = 0,
               fill = alpha("white", 0.85)) +
    theme(legend.text = element_text(size = 13))
  dims <- tubemap_size(tm, legend = 1)
  save(p, file, dims[["width"]], dims[["height"]])
}

gene_span <- function(g, walk, gene) {
  genes <- read_bed(file_of(g, "-genes.bed"))
  hit <- genes[genes$walk == walk & genes$name == gene, ][1, ]
  sprintf("%d-%d", hit$start + 1, hit$end)
}

mempang_order <- c("Circ7", "Circ1", "Circ11", "Circ5", "Circ8", "Circ9", "Circ4", "Circ10",
                   "Circ6", "Circ2_Circ3", "Circ2", "Circ3")
block_rows(mempang, mempang_order, setNames(mempang_order, mempang_order), "synteny-rows.png",
           joins = data.frame(walk = "Circ2_Circ3", at = join_at(mempang, "Circ2_Circ3", "Circ2"),
                              label = "Circ3 | Circ2"),
           ribbons = TRUE, height = 9)
gene_map(mempang, file_of(mempang, ".gfa"), "gene-map-bandage.png")
circle_grid(mempang, c("Circ1", "Circ7", "Circ6", "Circ2_Circ3", "Circ2", "Circ3",
                       "Circ4", "Circ5", "Circ8", "Circ9", "Circ10", "Circ11"), "circles-bandage.png")
threaded(mempang, "Circ7", "threaded-circles.png")
gene_tubemap(mempang, "Circ7", c("Circ5", "Circ10"), "cob-tubemap.png")
gene_tubemap(mempang, "Circ6", c("Circ4", "Circ9"), "coxI-tubemap.png")
gene_tubemap(mempang, "Circ2_Circ3", c("Circ2", "Circ3"), "coxIII-tubemap.png",
             region = gene_span(mempang, "Circ2_Circ3", "coxIII"), context = 0)

circles <- read.delim(file.path(paper$dir, "circles.tsv"))
paper_labels <- setNames(sprintf("%s  %d read%s", circles$name, circles$reads,
                                 ifelse(circles$reads == 1, "", "s")), circles$name)
block_rows(paper, c("circle7", "circle8", "circle5", "circle6", "circle4", "circle3",
                    "circle9", "circle2", "circle1"),
           paper_labels, "paper-synteny-rows.png", height = 7.5, ribbons = TRUE,
           joins = data.frame(walk = "circle9", at = join_at(paper, "circle9", "circle2"),
                              label = "circle1 | circle2"))
threaded(paper, "circle7", "paper-threaded-circles.png",
         width_of = setNames(circles$reads, circles$name))
gene_map(paper, file_of(paper, "-reads.gfa"), "paper-bandage.png",
         title = "Line width: corrected ME49 reads through each block")
