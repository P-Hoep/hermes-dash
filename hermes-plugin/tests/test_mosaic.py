import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "hermes-display-director"))
import jev_router as router


class MosaicTest(unittest.TestCase):
    def layout(self, scores):
        slots = [{"_rankScore": x} for x in scores]
        spans, weights, targets = router._solve_importance_mosaic_6x4(slots)
        self.assertEqual(len(spans), len(scores))
        self.assertAlmostEqual(sum(weights), 1)
        self.assertAlmostEqual(sum(targets), 24)
        areas = [w * h for w, h in spans]
        self.assertEqual(areas, sorted(areas, reverse=True))
        # Independently simulate grid-auto-flow dense in row-major order.
        occupied = set()
        for w, h in spans:
            for y in range(5 - h):
                for x in range(7 - w):
                    cells = {(x + i, y + j) for i in range(w) for j in range(h)}
                    if occupied.isdisjoint(cells):
                        occupied.update(cells)
                        break
                else:
                    continue
                break
            else:
                self.fail(f"Overflow for {spans}")
        self.assertEqual(len(occupied), 24)
        return areas

    def test_every_count_and_leading_group(self):
        for n in range(1, 25):
            self.layout([0] * n)
            self.layout([4 - i / 6 for i in range(n)])
            for k in range(min(n, 4)):
                with self.subTest(count=n, leaders=k):
                    areas = self.layout([4] * k + [2] * (n - k))
                    if k and n + 3 * k <= 24:
                        self.assertGreaterEqual(areas[k - 1], 4)

    def test_same_count_different_scores(self):
        equal = self.layout([3] * 14)
        for k in (1, 2, 3):
            areas = self.layout([3.5] * k + [3] * (14 - k))
            self.assertGreater(areas[k - 1], equal[0])
            self.assertGreater(areas[k - 1], areas[k])

    def test_count_respects_minimum(self):
        for k in range(4):
            slots = [{"scoreRaw": 4 if i < k else 1} for i in range(24)]
            for minimum in range(1, 25):
                self.assertEqual(router._layout_count_limit(slots, minimum), max(minimum, 24 - 3 * k))
