"""Relocate one point across two screenshots of a panned or zoomed image."""
import argparse
import json
import math
from pathlib import Path

import cv2
import numpy as np


def locate(before, after, x, y):
    """Images are uint8 grayscale or BGR arrays. Rejections have no coordinates."""
    evidence = {}

    def reject(reason):
        return {"status": "rejected", "reason": reason, "evidence": evidence}

    def contains(image, u, v):
        return 0 <= u < image.shape[1] and 0 <= v < image.shape[0]

    def gray(image):
        return image if image.ndim == 2 else cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    if not contains(before, x, y):
        return reject("invalid_point")
    detector = cv2.SIFT_create(nfeatures=1600)
    ka, da = detector.detectAndCompute(gray(before), None)
    kb, db = detector.detectAndCompute(gray(after), None)
    evidence["keypoints"] = [len(ka), len(kb)]
    if min(len(ka), len(kb)) < 10:
        return reject("low_texture")

    def candidates(a, b):
        pairs = cv2.BFMatcher().knnMatch(a, b, k=2)
        return {m.queryIdx: m.trainIdx for m, n in pairs if m.distance < 0.75 * n.distance}

    forward, reverse = candidates(da, db), candidates(db, da)
    pairs = [(i, j) for i, j in forward.items() if reverse.get(j) == i]
    evidence["matches"] = len(pairs)
    if len(pairs) < 10:
        return reject("few_matches")
    src = np.float32([ka[i].pt for i, _ in pairs])
    dst = np.float32([kb[j].pt for _, j in pairs])
    matrix, mask = cv2.estimateAffinePartial2D(
        src, dst, method=cv2.RANSAC, ransacReprojThreshold=2.5
    )
    if matrix is None or not np.isfinite(matrix).all():
        return reject("no_transform")

    good = mask.ravel().astype(bool)
    a, b = matrix[:, 0]
    scale = math.hypot(a, b)
    angle = math.degrees(math.atan2(b, a))
    evidence.update(inliers=int(good.sum()), scale=round(scale, 4), angle_deg=round(angle, 3))
    if good.sum() < 10 or good.mean() < 0.60:
        return reject("weak_consensus")
    if not 0.4 <= scale <= 2.5 or abs(angle) > 5:
        return reject("unexpected_motion")
    u, v = matrix @ [x, y, 1]
    if not contains(after, u, v):
        return reject("outside_view")

    # A small fixed toolbar can match even when the visible image has changed.
    for image, pts, point in [(before, src[good], (x, y)), (after, dst[good], (u, v))]:
        h, w = image.shape[:2]
        if cv2.contourArea(cv2.convexHull(pts)) < 0.04 * w * h:
            return reject("localized_matches")
        if np.linalg.norm(pts - point, axis=1).min() > 0.15 * math.hypot(w, h):
            return reject("no_local_support")
    error = np.linalg.norm(src[good] @ matrix[:, :2].T + matrix[:, 2] - dst[good], axis=1)
    evidence["median_residual_px"] = round(float(np.median(error)), 3)
    return {"status": "tracked", "x": float(u), "y": float(v), "evidence": evidence}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("x", type=float)
    parser.add_argument("y", type=float)
    args = parser.parse_args()
    try:
        images = [cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_COLOR)
                  for p in (args.before, args.after)]
        if any(img is None for img in images):
            raise ValueError("unreadable image")
    except (OSError, ValueError, cv2.error):
        print(json.dumps({"status": "rejected", "reason": "unreadable_image"}))
        return 2
    result = locate(*images, args.x, args.y)
    print(json.dumps(result, allow_nan=False))
    return 0 if result["status"] == "tracked" else 1


if __name__ == "__main__":
    raise SystemExit(main())
