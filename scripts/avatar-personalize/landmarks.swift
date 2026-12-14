import Foundation
import Vision
import AppKit
// usage: landmarks <image>...  -> JSON lines: file, size, faces[{bbox(px, top-left origin), yaw, roll, pitch, points{region:[[x,y]...]}}]
for path in CommandLine.arguments.dropFirst() {
  guard let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
  let W = Double(cg.width), H = Double(cg.height)
  let req = VNDetectFaceLandmarksRequest()
  req.revision = VNDetectFaceLandmarksRequestRevision3
  let h = VNImageRequestHandler(cgImage: cg, options: [:])
  try? h.perform([req])
  var faces: [[String: Any]] = []
  for f in req.results ?? [] {
    let b = f.boundingBox
    var pts: [String: [[Double]]] = [:]
    if let lm = f.landmarks {
      let regions: [(String, VNFaceLandmarkRegion2D?)] = [("contour", lm.faceContour), ("leftEye", lm.leftEye), ("rightEye", lm.rightEye), ("leftBrow", lm.leftEyebrow), ("rightBrow", lm.rightEyebrow), ("nose", lm.nose), ("noseCrest", lm.noseCrest), ("medianLine", lm.medianLine), ("outerLips", lm.outerLips), ("innerLips", lm.innerLips), ("leftPupil", lm.leftPupil), ("rightPupil", lm.rightPupil), ("all", lm.allPoints)]
      for (n, r) in regions { if let r = r { pts[n] = r.pointsInImage(imageSize: CGSize(width: W, height: H)).map { [Double($0.x), H - Double($0.y)] } } }
    }
    faces.append(["bbox": [b.minX*W, (1-b.maxY)*H, b.width*W, b.height*H], "yaw": f.yaw?.doubleValue ?? 0, "roll": f.roll?.doubleValue ?? 0, "pitch": f.pitch?.doubleValue ?? 0, "conf": f.confidence, "points": pts])
  }
  let o: [String: Any] = ["file": path, "size": [W, H], "faces": faces]
  let d = try! JSONSerialization.data(withJSONObject: o)
  print(String(data: d, encoding: .utf8)!)
}
