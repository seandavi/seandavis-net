---
title: "seqsniff: what is this sequencing library, really?"
date: 2026-12-18
description: "Archive labels for sequencing runs are often wrong. A small tool that reads the first 3,000 reads of a run and says what the library really is, and how I checked that it works."
draft: false
aiAssistance: "Built and drafted agentically (Claude Code) from Sean's direction over one working session, including the benchmark labeling described in the post; exclude from future voice-corpus analysis."
---

Every run in the Sequence Read Archive and the European Nucleotide Archive carries a
`library_strategy` label (`WGS`, `AMPLICON`, `RNA-Seq`, and so on), along with a library
selection, source, layout and instrument. The submitter fills those in, often in a hurry,
and nobody checks them against the reads. Most of the time they're right. When you reuse
public data at scale, the times they're wrong are the ones that cost you: a 16S study
labeled `WGS` goes through a shotgun pipeline and produces confident nonsense, a "shotgun"
run turns out to be a quarter ITS amplicon, and an extraction blank is nothing but adapter
dimers.

This post describes [seqsniff](https://github.com/seandavi/seqsniff), a small tool that
reads the first few thousand reads of a run and reports what the library is, and whether
the archive's label agrees. It's the first version, built and calibrated over a single long
working day, and I want to be clear up front about what has and hasn't been checked.

## Background: where this came from

The prompt was [curatedMetagenomicData](https://bioconductor.org/packages/curatedMetagenomicData)
[@pasolli2017cmd]. We have been adding public human metagenome studies to it, processing
each run through a shotgun pipeline tracked with
[nextflow_telemetry](https://github.com/seandavi/nextflow_telemetry). While curating those
studies, the `library_strategy` turned out to be wrong in both directions: amplicon data
labeled `WGS`, and shotgun data labeled `AMPLICON`. We usually found out after the compute
was spent. What I wanted was a cheap check that runs before anything else: given a study
accession, which of these runs are really shotgun metagenomes, which are amplicons, and
which aren't worth processing at all?

There is prior work. PARTIE [@torres2017partie] classifies SRA runs as amplicon or shotgun
with a random forest over a few features of a read sample, and it was the right idea in
2017. It needs local bowtie2 databases (one of them 7.3 GB) and only answers amplicon
versus shotgun. I wanted something that installs as one binary, asks ENA for a single byte
range per run instead of downloading anything, and says why it reached each answer.

## The approach

![seqsniff at a glance: input, a 3,000-read sample, per-read signals, and a report with verdict, reason and label checks.](./abstract.svg)

Amplicon libraries begin at a PCR primer, so their reads share their first bases and come
from one gene. Shotgun reads start anywhere in anything. Almost everything in seqsniff
follows from those two facts.

For each run, seqsniff asks ENA for the first 1.5 MB of the gzipped FASTQ with an HTTP
`Range` header, decompresses the partial stream, and keeps the first 3,000 complete reads.
It can also read from NCBI with `fastq-dump`, or from local files. It trims adapters and
drops reads with less than 30 bp of insert. That trimming turned out to matter: low-input
Nextera libraries from skin swabs had adapter read-through in 30–77% of reads, and without
trimming the shared adapter sequence made them look like amplicons.

Then it tags each read as amplicon-derived if any of four things is true. A known 16S,
ITS or 18S primer starts within its first 70 bases. It starts where most of the run's
reads start on *E. coli* 16S coordinates. It is a small-subunit rRNA read, judged by an
embedded k-mer sketch of SILVA [@quast2013silva]. Or it carries the run's most common
12-mer near its start. Each of those exists because the one before it missed something
real. Some studies put random N spacers in front of the primer, so read starts look
diverse. Many deposits have the primers trimmed off before upload, so there is no primer
to find, but the reads still start at E. coli position 534 (the start of V4). Fragmented
and full-length amplicons have random-looking starts but are still all 16S, which the
SILVA sketch catches. And ITS amplicons with trimmed primers hit none of the above, so the
shared start k-mer catches them.

The share of tagged reads is the run's `amplicon_frac`. A second sketch, of large-subunit
rRNA minus anything that occurs in small-subunit sequences, flags RNA libraries, as does
the strand of the rRNA reads: in a stranded RNA library they all lie on one strand, while
in DNA it's close to 50/50.

## Data: a benchmark labeled from Methods sections

The hard part wasn't the tool. It was knowing the right answer for enough runs to tune
and test it. The archive label obviously can't be the truth, and that rules out the
training sets PARTIE and the more recent BMD-SRA describe, since both start from
`library_strategy`.

So I built a benchmark where every label comes from the study's own paper. For each
candidate study, a script assembled an evidence file: ENA's run groups (strategy,
instrument, organism, sample naming) and every sentence in a PubMed Central open-access
paper that mentions the accession, plus the Methods sentences of the papers that look like
the data's own. The PMC text came from a local copy of the PMC open-access corpus that I
already maintain, which made this step practical. A language model read each evidence
file and proposed labeling rules (for example, "MiSeq runs are 16S V4 amplicons, NovaSeq
runs are shotgun") with the single sentence from the paper that supports each one. Every
quote is checked verbatim against the source in CI, so a rule can't cite a sentence that
isn't there. Inspection rules cover two classes the papers can't settle: mixed runs and
near-empty blanks.

The result is 628 runs from 30 studies across Illumina, Ion Torrent, 454, PacBio, ONT and
BGISEQ, mostly human microbiome studies. Nine studies (171 runs) are held out and were
never used for tuning. The honest caveat is that I haven't yet personally spot-checked
the model-proposed labels. The quotes are real, but a quote can still be read wrongly, and
until I've gone through the medium-confidence rules by hand, the scores below come with
that asterisk.

Building it turned up its own findings. One whole study labeled `WGS` is 16S V4 amplicons
on a MiSeq. Six "WGS" vaginal NovaSeq runs carry 11–59% ITS amplicon reads. A BGISEQ study
labeled `PAIRED` deposited only mate 2. Blanks labeled `WGS` are 96% adapter dimers. None
of that is exotic; it's what public data looks like.

## The decision model

I chose explicit rules over a trained model. Six checks run in order, the first match
decides, and each verdict comes with the check that produced it:

![The v1 decision rule: six ordered checks, from low-info through metatranscriptome, amplicon, mixed and shotgun.](./decision.svg)

The order matters. LSU rRNA comes before the amplicon check because an RNA library can be
half small-subunit rRNA, which would otherwise pass for an amplicon, while amplicon
libraries have essentially no LSU-only reads. The strand check comes after the amplicon
check because amplicon reads also all start on one strand. I grid-searched the three main
thresholds (the amplicon and mixed fractions and the LSU fraction) on the training
studies, took round numbers from the best region (0.5, 0.1 and 0.02), and scored the
held-out studies once. They live in a TOML file, so anyone can override them.

A trained classifier might squeeze out a few more runs. But six rules are easy to port
and test, every verdict explains itself, and every benchmark error can be traced to a
cause. When curators disagree with a call, they can see exactly why it was made. The
output includes every feature, so if the rules fall short at scale, a model can be fitted
on the same columns later.

## Evaluation

On the 171 held-out runs, 166 are correct. Every shotgun, amplicon and low-info run is
right. All five errors are metatranscriptomes from one study that are both rRNA-depleted
and unstranded, so nothing in the current signals separates them from DNA. Across the
whole benchmark, all 21 runs whose archive label contradicts the truth are flagged.

A few other checks were worth running. In 800 synthetic mixtures of amplicon reads into
shotgun backgrounds (five amplicon protocols, 0–70% amplicon), the estimated amplicon
fraction came out as the true fraction plus about 0.3%. The 16S region call (V4, V3–V4,
V1–V3, full-length) agrees with the Methods for 242 of 252 16S runs. Reading the middle or
end of 90 runs instead of the start changed no verdict, which was my main worry about
sampling only the head of a file.

For a comparison with PARTIE, I couldn't rerun it: the server hosting its databases
didn't respond. PARTIE does publish its calls for about 2.4 million SRA runs (from a 2020
snapshot), and 231 benchmark runs are among them. On PARTIE's own amplicon-versus-WGS task,
PARTIE gets 193 of those right and seqsniff gets all 231. Most of PARTIE's misses are
metatranscriptomes and spike-in or host-heavy shotgun runs that it puts in its OTHER bin.
Two caveats keep this from being a clean result. Most of those 231 runs were in seqsniff's
training set (on the 67 held-out ones it's 63 against 67). And on that pre-2020 subset the
archive label is also right every time, because the mislabeled studies are newer, so the
comparison says nothing about catching label errors.

## Rough performance

As of December 2026, seqsniff is a single static binary of about 12 MB with its reference
sketches built in. From ENA at the default four concurrent requests, a study of 81 runs
took 3 minutes 12 seconds, about 25 runs a minute; individual requests take anywhere from
1 to 13 seconds. Local files take about 0.2 seconds of CPU per run. On the day I built
this, ENA was refusing connections and returning 403s for hours before recovering, so the
tool backs off and retries, and can read from NCBI instead with `--source sra`. When ENA
was healthy, verdicts from the two sources agreed on all 628 runs.

## Deliverables

What exists today:

- the `seqsniff` command-line tool, installed with
  `cargo install --git https://github.com/seandavi/seqsniff`, which takes run, sample or
  study accessions or local FASTQ and `.sra` files;
- per-run output with the verdict, amplicon target and region, the reason, a label check,
  a layout check, PhiX and spike-in fractions, and every feature;
- a per-study rollup, and a keep-list of shotgun runs by BioSample that feeds straight
  into the curatedMetagenomicData intake;
- Python bindings (`pip install "git+https://github.com/seandavi/seqsniff#subdirectory=python"`);
- the benchmark, with its evidence files, rules and scores, and ten numbered experiments
  in the repository, each with the script that regenerates it.

## What's next

The most important next step is mine: going through the benchmark labels by hand. After
that, I want to run seqsniff over the human gut runs in the Olm Microbiome Repo, roughly
718,000 of them, and publish the verdicts as an open dataset. That's the real test of
whether rules tuned on 30 studies hold up, and it would put an actual number on how often
`library_strategy` is wrong. On the method side, unstranded, rRNA-depleted
metatranscriptomes need an RNA-specific signal. A rough human-DNA fraction is also
planned; my first attempt didn't make the cut, partly because host-depleted deposits still
carry human satellite repeats that a standard mapper misses. And prebuilt release binaries
and a Bioconda recipe would make it easier to drop into existing pipelines.

If you've run into mislabeled public runs, or you've built something similar, I'd like to
hear about it. Cases with evidence from the paper are exactly what makes the benchmark
better.
