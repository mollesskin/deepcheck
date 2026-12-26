# AI Use Log

## Tool
Claude (Anthropic), chat interface.

## Who and when
Moldir Omar, 14–20 December 2026.

## Purpose
Claude was used as an assistant for project documentation:
- explaining assignment requirements;
- organising the team's existing materials (pilot report, Project Charter,
  survey results, instructor feedback) into the structure each assignment requires;
- drafting report text in English, which the team then reviewed and edited;
- checking DOIs and links of the selected sources;
- discussing and refining product feature ideas proposed by the team.

## Affected parts
- PA1, Problem Definition and Related Work: all sections (draft text), comparison matrix,
  objectives, scope and success criteria.

## Key prompt
"I am sending all the important project files (assignment, pilot report, Project Charter,
instructor feedback). Please organise them into a report that meets the assignment
requirements."

Follow-up requests asked Claude to explain the requirements, rewrite objectives after
instructor feedback, update the report to the team's final feature list, and translate
the assignment text.

## What the team did itself
- Project idea, final feature list, technical decisions and division of work.
- The October pilot: code, model training and its experimental results.
  For the code added after 19 December 2026 see the section below.
- Survey and user discussions.
- Review and editing of all text; every reference, DOI and number was checked
  against the original source.

# AI Use Log: code of version 1.0

## Tool
Claude Code (Anthropic), desktop app.

## Who and when
Moldir Omar, Nurai Nariman, Ayaulym Talgatova, from 19 December 2026.

## Purpose
Claude wrote most of the code of version 1.0 at the team's request. The team described
what was needed, chose between options, looked at the result and asked for changes.

## Affected parts
- backend: three detectors with a majority vote, explanation, website check, heat map,
  video frames, call transcript analysis;
- frontend: page design, texts in three languages, photo, video, website and call checks;
- Chrome extension, start scripts, Dockerfile, evaluation script, README;
- mascot and logo.

The three detectors are ready-made models from Hugging Face. We did not train them.

## How the code gets into this repository
The first full version was made as a draft outside this repository. From 28 December 2026
we add it part by part. Before a part is merged, its owner reads the code, runs it,
fixes what is wrong and can explain it; another team member reviews the pull request.
Commits with such code have the line "Co-Authored-By: Claude".

## What the team did itself
- Idea, audience, feature list, choice of design and texts.
- Each owner reads, runs and fixes their part before merging; the changes are visible in the pull requests.
- Moldir: test photos (46 real, 119 AI) and the first baseline measurement on 24 December 2026.
