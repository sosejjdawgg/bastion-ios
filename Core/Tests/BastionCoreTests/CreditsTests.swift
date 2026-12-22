import XCTest
@testable import BastionCore

final class CreditsTests: XCTestCase {
    func testEveryBundledListIsCreditedOnce() {
        XCTAssertEqual(Credits.filterLists.flatMap(\.listIds).sorted(), FilterSet.lists.map(\.id).sorted())
    }

    func testLinksAreHttps() {
        for c in Credits.filterLists + Credits.libraries {
            XCTAssertFalse(c.links.isEmpty, c.name)
            for l in c.links { XCTAssertEqual(URL(string: l.url)?.scheme, "https", l.url) }
        }
    }
}
