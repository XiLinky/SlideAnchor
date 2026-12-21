// QuPath 0.5.1 Script Editor, on the same saved project image as export-case.groovy.
import com.google.gson.Gson
import qupath.lib.gui.dialogs.Dialogs
import qupath.lib.objects.PathObjects
import qupath.lib.roi.RectangleROI
import qupath.lib.roi.ROIs

def image = getCurrentImageData()
if (!image) throw new IllegalStateException("Open the original slide first.")
def server = image.getServer()
def hierarchy = image.getHierarchy()
def check = { ok, message -> if (!ok) throw new IllegalArgumentException(message) }
check(server.isRGB() && server.nZSlices() == 1 && server.nTimepoints() == 1,
    "Only single-plane RGB slides are supported.")
def caseId = Dialogs.showInputDialog("SlideAnchor", "Original anonymous case ID", "")
if (caseId == null) return
check(caseId ==~ /[A-Za-z0-9_-]{1,64}/, "Invalid case ID.")
def file = Dialogs.promptForFile("Select review", null, "GeoJSON", "geojson")
if (file == null) return
check(file.length() in 1L..1048576L, "Empty file or review over 1 MiB.")
def review = new Gson().fromJson(file.getText("UTF-8"), Map.class)
check(review?.type == "FeatureCollection" && review.schema == "slideanchor.receipt/v1" && review.features instanceof List &&
    review.features.size() in 1..32, "Expected a review with 1 to 32 fields.")
def existing = hierarchy.getAnnotationObjects()
def byId = existing.collectEntries { obj -> [(obj.getID().toString()):obj] }
def stamp = "slideanchor.review.v1"
def imported = existing.collect { it.getMetadata().get(stamp) }.toSet()
def seen = new HashSet()
def preview = []
def additions = []
def integer = { n -> n instanceof Number && Double.isFinite(n.doubleValue()) && n == n.intValue() }
review.features.each { feature ->
    def p = feature.properties
    check(feature.type == "Feature" && p?.objectType == "annotation" &&
        p.caseId == caseId && p.slideWidth == server.getWidth() &&
        p.slideHeight == server.getHeight(), "Wrong case or image dimensions.")
    check(p.regionId instanceof String && seen.add(p.regionId), "Missing or duplicate region ID.")
    def obj = byId[p.regionId]
    def r = obj?.getROI()
    check(r instanceof RectangleROI && r.getZ() == 0 && r.getT() == 0,
        "Original rectangle not found. Check slide, saved annotations and IDs.")
    int x = (int)Math.ceil(r.getBoundsX()), y = (int)Math.ceil(r.getBoundsY())
    int right = (int)Math.floor(r.getBoundsX()+r.getBoundsWidth())
    int bottom = (int)Math.floor(r.getBoundsY()+r.getBoundsHeight())
    check(x >= 0 && y >= 0 && right <= server.getWidth() && bottom <= server.getHeight() &&
        right > x && bottom > y, "Invalid original rectangle.")
    def poly = feature.geometry
    check(poly?.type == "Polygon" && poly.coordinates instanceof List &&
        poly.coordinates.size() == 1, "Expected a rectangle without holes.")
    def ring = poly.coordinates[0]
    check(ring instanceof List && ring.size() == 5 && ring.first() == ring.last() &&
        ring.every { xy -> xy instanceof List && xy.size() == 2 && xy.every(integer) },
        "Invalid rectangular ring.")
    def corners = ring.take(4).collect { xy -> xy.collect { it.intValue() } }
    check(corners.toSet() == [[x,y],[right,y],[right,bottom],[x,bottom]].toSet() &&
        (0..3).every { i ->
            def a=corners[i], b=corners[(i+1)%4]
            a[0] == b[0] || a[1] == b[1]
        }, "Rectangle changed or wrong slide. Nothing imported.")
    check(p.status in ["pending","verified","discuss"] && p.comment instanceof String &&
        p.comment.length() <= 4096 && p.label instanceof String && p.label.length() <= 200,
        "Invalid review fields.")
    String focus = ""
    if (p.containsKey("focusX") || p.containsKey("focusY")) {
        check(integer(p.focusX) && integer(p.focusY) && p.focusX >= x && p.focusX < right &&
            p.focusY >= y && p.focusY < bottom, "Focus is not inside its rectangle.")
        focus = "\nFocus (level 0): ${p.focusX.intValue()}, ${p.focusY.intValue()}"
    }
    // One review per source annotation per case. Never silently replace prior work.
    String key = caseId + ":" + p.regionId
    if (p.status != "pending" && !imported.contains(key)) {
        def ann = PathObjects.createAnnotationObject(
            ROIs.createRectangleROI(x, y, right-x, bottom-y, r.getImagePlane()))
        ann.setName("SlideAnchor [" + p.status + "] " + p.label)
        ann.setDescription("Case: " + caseId + "\nSource: " + p.regionId + focus + "\n" + p.comment)
        ann.getMetadata().put(stamp, key)
        additions.add(ann)
        preview.add("${p.status} @ (${x}, ${y}) ${right-x} x ${bottom-y}")
    }
}
if (additions.isEmpty()) {
    Dialogs.showMessageDialog("SlideAnchor", "No new reviewed fields. Pending and duplicate fields skipped.")
    return
}
def summary = preview.take(8).join("\n")
if (preview.size() > 8) summary += "\n..."
if (Dialogs.showYesNoDialog("SlideAnchor",
    "Case ${caseId}. Add ${additions.size()} new annotations?\n" + summary +
    "\nPending and duplicate fields skipped. Save manually after checking.")) {
    check(getCurrentImageData() == image, "The slide changed. Nothing imported.")
    hierarchy.addObjects(additions)
}
