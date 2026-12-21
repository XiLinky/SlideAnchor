"""Render controlled viewport changes and score screenshot-only relocation."""
import json
from pathlib import Path

import cv2
import numpy as np

from locate import locate


HERE = Path(__file__).resolve().parent
SAMPLES = HERE.parent / "samples"
W, H = 600, 300
INK, WHITE = (46, 41, 22), (249, 252, 246)
TEAL = (201, 245, 65)


def viewport(image, point, screen, zoom):
    matrix = np.column_stack((np.eye(2) * zoom, screen - point * zoom))
    return cv2.warpAffine(image, matrix, (W, H))


def mark(frame, xy, radius):
    x, y = np.rint(xy).astype(int)
    for width, color in [(7, INK), (3, TEAL)]:
        cv2.circle(frame, (x, y), radius, color, width, cv2.LINE_AA)


def label(canvas, text, xy, color=WHITE):
    cv2.putText(canvas, text, xy, cv2.FONT_HERSHEY_SIMPLEX, 0.65, color, 2, cv2.LINE_AA)


def main():
    cv2.setNumThreads(1)
    sample = json.loads((SAMPLES / "points.json").read_text(encoding="utf-8"))
    image = cv2.imread(str(SAMPLES / "tissue.jpg"))
    assert image.shape[:2] == (sample["height"], sample["width"])
    cases = [(1.0, 155, 99), (1.3, 165, 210), (1.6, 450, 90)]
    assert len(sample["points"]) == len(cases)
    board = np.full((len(cases)*(H+12)+58, W*2+36, 3), INK, np.uint8)
    label(board, "Original view", (22, 36))
    label(board, "Same landmark after moving the view", (W+34, 36))
    rows = []
    for i, (annotation, (zoom, x, y)) in enumerate(zip(sample["points"], cases)):
        point = np.array([annotation["x"], annotation["y"]])
        start = np.array([W//2, H//2])
        target = np.array([x, y])
        before = viewport(image, point, start, 1.0)
        after = viewport(image, point, target, zoom)
        # No overlay, scale, ground truth or original image is passed to the matcher.
        result = locate(before, after, *start)
        if result["status"] != "tracked":
            raise RuntimeError(f"Example {i+1} rejected: {result}")
        predicted = np.array([result["x"], result["y"]])
        error = float(np.linalg.norm(predicted - target))
        rows.append(dict(point=point.tolist(), zoom=zoom, before=start.tolist(),
                         expected=target.tolist(), prediction=result, error_px=error))
        mark(before, start, 21)
        mark(after, predicted, round(21 * zoom))
        cv2.rectangle(before, (0, 0), (54, 36), INK, -1)
        label(before, f"{i+1:02}", (13, 25), TEAL)
        top = 58 + i*(H+12)
        board[top:top+H, 12:12+W] = before
        board[top:top+H, W+24:W*2+24] = after
    median = float(np.median([row["error_px"] for row in rows]))
    report = {"image": "samples/tissue.jpg", "size": [W, H], "opencv": cv2.__version__,
              "numpy": np.__version__, "median_error_px": median, "cases": rows}
    if not cv2.imwrite(str(HERE / "demo.jpg"), board, [cv2.IMWRITE_JPEG_QUALITY, 94]):
        raise OSError("Could not write demo.jpg")
    (HERE / "demo.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Median relocation error: {median:.2f} px")


if __name__ == "__main__":
    main()
