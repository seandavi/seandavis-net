---
title: "Finding cancer patients across the Cancer Research Data Commons"
date: 2026-12-28
description: "NCI stores the data of large cancer studies in several repositories. Some background on how they fit together, how the Cancer Data Aggregator links them, and an R package for querying those links."
draft: true
aiAssistance: "Drafted by Claude Code from Sean's outline and direction, using analyses and documentation written with Claude Code in the CancerDataAggregator package; exclude from future voice-corpus analysis."
---

A large cancer study rarely ends up in one place. The sequencing goes to one National
Cancer Institute (NCI) repository, the proteomics to another, and the scans and pathology
slides to a third. There are good reasons for that, but it leaves anyone with a question
that spans data types doing detective work: which patients have everything I need, and what
is each of them called in each repository?

NCI has a service for this problem, the Cancer Data Aggregator. This post covers some
background on the repositories, how the aggregator fits in, and a small R package,
[CancerDataAggregator](https://seandavi.github.io/CancerDataAggregator/), for working with
its records locally. It's an overview, and the package site has the details and the code.

## The Cancer Research Data Commons

The Cancer Research Data Commons (CRDC) is NCI's collection of cloud-based repositories,
each called a data commons. It dates to 2014 and began with the Genomic Data Commons
[@kim2024crdc]. The others followed, mostly one per type of data, though dogs and clinical
trials each have their own (see [](#tbl-commons)).

<div class="wide">

| Commons | Contents | Subjects | Files |
|---|---|---:|---:|
| Genomic Data Commons (GDC) | DNA and RNA sequencing, methylation | 50,514 | 1,870,497 |
| Proteomic Data Commons (PDC) | mass spectrometry | 7,473 | 217,502 |
| Imaging Data Commons (IDC) | radiology and pathology images | 86,413 | 1,043,762 |
| General Commons (GC) | data that fit nowhere else | 122,899 | 849,294 |
| Integrated Canine Data Commons (ICDC) | pet dogs with cancer | 1,262 | 4,739 |
| Clinical and Translational Data Commons (CTDC) | clinical trials and related studies | 4,054 | 57,660 |

Table: The six commons indexed by the Cancer Data Aggregator, with counts from its December 2026 release. Some subjects are in more than one commons. IDC files are counted as image series. {#tbl-commons}

</div>

Splitting by data type makes sense. A repository that holds only genomic data can run every
sample through the same pipelines, and one that holds only images can offer a viewer for
them. The cost falls on the people who want to combine them. Each commons has its own data
model and its own identifiers, and NCI's own authors name those differences, along with the
scattered storage, as the biggest hurdles for the CRDC [@brady2024crdc].

The names take some getting used to as well. The Cancer Genome Atlas (TCGA) and the Clinical
Proteomic Tumor Analysis Consortium (CPTAC) are research *programs*, which produce data. A
commons stores data, and one program's data can be in several of them. One CPTAC patient I
followed through the records has data in four commons and belongs to 15 different programs,
projects, studies and collections, nearly all of them names for the same work.

## The Cancer Data Aggregator

The Cancer Data Aggregator (CDA) copies the descriptions of subjects and files from those
six commons into one set of tables and records which subject is which. The December release
has about 245,000 subjects and 4 million files. Going by the file sizes it lists, those
files add up to roughly 13 petabytes. The descriptions fit in about 260 megabytes, so
finding data is a laptop-sized problem even when analyzing it is not.

Most subjects, 92 percent, are in a single commons. The overlap is where it gets
interesting, and 2,130 subjects have records in the genomic, proteomic *and* imaging
commons.

CDA links records, but it doesn't settle their disagreements, which I think is the right
call. Every clinical observation keeps its source. For that same CPTAC patient, one commons
says "renal cell carcinoma", another says "clear cell adenocarcinoma", and a third says only
that there was a malignant neoplasm. Some rows list the patient as alive and others as dead,
perhaps because they were recorded at different times. Somebody has to decide what to do
about that, and it should be the person who knows the question.

## Architecture

CDA has a public web interface for programs (an API) and a Python client,
[cdapython](https://github.com/CancerDataAggregator/cdapython). Both are the right choice
for looking something up in the current data. I wanted two other things: joins and counts
across entire tables, and a cohort that would be the same a year from now. The API only
serves the current release.

So the package works from a snapshot (see [](#fig-architecture)). For each CDA release, a
script pulls the subject, observation, treatment, project and file tables through the API
and compares the row counts with CDA's own. It then writes the tables as Parquet, a compact
file format that most data tools can read. The files are
[on Hugging Face](https://huggingface.co/datasets/seandavis/cda), one version per release,
where Python and SQL users can read them too. The R package downloads a release once, checks
it, and opens it in DuckDB, a small database that runs inside the R session.

<div class="wide">

![Diagram. Six NCI commons feed descriptions to the Cancer Data Aggregator. The package takes a snapshot of each release and queries it on the user's computer. The resulting identifiers go to download tools, which fetch the data files from the commons.](./architecture.svg)

Figure: Descriptions (solid arrows) and data files (dashed arrow) take separate routes. {#fig-architecture}

</div>

The package stops at identifiers on purpose. The data files stay where NCI keeps them, under
the same access rules, and other tools already fetch them well:
[GenomicDataCommons](https://bioconductor.org/packages/GenomicDataCommons/) for GDC, for
example, or [idc-index](https://github.com/ImagingDataCommons/idc-index) for images.

## Use cases

### RNA and protein in kidney cancer

Many studies of tumor metabolism measure RNA and infer what the proteins are doing. CPTAC
measured both in clear cell kidney cancer and found that the inference fails for oxidative
phosphorylation, the main energy-producing pathway in mitochondria: the proteins fall in
tumors while most of the RNA does not [@clark2019ccrcc].

The RNA is in GDC and the protein is in PDC, so this makes a good test of linking the two. In
the 65 patients with usable tumor and normal samples for both, the drop in these proteins was
larger than the drop in their RNA in every one ([](#fig-kidney)). Genes for glycolysis, which
breaks down sugar, went up in both. An RNA-only study would have seen the glycolysis half of
the story and missed most of the rest.

![Scatter plot of protein change against RNA change for about 1,000 genes. Genes for oxidative phosphorylation cluster below the line of equal change, with protein lower than RNA. Glycolysis genes are mostly up in both.](./kidney.png)

Figure: Median change from normal tissue to tumor in 65 patients with clear cell kidney cancer. Each point is a gene. *CA9* is a familiar marker of these tumors. RNA from GDC, protein from PDC, both from CPTAC. {#fig-kidney}

This is a check against a published result in the same patients, and not a new finding.

### Bone cancer in dogs and people

Osteosarcoma is far more common in dogs than in people, and the tumors are similar enough
that studies in pet dogs can inform treatment in children. That similarity extends to gene
expression, as we found some years ago [@paoloni2009canine]. CDA puts both species in the same table,
with 722 dogs and 309 people carrying the diagnosis.

It's also a good example of what an index can't do. Only one of the 309 people has an age in
CDA, but GDC has an age at diagnosis for 305 of them. When something is missing from CDA,
the source is worth checking before giving up on it.

## Limitations

A CDA subject is a record, and usually a patient, but not always. The CPTAC kidney study has
14 "human subjects" that are quality-control samples and cell lines. Labels vary too: stages
include both "Stage II" and "Stage 2". Any count from CDA is a list of candidates until
somebody has looked at it.

Matching identifiers aren't proof of matching tissue, either. The authors of the kidney paper
excluded one normal sample because its RNA and protein didn't agree, although its identifiers
did. CDA links patients, and linking samples is still up to the analyst.

Finally, both the package and the snapshot are unofficial. NCI doesn't run or endorse them,
and the credit for the hard part, linking the records, belongs to the CDA team and to the
people who maintain each commons.

## Availability

The package is [on GitHub](https://github.com/seandavi/CancerDataAggregator) under an MIT
license, and I plan to submit it to Bioconductor. The
[documentation](https://seandavi.github.io/CancerDataAggregator/) includes a
[longer guide to the commons](https://seandavi.github.io/CancerDataAggregator/articles/crdc.html),
the full [kidney cancer analysis](https://seandavi.github.io/CancerDataAggregator/articles/kidney.html),
and an article on
[building Bioconductor objects](https://seandavi.github.io/CancerDataAggregator/articles/bioconductor.html)
from the results. It's early, and functions may still change. If you have a question that
crosses these repositories, or find something wrong,
[an issue](https://github.com/seandavi/CancerDataAggregator/issues) is the best way to
reach me.
