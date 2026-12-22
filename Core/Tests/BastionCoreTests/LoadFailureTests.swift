import XCTest
@testable import BastionCore

final class LoadFailureTests: XCTestCase {
    private func kind(_ code: Int) -> LoadFailure.Kind? {
        LoadFailure(domain: NSURLErrorDomain, code: code, url: "https://www.example.com/a")?.kind
    }

    func testKinds() {
        XCTAssertEqual(kind(-1009), .offline)
        XCTAssertEqual(kind(-1020), .offline)
        XCTAssertEqual(kind(-1003), .notFound)
        XCTAssertEqual(kind(-1006), .notFound)
        XCTAssertEqual(kind(-1001), .timeout)
        XCTAssertEqual(kind(-1004), .unreachable)
        XCTAssertEqual(kind(-1005), .unreachable)
        XCTAssertEqual(kind(-1200), .insecure)
        XCTAssertEqual(kind(-1202), .insecure)
        XCTAssertEqual(kind(-1206), .insecure)
        XCTAssertEqual(kind(-1007), .other)
    }

    func testNotShown() {
        XCTAssertNil(kind(-999))
        XCTAssertNil(LoadFailure(domain: "WebKitErrorDomain", code: 102, url: "https://example.com/file.zip"))
        XCTAssertNil(LoadFailure(domain: "WebKitErrorDomain", code: 204, url: "https://example.com/video.mp4"))
        XCTAssertNil(LoadFailure(domain: NSURLErrorDomain, code: -1009, url: "about:blank"))
    }

    func testHttpFallbackOnlyWhenItCouldHelp() {
        func might(_ code: Int) -> Bool? { LoadFailure(domain: NSURLErrorDomain, code: code, url: "https://example.com/")?.httpMightWork }
        XCTAssertEqual(might(-1009), false)
        XCTAssertEqual(might(-1003), false)
        XCTAssertEqual(might(-1001), true)
        XCTAssertEqual(might(-1004), true)
        XCTAssertEqual(might(-1200), true)
    }

    func testWording() {
        let f = LoadFailure(domain: NSURLErrorDomain, code: -1003, url: "https://www.example.com/a")
        XCTAssertEqual(f?.host, "example.com")
        XCTAssertEqual(f?.message.contains("no site at example.com"), true)
        XCTAssertEqual(LoadFailure(domain: "WebKitErrorDomain", code: 104, url: "https://example.com/", detail: "Blocked")?.message, "Blocked")
        XCTAssertEqual(LoadFailure(domain: "WebKitErrorDomain", code: 104, url: "https://example.com/")?.message, "Something went wrong while opening example.com.")
    }
}
