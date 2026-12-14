import Foundation
import Vision
import AppKit
import CoreImage
// usage: seg <in> <out.png>  — accurate person mask at input resolution
let a = CommandLine.arguments
let img = NSImage(contentsOfFile: a[1])!
let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let req = VNGeneratePersonSegmentationRequest()
req.qualityLevel = .accurate
req.outputPixelFormat = kCVPixelFormatType_OneComponent8
try! VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
let pb = req.results!.first!.pixelBuffer
var ci = CIImage(cvPixelBuffer: pb)
ci = ci.transformed(by: CGAffineTransform(scaleX: CGFloat(cg.width) / ci.extent.width, y: CGFloat(cg.height) / ci.extent.height))
let ctx = CIContext()
let out = ctx.createCGImage(ci, from: CGRect(x: 0, y: 0, width: cg.width, height: cg.height))!
let rep = NSBitmapImageRep(cgImage: out)
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: a[2]))
