# Diverge · From ten words to a score

**A project handbook for learning, explaining and extending the local application**
Implementation reviewed 13 December 2026 · GloVe Wiki Gigaword 100D · scoring version 1

> Why does changing the order of ten words change one score and leave another untouched? Answer that question and you understand the most important design decision in Diverge.

Start with [the experiment](#experiment) if you have five minutes. For a code walkthrough, follow [one request](#request) with the linked files open. For a project presentation, start with [the origin](#origin) and finish with [what the evidence supports](#evidence).

| Part | Question |
|---|---|
| [1. Origin](#origin) | Where did the idea come from, and what makes it worth building? |
| [2. Experiment](#experiment) | What can I reproduce on my laptop? |
| [3. Research](#research) | How does this differ from the published task? |
| [4. System design](#design) | What runs where, and what gets stored? |
| [5. Preparing the model](#prepare) | How do we turn a large download into a small lookup file? |
| [6. Following one request](#request) | What happens after I press Calculate? |
| [7. Mathematics](#math) | Where does every number come from? |
| [8. Modes and history](#modes) | How can one model power four games? |
| [9. Charts](#charts) | What can I infer from a colorful square or a nearby dot? |
| [10. Implementation problems](#problems) | What can go wrong, and what would fix it? |
| [11. Performance and scaling](#scale) | What gets expensive as the project grows? |
| [12. Verification](#tests) | How do I know the code and the idea work? |
| [13. Future work](#future) | Which experiments could improve it without adding clutter? |
| [14. Evidence](#evidence) | How should I explain this in an interview? |
| [15. Reading list](#reading) | Which papers, articles and code should I read next? |

<a id="origin"></a>
## 1. The idea and its development

### A first-person account you can adapt

This is a draft based on the original project brief and decisions made during development. Personal experiences and motivations beyond that record are yours to add.

> I started with a question. If someone gives me ten random words, can I tell how creative the combination is? I tried making that question more precise. Ten fruits have something obvious in common. A fruit, a force of nature and a political system are harder to group together. Could a computer measure that difference and show me why it gave a particular answer?
>
> I changed the challenge from supplying random words to deliberately choosing words that feel unrelated. That gives the player a decision to make. I wanted the result to run on my own laptop, with no hosting, accounts or sharing. I built the calculation first and added the website once I could test it in a terminal.
>
> The most interesting part became explaining the number. I can inspect every pair, find the word that stands apart, then play a different game with the same words. In Word Bridge, I try to make each step feel natural even when the endpoints are very different.

### Why the idea is useful

- **A simple question leads to an inspectable calculation.** A player can challenge an unexpected result by looking up exactly which pairs affected it.
- **It separates two kinds of thinking.** A whole list can cover many topics while each step between neighboring words remains small. The experiment below demonstrates that distinction.
- **It makes a model's limits visible.** A person can explain which meaning of “bank” they intended. A single stored vector cannot ask them. Disagreement is material for investigation.
- **The engineering has a clear purpose.** Filtering vocabulary once reduces runtime memory. Local storage lets players return to a result without a user account.

The central claim is deliberately narrow. Diverge estimates **how far apart a set of English nouns appears in one model of language**. It has no validated interpretation as an IQ score, a personality label, a population rank or a measure of someone's creative potential.

<a id="experiment"></a>
## 2. A five-minute experiment

Run commands from the [Diverge directory](../). An existing installation only needs the launch command. On a fresh installation, run [setup.sh](../setup.sh) once with internet access and Python 3.11 or later.

```bash
cd Diverge
./run.sh
```

Open [the local challenge](http://127.0.0.1:8000/#challenge). Leave the terminal running. Ctrl+C stops the service. Use the same browser profile and address each time to see its history. To avoid influencing a first attempt, try your own words before reading the examples.

### Experiment A · Topic variety

Paste each line separately into Classic. These figures came from the installed model through the Python scorer.

```text
apple mango banana orange grape papaya strawberry pineapple cherry watermelon
apple gravity democracy volcano silence telescope nostalgia oxygen pyramid algorithm
```

| List | Sum of 45 raw distances | Score | Closest | Farthest |
|---|---:|---:|---|---|
| Fruit | 20.387935 | 45.31 | mango + papaya | orange + papaya |
| Mixed | 38.269895 | 85.04 | gravity + oxygen | volcano + algorithm |

The second score is higher by about 39.74 using unrounded values. A player might expect two other words to be closest. The model reflects patterns in its training text. These two lists are sanity checks, with no claim that every mixed list beats every related list.

### Experiment B · Change order and nothing else

Choose Word Bridge with **ocean** and **algorithm** fixed. Paste the eight middle words into the first editable field. Try the second line with the same endpoints.

```text
water cloud sky star space planet telescope science
telescope cloud sky star space planet water science
```

| Arrangement | Classic with all ten words | Word Bridge |
|---|---:|---:|
| First chain | 64.87 | 53.93 |
| Swap water and telescope | 64.87 | 60.47 |

Classic still sees exactly the same 45 pairs. In the bridge, ocean now leads directly to telescope. Four of the nine links changed. Every unchanged link still contributes exactly what it did before. The first path wins because the goal is a lower average step. Reversing the entire chain would preserve the same nine undirected links.

### Terminal shortcut

```bash
.venv/bin/python diverge.py apple gravity democracy volcano silence telescope nostalgia oxygen pyramid algorithm
```

The terminal reports the all-pairs score and contributions. The website handles game rules, time limits and history. See [the setup notes](../README.md) for installation.

<a id="research"></a>
## 3. The scientific starting point

Olson and colleagues studied whether people who generate semantically distant words also perform differently on other tasks associated with divergent thinking. Their [2021 paper](https://pubmed.ncbi.nlm.nih.gov/34140408/) reports associations across participants. An association in a study cannot diagnose an individual player. The research supplies a useful comparison for the original ten-word idea. The project record does not establish that reading the paper triggered the idea.

| Decision | [Published task's reference code](https://github.com/jayolson/divergent-association-task/blob/main/dat.py) | Diverge today |
|---|---|---|
| Words considered | First seven valid unique words by default | Require all ten |
| Comparisons | 7 × 6 ÷ 2 = 21 | 10 × 9 ÷ 2 = 45 for Classic |
| Representation | Default GloVe 840B, 300 dimensions | Wiki Gigaword, 100 dimensions |
| Vocabulary | Reference dictionary and cleaning rules | Selected WordNet nouns and GloVe coverage |
| Other games | Outside the reference calculation | Reverse, Speed and Bridge use custom rules |

Using all ten makes every accepted entry matter. A smaller model makes local use practical. Both choices can change scores. Published norms, cutoffs and percentiles cannot be imported. Reproducing the study would require matching its instructions, preprocessing, model, scoring and evaluation population.

<a id="design"></a>
## 4. System design

### Two different moments in the life of the system

```text
ONE-TIME SETUP, internet required
  setup.sh -> Python environment and dependencies
           -> prepare.py
                WordNet noun records + exceptions ─┐
                GloVe compressed vectors ──────────┴─> data/nouns.sqlite
           -> Python tests

EACH VISIT, local only
  browser at 127.0.0.1:8000
      │ GET page, CSS, scripts and illustration
      │ POST ten words as JSON
      ▼
  Uvicorn -> FastAPI routes -> diverge.analyze()
                                    │ read selected nouns and vectors
                                    ▼
                              data/nouns.sqlite
                                    │
                     normalize -> compare -> summarize
      ◀──────────── JSON response ──┘
  browser -> mode-specific result -> localStorage in this browser
          -> heatmap and approximate map
```

Uvicorn listens for connections. FastAPI directs requests to functions. Pydantic checks the shape of the submitted data. Python's standard library handles the math and SQLite reads. HTML gives the page structure, CSS supplies the visual style and ordinary JavaScript handles actions. No GPU, cloud model, frontend build step, React, NumPy or external scoring API is required.

### File map and reading order

| File | Find this first | Responsibility |
|---|---|---|
| [diverge.py](../diverge.py) | `analyze`, `unit`, `score` | Validation, vector arithmetic, terminal entry point |
| [prepare.py](../prepare.py) | `fetch`, `compile_index` | Downloads and constructs the local vocabulary |
| [api.py](../api.py) | `evaluate`, `analyze_submission`, `asset` | Translates HTTP requests and serves an explicit list of files |
| [web/index.html](../web/index.html) | `data-page`, `mode`, `explorer` | Six sections for Home, Challenge, Results, History, How it works and About |
| [web/app.js](../web/app.js) | `submitWords`, `saveResult`, `render` | Inputs, timer, rules, navigation and browser history |
| [web/explore.js](../web/explore.js) | `project`, `layout`, `exploreResult` | Projection, selection, dragging and heatmap |
| [web/style.css](../web/style.css) and [planet.svg](../web/planet.svg) | `.split`, `.plots`, `#sky` | Responsive layouts and local illustration inspired by [the supplied reference](../ui_design_idea.png) |
| [setup.sh](../setup.sh) and [run.sh](../run.sh) | Environment setup and server command | Installation versus everyday launch |
| [test_diverge.py](../test_diverge.py), [test_modes.cjs](../test_modes.cjs), [test_explore.cjs](../test_explore.cjs) | Assertions | Examples of behavior that should survive changes |

### Boundaries and privacy

- **Server disk** contains model data, code and dependencies. The application has no table for submissions. SQLite is opened read-only during scoring. The server process still sees the words while processing a request.
- **Browser storage** holds completed attempts, including original words and scores. Anyone using the same profile at the same origin can see them. A different port, hostname or profile can make history appear missing. Use History → Clear history to remove Diverge's saved attempts.
- **Browser memory** holds drafts, the timer, map positions and any results that could not be persisted. Refreshing can discard these. A result address refers to an identifier stored locally. Opening it on another machine cannot retrieve the result.
- **Network** is needed for first-time downloads. Normal play uses the loopback address. The run script disables access logs. Keep the service bound to this computer. It has no public-user authentication or access control.

<a id="prepare"></a>
## 5. How the model gets into the application

### What GloVe learned

Imagine reading millions of sentences and counting which words occur near one another. Two words can be related even when they rarely appear together if they appear near similar surrounding words. GloVe learns a compact representation of those patterns. The result for one word is a **vector**, here an ordered list of 100 numbers. Individual positions do not have simple assigned meanings such as “fruit” or “technology.”

For readers who want the original training mathematics, the [GloVe paper](https://aclanthology.org/D14-1162/) describes a weighted least-squares objective. One way to write it is

```text
J = Σ over observed (i,j) of f(Xij) × (wi · context_j + bi + context_bias_j − log Xij)²
```

Here Xij counts weighted co-occurrences. The two vectors represent the target and context words. Bias terms account for broad frequency effects. The weighting function reduces the influence of very sparse counts and stops increasing beyond a threshold. Training adjusted these parameters to reduce J. **Diverge downloads the result of that work.** It never trains on player submissions. This training objective is separate from the cosine calculation used during play.

### Why use a second resource?

WordNet supplies dictionary information including noun forms and exceptions. GloVe supplies the numbers for comparison. A dictionary can recognize a valid noun even when this GloVe release lacks a vector. Conversely, a token in a training corpus might be a name or abbreviation that the game should reject. The two checks answer different questions.

### Building the index, step by step

1. The setup script creates a virtual environment and installs FastAPI, Uvicorn and HTTPX. HTTPX is used in tests. The setup uses version ranges, so two installations can resolve different dependency releases.
2. `fetch` downloads missing archives to temporary files and checks expected MD5 values, including for cached files. These checks help identify accidental corruption. They provide limited assurance about provenance.
3. `compile_index` reads WordNet's `data.noun`. Each record groups words for one meaning. It keeps lowercase alphabetic entries, collapsing multiple senses into one word. It also reads `noun.exc` for exceptional forms such as mice.
4. The importer streams the GloVe archive line by line. It checks for 100 dimensions, normalizes vectors for matching words and packs each as 100 little-endian 32-bit floating-point values. One vector needs 400 bytes.
5. The script checks the record count against the archive header and requires some matches. It builds a temporary database and replaces the working file after a successful build. There is no need to load 400,000 vectors for each game.

| SQLite object | Contents | Reason |
|---|---|---|
| `nouns(word TEXT PRIMARY KEY, vector BLOB)` | One selected noun and optional binary vector | A missing row and a row with NULL vector produce different messages |
| `exceptions(form TEXT, lemma TEXT)` | Irregular spellings and possible base forms | Allows an irregular plural to map to a noun |
| `forms` index | Lookup by exception spelling | Avoids scanning every exception for each word |

### What is actually installed

| Measurement | Observed value |
|---|---:|
| [GloVe archive](https://github.com/piskvorky/gensim-data) | 134,300,434 bytes |
| [WordNet archive](https://github.com/nltk/nltk_data/blob/gh-pages/index.xml) | 10,775,600 bytes |
| Selected noun entries | 41,492 |
| Entries with vectors | 29,596 |
| Entries without vectors | 11,896 |
| Vector payload alone | 11,838,400 bytes |
| Whole SQLite file | 16,412,672 bytes, about 15.65 MiB |

The vector coverage is about 71.33% of this filtered noun inventory. This does **not** predict the percentage of player submissions that will succeed. Common words and rare words are unlikely to be entered equally often. The database size excludes the downloaded archives and Python environment.

<a id="request"></a>
## 6. Follow one request from the browser to Python

The input form counts filled fields. A full counter means ten slots contain text. Only the server verifies that the words are usable. The browser can paste a list separated by commas, spaces or semicolons.

```json
{
  "words": ["apple", "gravity", "democracy", "volcano", "silence",
            "telescope", "nostalgia", "oxygen", "pyramid", "algorithm"]
}
```

| Method and path | Expected behavior |
|---|---|
| GET / | Returns the HTML shell for all six pages |
| GET /assets/{name} | Serves an allowed asset, otherwise 404 |
| GET /api/v1/health | Scores a known ten-word list and returns readiness on success |
| POST /api/v1/validate | Checks the list and returns original words, normalized forms and versions |
| POST /api/v1/analyze | Repeats validation and returns full analysis |

The normal form sends one analysis request. The mode is a browser decision. The server receives the same shape of request for all four modes.

### The validation path

1. Require ten strings. Strip outer spaces, lowercase each and require alphabetic ASCII characters. Phrases, punctuation, digits and accented spellings fail the current rule.
2. Query exceptions. Otherwise try suffix replacements before the original spelling. For instance, apples can become apple. A **lemma** is the base spelling used for lookup.
3. Find a noun. The first lookup that finds a noun row wins. Reject duplicate normalized forms, including apple and apples together.
4. If the noun exists without a vector, report missing model coverage. The player can replace just that word. Never silently drop it.
5. Unpack the vectors. Keep both original and normalized words in the response. The interface generally labels items with original words.

A semantic validation error returns HTTP 422. For a repeated final word, the response can look like this.

```json
{"detail":{"9":"Repeated noun. Choose another word."}}
```

The API numbers fields from zero. The tenth field is index 9. Request-shape errors from Pydantic have a different detail structure. If the database cannot be opened or an invalid vector is encountered, the service returns 503. The browser uses a ten-second timeout and keeps the input visible on failure.

### Read the successful response

| Field | Meaning |
|---|---|
| words, normalized | Input labels and actual lookup spellings |
| model, scoring_version | Model name and formula version |
| score | Unrounded all-pairs score, even for a Bridge request |
| matrix | Ten rows of ten raw distances in input order |
| pairs | 45 entries with zero-based i, j and raw distance |
| closest, farthest | Arrays retaining ties at the two extremes |
| contributions | One average scaled distance per input word |

With the server running, inspect the real JSON without touching browser history.

```bash
curl -sS http://127.0.0.1:8000/api/v1/analyze \
  -H 'Content-Type: application/json' \
  -d '{"words":["apple","gravity","democracy","volcano","silence","telescope","nostalgia","oxygen","pyramid","algorithm"]}' \
  | .venv/bin/python -m json.tool
```

<a id="math"></a>
## 7. The mathematics, from two arrows to ten words

### Step 1 · Compare direction

Think of a vector as an arrow. We care about how closely two arrows point in the same direction. We give each arrow length one so that a long arrow does not dominate.

```text
Length of v      = √(v₁² + v₂² + ... + v₁₀₀²)
Unit vector u    = v / length(v)
Similarity(i,j)  = uᵢ · uⱼ = sum of corresponding products
Distance(i,j)    = 1 − similarity(i,j)
```

Take two invented 2D vectors A = (3,4) and B = (4,3). Both have length 5. The unit vectors are (0.6,0.8) and (0.8,0.6). Their dot product is 0.48 + 0.48 = 0.96. Distance is 0.04. The heatmap scale gives 4. The same operations apply across 100 coordinates in the app.

| Directions | Similarity | Raw distance | Distance × 100 |
|---|---:|---:|---:|
| Identical | 1 | 0 | 0 |
| At right angles | 0 | 1 | 100 |
| Opposite | −1 | 2 | 200 |

Opposite directions are a geometric extreme. Ordinary antonyms can be close in a language model because they occur in similar contexts. “Hot” and “cold” can both appear near “weather.” Shared context is broader than synonymy.

In [the scorer](../diverge.py), `math.hypot` computes length. Zero and nonfinite lengths are rejected. Vectors are normalized again after reading the packed file to compensate for rounding. `math.fsum` reduces summation error, and the code bounds similarity to [−1, 1] to contain numerical drift. Rounding happens when displaying results.

### Step 2 · Avoid counting pairs twice

The first word has nine other words to compare against. The second has eight new ones. Continue down to one.

```text
9 + 8 + ... + 1 = 10 × 9 / 2 = 45
```

The matrix has 100 cells. Ten are self-comparisons with distance zero. The other 90 cells are mirror images across the diagonal. Only 45 are unique. The scorer computes each once using combinations and writes both symmetric cells.

### Step 3 · Turn distances into a list score

```text
S = 100 × sum of D(i,j) for all i < j / 45
  = 100 × 38.2698946646 / 45
  = 85.0442103658
  ≈ 85.04
```

For the mixed example, gravity and oxygen have raw distance 0.500301, displayed as 50.03 in the comparison panel. Volcano and algorithm have raw distance 1.058802, displayed as 105.88. The heatmap cells round to integers, while the selected comparison retains two decimal places. **85.04 is a scaled distance.** A percentage or percentile would require a different definition and supporting data.

### Step 4 · Explain each word

```text
C(i) = 100 × sum of its nine distances / 9
```

Apple scores 88.76 within the mixed list and 51.93 within the fruit list. The stored apple vector is identical. Its neighbors changed. A high value means the word sits relatively far from this particular set.

A useful test follows immediately. Every unique distance appears twice when summing all ten rows. Averaging the ten contributions divides by 90, canceling that double count. Consequently the mean contribution equals the all-pairs score. Use unrounded numbers when checking this identity. It does not generally hold for the nine-link Bridge result.

### Optional deeper math · A tighter upper bound

One pair can reach 200, but a group of ten unit vectors cannot all point opposite to one another. Expand the squared length of their sum.

```text
||Σu||² = n + 2 × Σ(i<j) uᵢ·uⱼ
S       = 100 × (n² − ||Σu||²) / [n(n−1)]
```

Since squared length cannot be negative, the theoretical all-pairs ceiling for ten is 100 × 10/9, approximately **111.11**. Five identical arrows pointing one way and five pointing the opposite way achieve the mathematical bound in a synthetic test. Actual noun vectors and the game's uniqueness rule may keep real results well below it. This also explains how a score can exceed 100. The bound does not apply to Bridge, which uses only adjacent pairs.

This identity suggests a faster way to compute a single overall score for very large lists. Diverge deliberately computes the pairs because the interface explains them individually.

<a id="modes"></a>
## 8. Four games from the same calculation

| Mode | What changes | What determines success |
|---|---|---|
| Classic | No added rule | Higher all-pairs score |
| Reverse Challenge | Instructions and interpretation | Lower all-pairs score. A 45 stays 45 |
| Speed Challenge | Player starts a 60-second round | Higher all-pairs score for a complete valid list within the round |
| Word Bridge | Endpoints fixed, eight connecting nouns supplied | Lower mean distance across consecutive links |

### Word Bridge in detail

The current endpoint pairs are ocean → algorithm, volcano → nostalgia, pyramid → silence and telescope → apple. New pair cycles through this hand-selected list. Paste only the eight connecting words. The endpoint fields are read-only. Ten unique nouns are still required.

```text
Bridge = 100 × [D(1,2) + D(2,3) + ... + D(9,10)] / 9
```

The first chain from Experiment B produces these scaled steps. Values below are rounded individually for reading.

| Step | Distance × 100 |
|---|---:|
| Ocean → water | 36.75 |
| Water → cloud | 52.27 |
| Cloud → sky | 38.01 |
| Sky → star | 48.98 |
| Star → space | 56.81 |
| Space → planet | 41.28 |
| Planet → telescope | 57.37 |
| Telescope → science | 68.26 |
| Science → algorithm | 85.66 |

The last jump is the largest. A player could try a different eighth connecting noun and compare the last two steps. A low mean can still hide a large jump. A future experiment could report the largest step alongside the mean without changing the rules.

In [app.js](../web/app.js), `bridgeLinks` takes the cells immediately above the diagonal. `saveResult` substitutes the bridge mean for the displayed and stored score. The server still calculates 45 pairs. The word breakdown and charts still use all pairs.

### Timer and navigation

Speed begins only after Start. The code stores a deadline and checks the remaining time about every 200 milliseconds. It derives seconds from the clock so a delayed callback does not simply add extra seconds to the countdown. A full list is submitted at expiry. Missing words end the round without a result. Errors on an early submission can be corrected while time remains. Leaving the challenge ends an active round. Browser timing is appropriate for personal practice. A player controls the clock and JavaScript, so it cannot certify a competitive result.

Navigation uses URL fragments such as `#challenge` and `#results/<id>`. A hash change tells `render` which section to display, allowing normal browser Back and Forward. Completed attempts are serialized under `diverge.attempts.v1`. The saved record includes a random identifier, timestamp, mode, original words, score, extreme pairs, contributions, matrix and model/scoring versions. It omits the normalized forms and full pair array.

New charts use the saved matrix. Older records without one trigger a local analysis. The script compares the model name, scoring version and score before showing reconstructed charts. Matching a score alone cannot prove every pair is identical. A future version should record the exact model and dictionary fingerprints.

<a id="charts"></a>
## 9. Understanding the visuals

### Heatmap

Each row and column is one word. Cross the row for apple with the column for gravity to look up their distance. The diagonal displays dashes. Both triangles contain the same values. A fixed scale means the color for a given distance remains comparable between attempts. The five color stops represent scaled distances 0, 50, 100, 150 and 200. Colors between stops are interpolated.

Hovering, tapping or focusing a square selects the pair. The side list sorts the remaining nine words by the selected word's original distance. Use the number to settle a close comparison. Two cells can have the same rounded label and still differ.

### Semantic Universe

A screen provides two coordinates per point. The model provides 100 per word. [explore.js](../web/explore.js) starts with the calculated distances and searches for an arrangement of ten points whose on-screen distances resemble them. This family of methods is called **multidimensional scaling**, or MDS.

```text
Error = Σ over pairs (screen distance between two points − target distance)²
```

1. Start with ten pseudo-random positions. A fixed seed makes the sequence repeatable for the same ordered input.
2. For each point, use the direction from every other point and the target separation to update its coordinates. A tiny minimum denominator prevents division by zero.
3. Repeat for 120 iterations per starting arrangement. Try eight starts and keep the one with the smallest error. The implementation sums both directions, which doubles the error value but preserves which layout wins.
4. Scale the best layout into a 760 × 560 coordinate area. Move labels onto available positions to reduce overlap. This introduces additional distortion.
5. Draw selectable word buttons and SVG lines. Moving a word changes coordinates in the browser. Reset reconstructs the initial layout.

Many sets of 45 target distances cannot fit exactly in two dimensions. Cosine distance also need not obey the triangle inequality. The diagram is an aid for exploration. The matrix is the authoritative numerical record. Neither left/right nor top/bottom has an assigned meaning. A long line after dragging is no evidence of semantic difference.

<a id="problems"></a>
## 10. Implementation problems and how to investigate them

### Actual issues encountered or reproduced

| Observation | Explanation | Response or next fix |
|---|---|---|
| Early downloads failed in a network-restricted workspace | The archives and dependencies were unavailable there | One-time local setup separates downloading from daily offline play |
| Real HTTP listener could not run in the restricted test environment | Socket creation was blocked | Python tests send requests directly to the app in memory. They verify routing and data handling. A real browser check remains separate |
| Original attempts had no matrix | Early history saved the score and highlights | Rebuild locally when compatible. Preserve the old displayed score if reconstruction fails |
| `physics` became `physic` and `species` became `specie` in this installation | The suffix candidate may be accepted before the entered spelling | Build a regression list of ambiguous nouns, inspect both entries and introduce narrow exceptions. Check plural duplicate handling after each fix |
| `axes` became `ax` | A spelling may correspond to multiple base nouns | Show the selected base form before relying on the score. Consider a choice for genuinely ambiguous words |
| `mice` became `mouse` | WordNet exception lookup worked | Keep this case when improving the simpler suffix rules |

A tempting fix is to always prefer the exact spelling. That can make apple and apples count as distinct when both forms appear as nouns. Test both false merges and missed duplicates before changing the ordering.

### Other limits to investigate

- **Multiple meanings.** The model has one vector for bank. It cannot know whether the player intended a riverbank or a financial institution. A meaningful comparison would ask players to describe their intended senses and examine disagreements.
- **Vocabulary bias.** The dictionary filter excludes multiword and accented forms. Training text may underrepresent regional vocabulary or contain social stereotypes. Coverage and judgment quality need separate measurements.
- **Missing provenance.** The SQLite index has no metadata table tying it to the preprocessing code and archive hashes. Store these with a schema version before changing the data. Verify them at startup to avoid displaying an incorrect model label.
- **Coverage versus readiness.** Passing the health check confirms one known list works. It cannot detect every damaged row or incorrect lemma. Add an integrity check and compare vocabulary counts during setup.
- **Browser storage pressure.** Every save rewrites the history array. A full or unavailable store can leave new results in memory only. The results view warns about this. Two tabs writing at once can overwrite each other's changes.
- **Testing boundaries.** A simulated DOM can exercise event handlers but cannot detect clipped labels, bad focus visibility or a small phone's touch behavior. Include manual checks before claiming device support.

### Quick troubleshooting

| Symptom | Check first |
|---|---|
| Page cannot be reached | Confirm the terminal running ./run.sh is still open and the address uses 127.0.0.1 and port 8000 |
| Port already in use | Check whether a previous instance is still serving the site before starting another |
| Model unavailable | Check data/nouns.sqlite and the output of the setup tests. Rebuild with bash setup.sh if incomplete |
| Checksum mismatch | Identify the exact archive named by the error and verify its source before replacing the failed download |
| A real word fails | Inspect the validation message. A missing noun, absent vector and duplicate base form require different fixes |
| Old attempts seem gone | Confirm the same browser profile, hostname and port. Check private browsing or cleared storage |
| Bridge score disagrees with the API | Compare the nine adjacent cells. The API always returns the all-pairs aggregate |
| Map looks inconsistent | Reset the map and inspect the precise heatmap comparison for the same pair |

<a id="scale"></a>
## 11. Performance and scaling

### Local measurements

A Linux Python process performed one warm-up and then 500 calls to `analyze` with the same mixed list. The following figures describe one run. Repeated queries benefit from operating-system file caching. These figures exclude browser rendering, HTTP, server startup, setup and other devices.

| Metric | Observed |
|---|---:|
| Median warm call | 0.444 ms |
| 95th percentile warm call | 0.500 ms |
| Peak resident memory for this Python process | 24,120 KiB, about 23.55 MiB |

Median means half the measured calls finished at or below roughly this time. The 95th percentile summarizes the slower end. Peak resident memory includes Python and the imported modules. It does not tell us the RAM consumed by the full server plus browser. The following experiment reproduces the measurement method, with results that depend on your machine.

```bash
.venv/bin/python - <<'PY'
from diverge import analyze
import time, statistics, resource
words = 'apple gravity democracy volcano silence telescope nostalgia oxygen pyramid algorithm'.split()
analyze(words)
times = []
for _ in range(500):
    start = time.perf_counter()
    analyze(words)
    times.append((time.perf_counter() - start) * 1000)
print('Median ms', statistics.median(times))
print('p95 ms', sorted(times)[474])
print('Linux peak KiB', resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
PY
```

### What grows with what?

Let n be the number of words, d the vector length, V the vocabulary size, H the number of saved attempts and I the total projection iterations. Today n=10, d=100 and I=960. These are fixed in the running application. The estimates below are useful when considering a redesign.

| Work | Approximate growth | Explanation |
|---|---|---|
| Prepare the model | Proportional to archive bytes read plus indexed writes | The full archive must be scanned once. Only selected vectors are unpacked and written |
| Lookup | O(n log V + nd) for bounded candidates | Indexed queries plus decoding vectors |
| Score all pairs | O(n²d) | 45 dot products with 100 coordinate products each today |
| Store active calculation | O(nd + n²) | Vectors, matrix and pair records |
| Search map positions | O(I n²) | Repeated pair updates in the browser, plus a separate label-placement pass |
| Heatmap | O(n²) | A cell for each row and column |
| Read or rewrite history | O(Hn²) with saved matrices | JSON parsing and serialization involve the whole array |

| Hypothetical words | Distinct pairs | Heatmap cells |
|---:|---:|---:|
| 10 | 45 | 100 |
| 100 | 4,950 | 10,000 |
| 1,000 | 499,500 | 1,000,000 |

At 1,000 words, drawing one million cells would be a substantial interface problem regardless of scorer speed. Increasing n requires changes to validation, fixed denominators, chart layout, tests and the meaning of scores. The current game intentionally stays at ten.

### A scaling plan that keeps the project local

1. **Measure before optimizing.** Time cold start, warm requests with varied lists, complete page rendering and memory for the server and browser separately. Include error cases and measure with a long history.
2. **If history becomes slow**, store one record per attempt in IndexedDB, an on-device browser database. Load a page of summaries at a time. Store only 45 unique distances and rebuild the mirror cells if storage is a concern. Version the format and verify old attempts before switching.
3. **If the map blocks interaction**, move projection to a browser worker. Keep scoring and the table available if the map fails. For larger lists, show a selected neighborhood or a portion of the table.
4. **If vocabulary becomes the bottleneck**, measure the hit rate and disk reads before introducing a bounded cache. Avoid caching submitted lists. A larger archive mainly increases setup time and disk usage when runtime reads remain selective.
5. **If many simultaneous local requests appear**, profile the asynchronous routes. They currently call synchronous math and SQLite code directly, which occupies the event loop during each calculation. Moving work into a bounded worker pool can help responsiveness if measurements warrant it. Extra processes consume additional memory.

The current design deliberately has no cloud service, distributed queue, login or public leaderboard. A shared multi-user deployment would introduce separate questions about consent, access, request limits, retention, deletion and trusted timing. It is outside the local project's goals.

<a id="tests"></a>
## 12. Verification and learning exercises

### Use the tests as executable examples

Run these in the project root. Node is needed only for the JavaScript checks. The chart check below gets real data from Python through a pipe and avoids starting a second process from Node.

```bash
.venv/bin/python -m unittest -v
node test_modes.cjs
.venv/bin/python -c 'from test_diverge import MIXED, analyze; import json; print(json.dumps(analyze(MIXED)))' | node test_explore.cjs --stdin
```

At review time, all five Python tests, three mode tests and two chart tests passed. Python checks a synthetic dictionary, numerical identities, real example lists and in-process API behavior. The JavaScript tests simulate controls and time. The chart tests also use real distances. The review environment blocked a live browser session. These tests do not certify the visual layout or every browser interaction.

### Inspect the model yourself

The following read-only exercise shows the actual spellings used by the model and exposes all nine Bridge steps. Change the nouns or their order and run it again.

```bash
.venv/bin/python - <<'PY'
from diverge import analyze
words = 'ocean water cloud sky star space planet telescope science algorithm'.split()
r = analyze(words)
print('Lookups', list(zip(words, r['normalized'])))
steps = []
for i in range(9):
    distance = 100 * r['matrix'][i][i+1]
    steps.append(distance)
    print(words[i], '->', words[i+1], round(distance, 2))
print('Classic', round(r['score'], 2))
print('Bridge', round(sum(steps)/len(steps), 2))
print('Mean contribution', round(sum(r['contributions'])/10, 2))
PY
```

Expected overall values are 64.87, 53.93 and 64.87. To see how much of the dictionary is usable and what a real stored vector looks like, run this second exercise.

```bash
.venv/bin/python - <<'PY'
import sqlite3
from contextlib import closing
from diverge import INDEX, VECTOR
with closing(sqlite3.connect(INDEX.as_uri() + '?mode=ro', uri=True)) as db:
    print('Total and usable', db.execute('SELECT count(*), count(vector) FROM nouns').fetchone())
    blob, = db.execute('SELECT vector FROM nouns WHERE word=?', ('apple',)).fetchone()
    vector = VECTOR.unpack(blob)
    print('Dimensions', len(vector))
    print('First five numbers', vector[:5])
    print('Squared length', sum(x*x for x in vector))
PY
```

The squared length should be very close to one. Tiny differences arise from storing 32-bit numbers.

### Manual browser checklist

- [ ] Paste ten words, then replace one with a plural duplicate. Confirm the correct field is flagged and other words remain.
- [ ] Compare Classic and Reverse with identical input. Confirm equal numbers and opposite goals.
- [ ] Let Speed expire once with missing inputs and once with a valid complete list. Try leaving during an active round.
- [ ] Confirm Bridge fixes both endpoints and shows nine steps. Check the two chains from Experiment B.
- [ ] Reopen an earlier attempt after reloading. Check Back, Forward, Edit and Try again. Use a disposable profile when testing Clear history.
- [ ] Select a pair with a keyboard, then with touch. Zoom, drag and reset the map. Verify the score stays unchanged. Check labels on narrow screens and with large text.

### Separate software correctness from scientific usefulness

A passing arithmetic test proves the implementation follows the formula. It cannot prove that people agree with it. To evaluate the idea, build three kinds of examples. Include tightly related lists, deliberately mixed lists and ambiguous lists with both rare and common nouns. Keep a separate set unseen while revising the rules.

Ask independent volunteers to rank list variety without seeing scores or each other's choices. Obtain consent and use prepared word lists so personal player history stays private. Measure agreement between people first. Then compare the model's ranking to the average human ranking with Spearman correlation, a measure of how similarly two rankings order items. Report sample size, disagreement, excluded words and error examples. A result on word diversity supports only that narrow task.

<a id="future"></a>
## 13. Ways to explore the idea without adding visual clutter

These are possible investigations. Phases 3 and 5 remain skipped. None of the following changes the running app.

| Direction | Small experiment | What would count as progress? |
|---|---|---|
| More reliable noun handling | Collect 30 tricky singular/plural cases, including physics, species, axes and mice. Record acceptable readings before changing rules | Fewer incorrect base forms without allowing repeated nouns |
| Understandable scoring | Ask a first-time player to explain 85.04 using only the result screen. Compare with a version showing the sum and divisor | More players can reproduce the number and explain why it may exceed 100 |
| Language learning | Have learners explain each step of a bridge, then compare the model's largest jump to the step they found hardest | An understandable record of disagreements between language intuition and the model |
| Creative writing | Give writers a mixed list and ask them to connect the nouns in a short paragraph | A useful prompt exercise, evaluated by the writer's experience independently of the word score |
| Meaning versus association | Compare synonyms, opposites and related objects such as a doctor and a hospital | Examples showing what kind of relationship the model captures well |
| Graph algorithms | Fix the endpoints and reorder the same eight middle words to minimize total path length | A reproducible comparison of manual paths against the best of 8! = 40,320 orders |
| Language coverage | Audit which words from a prepared regional vocabulary list fail each validation stage | Separate counts for spelling policy, dictionary gaps and missing vectors |

### Recommended next project

Start with a **noun error audit**. It needs no new page. Make a small table with entered word, intended base form, actual base form, model availability and reason for disagreement. Add regression tests for the unambiguous cases. Document ambiguous cases separately. Re-run the original examples after each change. Changing a base form changes up to nine distances and can alter a saved result, so version any new normalization policy.

For a second exercise, solve the eight-word ordering problem offline. Reuse the existing matrix so each order needs only nine lookups. The best path under the model may still sound unnatural to a person. That discrepancy is an interesting result in its own right.

<a id="evidence"></a>
## 14. Explaining the project to someone else

### A 30-second explanation

> Diverge is a local word game. You enter ten nouns, and a pretrained language model gives each word a numerical representation. I compare all 45 pairs, average how far apart they are, and show the comparisons behind the score. The same data powers a second problem where the order matters. Players build a chain between two words and try to minimize the distance of each step. The project helped me explore how a mathematical definition can change the game people play.

### Questions worth preparing for

**What did you build if the model was already trained?**
The vocabulary filtering, local index, validation policy, scoring code, game rules, API, visual explanations, browser storage and tests. Credit the original GloVe authors for the pretrained representation and the DAT researchers for the related assessment.

**Why use a stored vector instead of asking a chatbot for a score?**
The calculation is repeatable and inspectable for a fixed model and preprocessing version. Every term can be checked locally. The trade-off is that a single vector cannot adapt to an intended sense.

**Why SQLite?**
It provides indexed, read-only word lookup from one local file. This keeps the full vocabulary out of the Python object graph and separates model preparation from game play.

**What is the most revealing failure?**
An accepted word can be mapped to an unintended noun. With physics → physic, the downstream math can be correct even when the chosen input meaning is wrong. This is why validation deserves its own evaluation.

**Which results can you defend?**
The measured vocabulary counts, database size, ten passing checks, reproducible example scores and scoped warm-call measurement. A claim about scientific accuracy, improvement in creativity, population ranking or production-scale throughput would require new evidence.

<a id="reading"></a>
## 15. Annotated reading list

The application runs offline after setup. These links are optional study material. Start with the first three, then pick the sections that match your questions.

### First reading session

1. **Visual introduction ·** Jay Alammar, [The Illustrated Word2vec](https://jalammar.github.io/illustrated-word2vec/). Start with the diagrams about representing words as lists of numbers and comparing directions. Word2Vec learns its values differently from GloVe. The geometric intuition transfers.
2. **Research context ·** Olson and colleagues, [Naming unrelated words predicts creativity](https://pubmed.ncbi.nlm.nih.gov/34140408/) (2021). Read the abstract and [original paper](https://doi.org/10.1073/pnas.2022340118). Ask what the researchers measured and which conclusions depend on their study design.
3. **Reference implementation ·** [Divergent Association Task scoring code](https://github.com/jayolson/divergent-association-task/blob/main/dat.py). Find the model filename, word filtering and default minimum. Compare these with [diverge.py](../diverge.py). Explain why the same submission can receive two different scores.

### Understanding the data

4. **Core model paper ·** Pennington, Socher and Manning, [GloVe: Global Vectors for Word Representation](https://aclanthology.org/D14-1162/) (2014). Start with the example about ratios of co-occurrence probabilities. Return to the training formula in section 5 after reading the motivation.
5. **Exact release ·** [Gensim data model catalog](https://github.com/piskvorky/gensim-data) and [machine-readable metadata](https://github.com/piskvorky/gensim-data/blob/master/list.json). Search for glove-wiki-gigaword-100 to check the dimensions, vocabulary size, archive name and checksum.
6. **Dictionary format ·** Princeton's [WordNet database file format](https://wordnet.princeton.edu/documentation/wndb5wn) and [NLTK data catalog](https://github.com/nltk/nltk_data/blob/gh-pages/index.xml). Follow how a noun record becomes a word in the SQLite table. Inspect the original license and attribution requirements before distributing prepared data.

### Understanding the charts and evaluating the idea

7. **Projection ·** [SMACOF and multidimensional scaling](https://scikit-learn.org/stable/modules/generated/sklearn.manifold.smacof.html). Focus on stress, initialization and iterations. This is a reference for the method. Diverge implements its own small JavaScript routine.
8. **Similarity versus association ·** Hill, Reichart and Korhonen, [SimLex-999](https://aclanthology.org/J15-4004/) (2015). Read the distinction between words that mean similar things and words that frequently appear together. A pair benchmark addresses one part of Diverge's behavior. It cannot validate the full game by itself.
9. **Browser persistence ·** [MDN guide to localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage). Use it to explain why two addresses or profiles may show different histories and why storage can be unavailable.

### A final self-check

If you can explain why the apple vector stays fixed while its contribution changes, why one order scores better in Bridge, why 85.04 is not a percentage, and why the map can disagree with a table, you understand the core of Diverge.
