import io
import math
import sqlite3
import tempfile
import unittest
import zipfile
from contextlib import closing
from pathlib import Path

from diverge import INDEX, InvalidWords, Unavailable, analyze, score
from prepare import compile_index

MIXED = "apple gravity democracy volcano silence telescope nostalgia oxygen pyramid algorithm".split()
FRUIT = "apple mango banana orange grape papaya strawberry pineapple cherry watermelon".split()


class Tests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "test.sqlite"
        words = MIXED + ["mouse"]
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as z:
            z.writestr("wordnet/data.noun", "  header\n" + "".join(
                f"00000000 03 n 01 {word} 0 000 | noun\n" for word in words + ["rareword", "London"]))
            z.writestr("wordnet/noun.exc", "mice mouse\n")
        lines = ["11 100"] + [word + " " + " ".join(str(int(i == j)) for j in range(100))
                              for i, word in enumerate(words)]
        with closing(sqlite3.connect(self.path)) as db, db, zipfile.ZipFile(archive) as z:
            compile_index(db, z, iter(lines))

    def test_pairs(self):
        result = analyze([" Apple "] + MIXED[1:], path=self.path)
        self.assertEqual(result["normalized"], MIXED)
        self.assertEqual(result["score"], 100)
        for key in ("pairs", "closest", "farthest"):
            self.assertEqual(len(result[key]), 45)
        for i, row in enumerate(result["matrix"]):
            self.assertEqual(row[i], 0)
            self.assertEqual(row, [r[i] for r in result["matrix"]])
        self.assertNotIn("score", analyze(MIXED, path=self.path, validate_only=True))

    def test_errors(self):
        for word in ["apples", "APPLE", "London", "123", "", "red fox", "a!", "asdf", "rareword"]:
            with self.assertRaises(InvalidWords) as error:
                analyze(MIXED[:9]+[word], path=self.path)
            self.assertIn(9, error.exception.errors)
        with self.assertRaises(InvalidWords):
            analyze(["mouse","mice"]+MIXED[2:], path=self.path)
        for words in [MIXED[:-1], MIXED+["mouse"]]:
            with self.assertRaises(InvalidWords):
                analyze(words, path=self.path)
        with self.assertRaises(Unavailable):
            analyze(MIXED, path=self.path.with_suffix(".missing"))

    def test_math(self):
        vectors = [[1]]*5 + [[-1]]*5
        result = score(vectors)
        self.assertAlmostEqual(result["score"], 5000/45)
        self.assertEqual(result["score"], score(vectors[::-1])["score"])
        self.assertAlmostEqual(sum(result["contributions"])/10, result["score"])
        self.assertEqual(score([[1]]*10)["score"], 0)
        for value in (0, math.nan, math.inf):
            with self.assertRaises(Unavailable):
                score([[value]] + vectors[1:])


@unittest.skipUnless(INDEX.exists(), "Run setup.sh for real model tests")
class LocalModel(unittest.TestCase):
    def test_lists(self):
        mixed = analyze(MIXED)
        self.assertEqual(mixed, analyze(MIXED))
        self.assertGreater(mixed["score"], analyze(FRUIT)["score"])

    def test_api(self):
        import asyncio
        import httpx
        from api import app

        async def check():
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://local") as client:
                for path in ["/", "/assets/app.js", "/assets/explore.js", "/assets/style.css", "/assets/planet.svg", "/api/v1/health"]:
                    self.assertEqual((await client.get(path)).status_code, 200)
                for action in ["validate", "analyze"]:
                    url = "/api/v1/" + action
                    result = await client.post(url, json={"words": MIXED})
                    self.assertEqual(result.status_code, 200)
                    if action == "analyze":
                        self.assertEqual(result.json()["score"], analyze(MIXED)["score"])
                    invalid = await client.post(url, json={"words": MIXED[:9]+["apples"]})
                    self.assertIn("9", invalid.json()["detail"])
                    self.assertEqual(invalid.status_code, 422)

        asyncio.run(check())
