"""Compile a local noun lookup file once. No network calls during scoring."""
import gzip
import hashlib
import sqlite3
import urllib.request
import zipfile
from contextlib import closing

from diverge import INDEX, MODEL, VECTOR, unit


def fetch(name, url, checksum):
    path = INDEX.parent / name
    if not path.exists():
        print("Downloading", name)
        tmp = path.with_suffix(".part")
        urllib.request.urlretrieve(url, tmp)
        tmp.replace(path)
    with path.open("rb") as source:
        if hashlib.file_digest(source, "md5").hexdigest() != checksum:
            raise ValueError(f"Checksum mismatch. Remove {path} and retry.")
    return path


def compile_index(db, dictionary, embeddings):
    db.executescript("""
        CREATE TABLE nouns(word TEXT PRIMARY KEY, vector BLOB);
        CREATE TABLE exceptions(form TEXT, lemma TEXT);
        CREATE INDEX forms ON exceptions(form);
    """)
    nouns = set()
    with dictionary.open("wordnet/data.noun") as source:
        for line in source:
            if line.startswith(b" "):
                continue
            fields = line.split(b"|")[0].decode("ascii").split()
            for word in fields[4:4+2*int(fields[3], 16):2]:
                if word.isalpha() and word.islower():
                    nouns.add(word)
    db.executemany("INSERT INTO nouns(word) VALUES (?)", ((n,) for n in sorted(nouns)))
    for line in dictionary.read("wordnet/noun.exc").decode().splitlines():
        form, *lemmas = line.split()
        for lemma in lemmas:
            if lemma in nouns:
                db.execute("INSERT INTO exceptions VALUES (?,?)", (form, lemma))
    count, dimensions = map(int, next(embeddings).split())
    if dimensions != 100:
        raise ValueError("Expected 100 dimensions")
    matched = total = 0
    for line in embeddings:
        total += 1
        word, values = line.split(maxsplit=1)
        if word in nouns:
            vector = VECTOR.pack(*unit(list(map(float, values.split()))))
            db.execute("UPDATE nouns SET vector=? WHERE word=?", (vector, word))
            matched += 1
    if total != count or not matched:
        raise ValueError("Incomplete model")
    print(matched, "nouns available")


if __name__ == "__main__":
    INDEX.parent.mkdir(exist_ok=True)
    dictionary = fetch("wordnet.zip", "https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/wordnet.zip",
                       "b3f38606f626e54c6f060548546f71f0")
    model = fetch(MODEL+".gz", f"https://github.com/piskvorky/gensim-data/releases/download/{MODEL}/{MODEL}.gz",
                  "40ec481866001177b8cd4cb0df92924f")
    tmp = INDEX.with_suffix(".tmp")
    tmp.unlink(missing_ok=True)
    with closing(sqlite3.connect(tmp)) as db, db, zipfile.ZipFile(dictionary) as wn, gzip.open(model, "rt", encoding="utf8") as source:
        compile_index(db, wn, source)
    tmp.replace(INDEX)
