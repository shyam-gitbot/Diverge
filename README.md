# Diverge

**How far apart can you make ten words?** Diverge is a local word game that compares English nouns by meaning. Explore all 45 pairs, race the clock or connect two distant ideas one word at a time.

[Quick start](#quick-start) · [Game modes](#game-modes) · [How scoring works](#how-scoring-works) · [Developer guide](#developer-guide) · [Full project handbook](project-guide/README.md)

![Diverge's illustrated planet](web/planet.svg)

## Quick start

Install **Git**, **Bash** and **Python 3.11 or newer** with `venv` and `pip`. Use a terminal on Linux, macOS or Windows with WSL. Verify that `python3 --version` reports a supported version. On Debian or Ubuntu, the virtual environment module may require the `python3-venv` package.

Run this one command from the directory where you want the project.

```bash
git clone https://github.com/shyam-gitbot/Diverge.git && cd Diverge && ./setup.sh && ./run.sh
```

Open **[http://127.0.0.1:8000](http://127.0.0.1:8000)** when the server starts. Keep the terminal open while playing. Press **Ctrl+C** to stop.

The command clones the project, enters its folder, creates an isolated Python environment, installs [dependencies](requirements.txt), downloads approximately 145 MB of model and dictionary archives, builds a local index, runs the Python tests and starts the website. Each step runs only after the previous step succeeds.

**Internet is needed for setup.** After that, the game runs offline on your computer. No account, API key, GPU, hosted server or JavaScript build tools are required.

### Returning to play

From the parent directory, run the following. If you're already inside Diverge, use just `./run.sh`.

```bash
cd Diverge && ./run.sh
```

If you downloaded a ZIP or already cloned the repository, open a terminal inside the extracted project and run `bash setup.sh && bash run.sh` for the first launch.

### Windows PowerShell without WSL

With Git and Python 3.11 or newer installed, run these commands in order. Stop if any command reports an error.

```powershell
git clone https://github.com/shyam-gitbot/Diverge.git
Set-Location Diverge
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe prepare.py
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe -m uvicorn api:app --host 127.0.0.1 --port 8000 --no-access-log
```

Use the same browser address. For future launches, repeat only the final command from inside the project.

## Game modes

Open **Challenge**, choose a mode, then enter one English noun per field. You can also paste a space-separated or comma-separated list into one field. Singular and plural variants count as duplicates. Avoid phrases, proper names and punctuation.

| Mode | Goal | What counts |
|---|---|---|
| Classic | Pick unrelated nouns for a high score | All 45 word pairs |
| Reverse Challenge | Pick closely related nouns for a low score | All 45 word pairs |
| Speed Challenge | Get a high score in 60 seconds | Submit early or let the timer submit a complete list |
| Word Bridge | Connect two fixed endpoints in small steps | Enter eight nouns in order. The lowest average across nine links wins |

On **Results**, open the word breakdown to see which words stand apart. Select **Explore word connections** for two views.

- **Semantic Universe** places words on a two-dimensional map. Select a word to see its neighbors, zoom, drag labels or reset. Positions are approximate. Moving a label leaves the score unchanged.
- **Heatmap** shows the distances behind the map. Hover, tap or focus a cell to inspect a pair. Both charts use all 45 pairs, including in Word Bridge.

**History** lets you revisit results with browser Back and Forward. The **How it works** and **About** pages explain the game and its limits.

## How scoring works

1. **Check the words.** The Python backend trims whitespace, lowercases the words and looks for common nouns in a local WordNet index. It flags duplicates, unrecognized nouns and missing model entries.
2. **Look up each meaning.** GloVe represents each recognized word with 100 numbers learned from patterns in written English. The app reads ten vectors from SQLite.
3. **Compare directions.** A pair's cosine distance is one minus the dot product of its two unit-length vectors. Smaller distances generally indicate closer associations.
4. **Average the distances.** Ten words yield 10 × 9 ÷ 2 = 45 unique pairs. Multiply their average distance by 100. For Word Bridge, the browser averages only consecutive links on the same scale.

### Try a reproducible example

Paste this list into Classic.

```text
apple gravity democracy volcano silence telescope nostalgia oxygen pyramid algorithm
```

The current model returns **85.04**. The closest pair is gravity and oxygen. The farthest is volcano and algorithm. Try the following list of fruits to compare. Its score is **45.31**.

```text
apple mango banana orange grape papaya strawberry pineapple cherry watermelon
```

The score measures variety within a list. It can exceed 100 and has no percentage or population ranking. A single vector may blur multiple meanings of a word, and some valid nouns have no vector. Diverge cannot assess someone's overall creativity.

For the mathematics, implementation decisions, experiments, performance measurements, known limitations and further reading, see the **[15-chapter project handbook](project-guide/README.md)**.

## Local data and privacy

The server listens on `127.0.0.1`. The browser sends words to the local Python process for scoring. The SQLite file contains dictionary and model data. Completed attempts, including the words, are saved in the browser's local storage. Anyone using the same browser profile can see them. Open **History → Clear history** to remove them.

Use the same browser profile, hostname and port to return to earlier attempts. Private browsing or clearing site data can remove history. There is no cloud sync, public leaderboard or sharing service.

## Developer guide

### Architecture

```text
Setup     WordNet + GloVe → prepare.py → data/nouns.sqlite
Play      Browser → FastAPI → Python scorer → read-only SQLite lookup
Results   Score and distance matrix → browser charts and local history
```

| Files | Purpose |
|---|---|
| [setup.sh](setup.sh), [run.sh](run.sh), [requirements.txt](requirements.txt) | Install, test and launch |
| [prepare.py](prepare.py) | Download and check archives, filter vocabulary and build the SQLite index |
| [diverge.py](diverge.py) | Validate nouns, compute distances and run the terminal version |
| [api.py](api.py) | Serve the website and scoring API through FastAPI and Uvicorn |
| [web/](web/) | HTML, CSS, SVG and JavaScript for navigation, games, charts and history |
| [test_diverge.py](test_diverge.py), [test_modes.cjs](test_modes.cjs), [test_explore.cjs](test_explore.cjs) | Python and JavaScript tests |
| [project-guide/](project-guide/) | Detailed technical walkthrough and research references |

The virtual environment and generated `data/` folder are intentionally excluded from Git. Setup creates both on each computer.

### Terminal scoring

Run from the project root after setup. The server can stay stopped.

```bash
.venv/bin/python diverge.py apple gravity democracy volcano silence telescope nostalgia oxygen pyramid algorithm
```

### Local API

| Method | Path | Response |
|---|---|---|
| GET | `/api/v1/health` | Checks readiness with a known list |
| POST | `/api/v1/validate` | Returns normalized words or validation errors |
| POST | `/api/v1/analyze` | Returns the all-pairs score, distances, contributions, closest and farthest pairs, and model information |

With the server running, try this in a second terminal.

```bash
curl -sS http://127.0.0.1:8000/api/v1/analyze \
  -H 'Content-Type: application/json' \
  -d '{"words":["apple","gravity","democracy","volcano","silence","telescope","nostalgia","oxygen","pyramid","algorithm"]}'
```

Invalid input returns HTTP 422. Word-specific errors use zero-based field numbers. An unavailable model returns HTTP 503.

### Tests

After setup, run the Python tests from the project root. The JavaScript tests additionally require a recent Node.js installation. They simulate browser interactions without installing npm packages.

```bash
.venv/bin/python -m unittest -v
node test_modes.cjs
.venv/bin/python -c 'from test_diverge import MIXED, analyze; import json; print(json.dumps(analyze(MIXED)))' | node test_explore.cjs --stdin
```

### Troubleshooting

| Problem | What to do |
|---|---|
| A Diverge folder already exists | Enter it and run `./setup.sh && ./run.sh` instead of cloning again |
| Setup stopped during a download | Check internet access to PyPI and GitHub. Re-run `./setup.sh` inside the existing folder |
| A shell script reports permission denied | Run `bash setup.sh && bash run.sh` |
| Python cannot create the virtual environment | Check that Python 3.11+ and the matching venv module are installed |
| The browser cannot connect | Keep the server running and check the terminal for startup errors or another process using port 8000 |
| Setup reports a checksum mismatch | Verify the source of the named archive before replacing that file and rerunning setup |
| A noun is rejected | Check its spelling and singular form. Try another noun if the model lacks a vector |

## Research and data credits

- [Olson and colleagues, Naming unrelated words predicts creativity](https://doi.org/10.1073/pnas.2022340118) and the [Divergent Association Task reference implementation](https://github.com/jayolson/divergent-association-task). Diverge scores all ten words with a different model. Published assessment norms do not transfer directly.
- [Pennington, Socher and Manning, GloVe](https://aclanthology.org/D14-1162/). Setup downloads the 100-dimensional Wikipedia + Gigaword model from [Gensim Data](https://github.com/piskvorky/gensim-data).
- [Princeton WordNet](https://wordnet.princeton.edu/) supplies noun entries and irregular forms through the [NLTK data collection](https://github.com/nltk/nltk_data). See the [WordNet license](https://wordnet.princeton.edu/license-and-commercial-use) for attribution and redistribution terms.

The third-party archives are downloaded from their sources during setup. Their respective terms apply.
