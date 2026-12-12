"""Offline ten-noun scoring and terminal interface."""
import json
import math
import sqlite3
import struct
import sys
from contextlib import closing
from itertools import combinations
from pathlib import Path

INDEX = Path(__file__).resolve().parent / "data" / "nouns.sqlite"
MODEL = "glove-wiki-gigaword-100"
VECTOR = struct.Struct("<100f")


class InvalidWords(ValueError):
    def __init__(self, errors):
        self.errors = errors
        super().__init__(json.dumps(errors))


class Unavailable(Exception):
    pass


def unit(vector):
    length = math.hypot(*vector)
    if not length or not math.isfinite(length):
        raise Unavailable("Invalid model vector")
    return tuple(x / length for x in vector)


def score(vectors):
    if len(vectors) != 10 or len(set(map(len, vectors))) != 1:
        raise ValueError("Expected ten equal-length vectors")
    vectors = list(map(unit, vectors))
    matrix = [[0.0] * 10 for _ in vectors]
    pairs = []
    for i, j in combinations(range(10), 2):
        similarity = math.fsum(a*b for a, b in zip(vectors[i], vectors[j]))
        distance = 1 - max(-1, min(1, similarity))
        matrix[i][j] = matrix[j][i] = distance
        pairs.append(dict(i=i, j=j, distance=distance))
    distances = [pair["distance"] for pair in pairs]
    low, high = min(distances), max(distances)
    return dict(score=100 * math.fsum(distances) / 45,
                contributions=[100 * math.fsum(row) / 9 for row in matrix],
                matrix=matrix, pairs=pairs,
                closest=[p for p in pairs if p["distance"] == low],
                farthest=[p for p in pairs if p["distance"] == high])


def candidates(word):
    for suffix, ending in (("ies","y"), ("ches","ch"), ("shes","sh"),
                           ("xes","x"), ("zes","z"), ("sses","ss"), ("s","")):
        if word.endswith(suffix) and not word.endswith("ss"):
            yield word.removesuffix(suffix) + ending
    yield word


def analyze(words, *, validate_only=False, path=INDEX):
    if len(words) != 10:
        raise InvalidWords({"list": "Enter exactly ten words."})
    errors, nouns, vectors = {}, [], []
    try:
        with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
            for i, raw in enumerate(words):
                word = raw.strip().lower()
                if not word.isascii() or not word.isalpha():
                    errors[i] = "Enter one English noun using letters only."
                    continue
                exceptions = db.execute("SELECT lemma FROM exceptions WHERE form=?", (word,))
                options = [row[0] for row in exceptions] or list(candidates(word))
                for noun in options:
                    row = db.execute("SELECT vector FROM nouns WHERE word=?", (noun,)).fetchone()
                    if row:
                        break
                else:
                    errors[i] = "Common noun not found in WordNet."
                    continue
                if noun in nouns:
                    errors[i] = "Repeated noun. Choose another word."
                elif row[0] is None:
                    errors[i] = "The model does not recognize this noun."
                else:
                    nouns.append(noun)
                    vectors.append(VECTOR.unpack(row[0]))
    except (sqlite3.Error, struct.error) as exc:
        raise Unavailable("Model unavailable. Run bash setup.sh.") from exc
    if errors:
        raise InvalidWords(errors)
    result = dict(words=words, normalized=nouns, model=MODEL, scoring_version=1)
    if not validate_only:
        result.update(score(vectors))
    return result


if __name__ == "__main__":
    words = sys.argv[1:] or input("Enter ten unrelated English nouns separated by spaces: ").split()
    try:
        result = analyze(words)
    except InvalidWords as exc:
        for index, message in exc.errors.items():
            print(index + 1 if isinstance(index, int) else index, message)
        sys.exit(2)
    except Unavailable as exc:
        sys.exit(str(exc))
    print(f"Word diversity: {result['score']:.2f} (higher means less related)")
    for label in ("closest", "farthest"):
        print(label.title(), ", ".join(f"{words[p['i']]} + {words[p['j']]}" for p in result[label]))
    for word, value in sorted(zip(words, result["contributions"]), key=lambda pair: -pair[1]):
        print(f"{word:20} {value:.2f}")
