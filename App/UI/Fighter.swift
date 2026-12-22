import SwiftUI
import WebKit

/// Bastion himself: a kung fu stickman who stands on the search bar and knocks trackers and malware back where they
/// came from. Solid white, red bandana, ribbons flying: 1980s pixel art with a modern glow. Drawn with a bundled copy of three.js in a small offline web view (see Resources/fighter).
/// The web view is see-through and much taller than the strip he stands in, so the debris flies over the rest of the page.
/// He's decoration only: touches pass through, VoiceOver skips him, and with Reduce Motion on he just stands guard.
struct FighterStage: View {
    var isPrivate = false
    @State private var visible = false
    private static let height: CGFloat = 164
    /// How far the action spills over the page above and below him.
    fileprivate static let above: CGFloat = 190, below: CGFloat = 360

    var body: some View {
        Color.clear
            .frame(height: Self.height)
            .overlay(alignment: .top) {
                FighterWebView(accent: isPrivate ? "0xA78BFA" : "0x4FD1C5", running: visible)
                    .frame(height: Self.above + Self.height + Self.below)
                    .offset(y: -Self.above)
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
            .onAppear { visible = true }
            .onDisappear { visible = false }
    }
}

private struct FighterWebView: UIViewRepresentable {
    let accent: String
    let running: Bool

    final class Coordinator: NSObject, WKNavigationDelegate {
        var html = ""
        var running = false
        var loaded = false

        func sync(_ wv: WKWebView) {
            if loaded { wv.evaluateJavaScript("window.fighter && window.fighter.run(\(running))", completionHandler: nil) }
        }
        func webView(_ wv: WKWebView, didFinish navigation: WKNavigation!) { loaded = true; sync(wv) }
        func webViewWebContentProcessDidTerminate(_ wv: WKWebView) { loaded = false; wv.loadHTMLString(html, baseURL: nil) }
    }
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = .clear
        wv.scrollView.backgroundColor = .clear
        wv.scrollView.isScrollEnabled = false
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.isUserInteractionEnabled = false
        wv.navigationDelegate = context.coordinator
        context.coordinator.html = Self.html(accent)
        wv.loadHTMLString(context.coordinator.html, baseURL: nil)
        return wv
    }

    func updateUIView(_ wv: WKWebView, context: Context) {
        guard context.coordinator.running != running else { return }
        context.coordinator.running = running
        context.coordinator.sync(wv)
    }

    static func dismantleUIView(_ wv: WKWebView, coordinator: Coordinator) { coordinator.running = false; coordinator.sync(wv); wv.stopLoading() }

    private static func html(_ accent: String) -> String {
        let script = ["window.FIGHTER = { accent: \(accent), above: \(Int(FighterStage.above)), below: \(Int(FighterStage.below)), autoplay: false };", Files.bundled("fighter/three.min.js") ?? "", Files.bundled("fighter/fighter.js") ?? ""]
        return (Files.bundled("fighter/fighter.html") ?? "").replacingOccurrences(of: "/*SCRIPT*/", with: script.joined(separator: "\n"))
    }
}
