# How topic priority is decided

Each topic is labelled **High / Medium / Low priority** (`imp` 3 / 2 / 1 in the data) with a one-line reason (`prw`).

score = 0.20 x category weight + 0.50 x headline-grade + 0.30 x PYQ match

* **Category weight** - share of the 181 Current Affairs PYQs (SSC CGL 2026 Tier-1 e-book) that came from the topic's chapter (Appointments 27%, Science & Tech 17%, International 14% ...). Categories that have no PYQ chapter of their own (Days, States, Economy, Summits ...) borrow a related chapter at a reduced factor, or 0 for Days and Obituaries.
* **Headline-grade** - judged while writing each topic: national/international events, big appointments, awards, rankings with India's rank, schemes with outlay, defence/ISRO milestones.
* **PYQ match** - an actual PYQ is textually matched to the topic (`pyq` list).

Cut-offs are percentiles (top 20% High, next 42% Medium, rest Low) and are stored in `data/trends.json` (`priorityCuts`) so later months use the same scale. Recency is deliberately **not** a factor: the PYQ set references years back to 2001.

Outside signals (coaching-site exam analyses) are summarised on the Analytics > Exam trends page with links; they are a soft cross-check only, not official data.
