// QuPath 0.5.1 Script Editor, current image only.
import com.google.gson.Gson
import qupath.lib.gui.dialogs.Dialogs
import qupath.lib.roi.RectangleROI
import java.awt.image.BufferedImage
import java.nio.file.Files
import java.nio.file.StandardOpenOption
import javax.imageio.ImageIO

def image = getCurrentImageData()
if (!image) throw new IllegalStateException("Open the original slide first.")
def server = image.getServer()
def check = { ok, message -> if (!ok) throw new IllegalArgumentException(message) }
check(server.isRGB() && server.nZSlices() == 1 && server.nTimepoints() == 1,
    "Only single-plane RGB slides are supported.")
def selected = image.getHierarchy().getSelectionModel().getSelectedObjects().toList()
check(selected.size() in 1..32, "Select 1 to 32 rectangle annotations.")
def caseId = Dialogs.showInputDialog("SlideAnchor", "Anonymous case ID (no patient details)", "")
if (caseId == null) return
check(caseId ==~ /[A-Za-z0-9_-]{1,64}/, "Use letters, digits, _ or - only.")

// Round inwards: fractional edges must never expand the shared area.
def regions = selected.collect { obj ->
    def r = obj.getROI()
    check(obj.isAnnotation() && r instanceof RectangleROI && r.getZ() == 0 && r.getT() == 0,
        "Select rectangle annotations on Z0 T0 only.")
    def x = Math.ceil(r.getBoundsX()) as int
    def y = Math.ceil(r.getBoundsY()) as int
    def right = Math.floor(r.getBoundsX() + r.getBoundsWidth()) as int
    def bottom = Math.floor(r.getBoundsY() + r.getBoundsHeight()) as int
    check(r.getBoundsX() >= 0 && r.getBoundsY() >= 0 &&
        r.getBoundsX() + r.getBoundsWidth() <= server.getWidth() &&
        r.getBoundsY() + r.getBoundsHeight() <= server.getHeight() &&
        right > x && bottom > y, "Empty or out-of-slide rectangle.")
    int w = right - x, h = bottom - y
    check(w != server.getWidth() || h != server.getHeight(), "Full-slide export is disabled.")
    check(Math.max(w,h) <= 16384 && (long)w*h <= 64000000L &&
        Math.max(w,h) <= 1280*Math.min(w,h), "Select smaller, less elongated fields.")
    [id:obj.getID().toString(), x:x, y:y, w:w, h:h, note:""]
}
check(regions*.id.toSet().size() == regions.size(), "Duplicate annotation ID.")
if (!Dialogs.showYesNoDialog("SlideAnchor", "Export ${regions.size()} JPEG fields for ${caseId}?\n" +
        "Check pixels for identifiers. This file is not encrypted.")) return
def output = Dialogs.promptToSaveFile("Export fields", null, caseId + ".json", "Case JSON", "json")
if (output == null) return
check(!output.exists(), "Choose a new file. Existing files are not overwritten.")
regions.eachWithIndex { r, i ->
    double scale = Math.max(1d, Math.max(r.w, r.h) / 1280d)
    def source = server.readRegion(scale, r.x, r.y, r.w, r.h, 0, 0)
    check(source != null && source.width <= 1280 && source.height <= 1280, "Unexpected region size.")
    def rgb = new BufferedImage(source.width, source.height, BufferedImage.TYPE_INT_RGB)
    def graphics = rgb.createGraphics()
    try { graphics.drawImage(source, 0, 0, null) } finally { graphics.dispose() }
    def stream = new ByteArrayOutputStream()
    check(ImageIO.write(rgb, "jpeg", stream), "No JPEG writer available.")
    r.label = String.format("ROI %02d", i+1)
    r.data = "data:image/jpeg;base64," + Base64.getEncoder().encodeToString(stream.toByteArray())
}
def payload = [schema:"slideanchor.case/v1", caseId:caseId, width:server.getWidth(),
    height:server.getHeight(), regions:regions]
byte[] bytes = new Gson().toJson(payload).getBytes("UTF-8")
check(bytes.length <= 16*1024*1024, "Case over 16 MiB. Export fewer fields.")
Files.write(output.toPath(), bytes, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)
println "SlideAnchor: exported ${regions.size()} fields."
