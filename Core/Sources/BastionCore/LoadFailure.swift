import Foundation

/// Why a page didn't open, worked out from the error WebKit reported, with the wording for the error page.
public struct LoadFailure: Equatable, Sendable {
    public enum Kind: Sendable { case offline, notFound, timeout, unreachable, insecure, other }

    public let kind: Kind
    /// The address that failed (after any redirects), which is what Retry opens.
    public let url: String
    /// The system's own description, shown only when the error isn't one we have wording for.
    public let detail: String

    /// Nil when the error isn't a failure the user should see: they pressed stop, a newer navigation took over,
    /// the load turned into a download, or a media player took it.
    public init?(domain: String, code: Int, url: String, detail: String = "") {
        guard url.hasPrefix("http://") || url.hasPrefix("https://") else { return nil }
        if domain == NSURLErrorDomain {
            switch code {
            case NSURLErrorCancelled: return nil
            case NSURLErrorNotConnectedToInternet, -1018, -1020: kind = .offline  // -1018 roaming off, -1020 mobile data off for the app
            case NSURLErrorCannotFindHost, NSURLErrorDNSLookupFailed: kind = .notFound
            case NSURLErrorTimedOut: kind = .timeout
            case NSURLErrorCannotConnectToHost, NSURLErrorNetworkConnectionLost: kind = .unreachable
            case -1206 ... -1200: kind = .insecure  // TLS handshake and certificate errors
            default: kind = .other
            }
        } else {
            // 102: interrupted by a policy decision (downloads, our own redirects). 204: handed to a media player.
            if domain == "WebKitErrorDomain" && (code == 102 || code == 204) { return nil }
            kind = .other
        }
        self.url = url
        self.detail = detail
    }

    public var host: String { URLs.host(url)?.removingPrefix("www.") ?? url }

    /// Whether plain HTTP could work where HTTPS failed. Not when the phone is offline or the name doesn't exist.
    public var httpMightWork: Bool { kind != .offline && kind != .notFound }

    public var title: String {
        switch kind {
        case .offline: return "You're offline"
        case .notFound: return "Can't find this site"
        case .timeout: return "This site took too long to respond"
        case .unreachable: return "Can't connect to this site"
        case .insecure: return "No secure connection"
        case .other: return "This page didn't load"
        }
    }

    public var message: String {
        switch kind {
        case .offline: return "Check your Wi-Fi or mobile data, then try again."
        case .notFound: return "There's no site at \(host). Check the address for typos. If the site has closed, Web history may have a copy."
        case .timeout: return "\(host) may be busy or down, or your connection may be slow."
        case .unreachable: return "\(host) refused or dropped the connection. It may be down for the moment."
        case .insecure: return "Bastion couldn't set up a secure connection to \(host), so it didn't open the page."
        case .other: return detail.nilIfBlank ?? "Something went wrong while opening \(host)."
        }
    }
}
