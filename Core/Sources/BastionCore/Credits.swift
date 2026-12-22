import Foundation

/// Attribution for third-party work that ships inside the app, shown on the About screen.
public struct Credit: Identifiable, Sendable {
    public struct Link: Identifiable, Sendable {
        public let title: String
        public let url: String
        public var id: String { url }
    }

    public let id: String
    public let name: String
    public let author: String
    /// Ids of the `FilterSet.lists` this credit covers; empty for anything that isn't a filter list.
    public let listIds: [String]
    public let license: String
    public let detail: String
    public let links: [Link]
    /// Bundled license text to show in full (a file in App/Resources/licenses, without its extension).
    public let licenseFile: String?
    /// Short copyright and permission notice that the license asks to be reproduced.
    public let notice: String?
}

public enum Credits {
    /// Every bundled filter list is covered here; `CreditsTests` fails if a list is added without a credit.
    public static let filterLists: [Credit] = [
        Credit(id: "easylist", name: "EasyList and EasyPrivacy", author: "The EasyList authors",
               listIds: ["easylist", "easyprivacy"],
               license: "GPL 3.0 or later, or CC BY-SA 3.0 or later",
               detail: "Blocks ads and trackers.",
               links: [.init(title: "easylist.to", url: "https://easylist.to/"),
                       .init(title: "License terms", url: "https://easylist.to/pages/licence.html"),
                       .init(title: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/")],
               licenseFile: "gpl-3.0", notice: nil),
        Credit(id: "ublock", name: "uBlock filters", author: "The uBlock Origin contributors",
               listIds: ["ublock", "ublock-quick", "ublock-badware"],
               license: "GPL 3.0",
               detail: "The main, quick fixes and badware risks lists.",
               links: [.init(title: "uAssets on GitHub", url: "https://github.com/uBlockOrigin/uAssets")],
               licenseFile: "gpl-3.0", notice: nil),
        Credit(id: "peterlowe", name: "Peter Lowe's blocklist", author: "Peter Lowe",
               listIds: ["peterlowe"],
               license: "McRae General Public License (non-commercial use only)",
               detail: "Blocks ad and tracking servers.",
               links: [.init(title: "pgl.yoyo.org", url: "https://pgl.yoyo.org/adservers/"),
                       .init(title: "License terms", url: "https://pgl.yoyo.org/license/")],
               licenseFile: nil, notice: nil),
        Credit(id: "urlhaus", name: "URLhaus malicious hosts", author: "abuse.ch (data), Ming Di Leom (urlhaus-filter)",
               listIds: ["urlhaus"],
               license: "CC0 1.0 and MIT",
               detail: "Blocks sites that spread malware. Not endorsed by abuse.ch.",
               links: [.init(title: "URLhaus", url: "https://urlhaus.abuse.ch/"),
                       .init(title: "urlhaus-filter on GitLab", url: "https://gitlab.com/malware-filter/urlhaus-filter"),
                       .init(title: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/")],
               licenseFile: nil, notice: mit("2023 Ming Di Leom")),
        Credit(id: "nocoin", name: "NoCoin", author: "Hosh and contributors",
               listIds: ["nocoin"],
               license: "MIT",
               detail: "Blocks cryptocurrency miners that run in web pages.",
               links: [.init(title: "NoCoin on GitHub", url: "https://github.com/hoshsadiq/adblock-nocoin-list")],
               licenseFile: nil, notice: mit("2017 Hosh"))
    ]

    public static let libraries: [Credit] = [
        Credit(id: "swiftsoup", name: "SwiftSoup", author: "Nabil Chatbi",
               listIds: [],
               license: "MIT",
               detail: "Reads HTML for search results, feeds and reader view.",
               links: [.init(title: "SwiftSoup on GitHub", url: "https://github.com/scinfu/SwiftSoup")],
               licenseFile: nil, notice: mit("2016 Nabil Chatbi")),
        Credit(id: "threejs", name: "three.js", author: "three.js authors",
               listIds: [],
               license: "MIT",
               detail: "Draws the animated stickman on the home page.",
               links: [.init(title: "threejs.org", url: "https://threejs.org")],
               licenseFile: nil, notice: mit("2010-2026 three.js authors"))
    ]

    private static func mit(_ holder: String) -> String {
        """
        MIT License

        Copyright (c) \(holder)

        Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

        The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

        THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
        """
    }
}
