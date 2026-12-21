import math
import unittest

import cv2
import numpy as np

from locate import locate


def texture(seed):
    noise = np.random.default_rng(seed).integers(0, 256, (320, 480), dtype=np.uint8)
    return cv2.GaussianBlur(noise, (3, 3), 0.7)


class TestLocate(unittest.TestCase):
    def setUp(self):
        cv2.setNumThreads(1)
        self.before = texture(32)

    def test_pan_zoom(self):
        transform = np.float32([[1.3, 0, -80], [0, 1.3, -37]])
        after = cv2.warpAffine(self.before, transform, (480, 320))
        result = locate(self.before, after, 220, 140)
        self.assertEqual(result["status"], "tracked")
        self.assertLess(math.dist([result["x"], result["y"]], [206, 145]), 1)

    def test_rejections(self):
        moved = np.roll(self.before, -85, axis=1)
        for after, point, reason in [
            (self.before, (-1, 1), "invalid_point"),
            (self.before, (float("nan"), 0), "invalid_point"),
            (np.zeros_like(self.before), (200, 100), "low_texture"),
            (moved, (15, 120), "outside_view"),
            (cv2.rotate(self.before, cv2.ROTATE_180), (210, 90), "unexpected_motion"),
            (texture(134), (170, 140), "few_matches"),
        ]:
            with self.subTest(reason=reason, point=point):
                result = locate(self.before, after, *point)
                self.assertEqual(result["status"], "rejected")
                self.assertEqual(result["reason"], reason)
                self.assertNotIn("x", result)
                self.assertNotIn("y", result)


if __name__ == "__main__":
    unittest.main()
