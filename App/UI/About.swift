import SwiftUI
import BastionCore

/// App version, a short privacy statement, and credits for the filter lists and libraries bundled with the app.
/// Pushed from Controls, so it relies on that screen's NavigationStack.
struct AboutScreen: View {
    static var version: String {
        let info = Bundle.main.infoDictionary
        let v = info?["CFBundleShortVersionString"] as? String ?? "?"
        let b = info?["CFBundleVersion"] as? String ?? "?"
        return "\(v) (\(b))"
    }

    var body: some View {
        Form {
            Section {
                VStack(spacing: 6) {
                    Image(systemName: "shield.lefthalf.filled").font(.system(size: 44)).foregroundStyle(Theme.teal).accessibilityHidden(true)
                    Text("Bastion").font(.title2.weight(.bold)).foregroundStyle(Theme.text)
                    Text("Version \(Self.version)").font(.subheadline).foregroundStyle(Theme.muted).textSelection(.enabled)
                }
                .frame(maxWidth: .infinity)
                .listRowBackground(Color.clear)
            }

            Section("Privacy") {
                Text("Bastion has no accounts, analytics or crash reporting, and sends nothing to its developer. Your history, bookmarks, searches, statistics and settings stay on this phone.")
                    .font(.subheadline).foregroundStyle(Theme.text)
                Text("Your phone connects directly to the sites you open, the search sources you turn on, the publishers and channels you follow, and the Wayback Machine when you use Web history. Filter lists are downloaded from their own sites when you tap Update. Each of these services can see your IP address, and its own privacy policy applies.")
                    .font(.caption).foregroundStyle(Theme.muted)
            }

            Section {
                ForEach(Credits.filterLists) { CreditRow(credit: $0) }
            } header: { Text("Filter lists") } footer: {
                Text("Bastion's blocking depends on the people who maintain these lists. The app converts them into Safari content rules on this phone. The lists stay under their own licenses and come without any warranty.")
            }

            Section("Open-source software") {
                ForEach(Credits.libraries) { CreditRow(credit: $0) }
            }
        }
        .scrollContentBackground(.hidden).background(Theme.bg)
        .navigationTitle("About").navigationBarTitleDisplayMode(.inline)
    }
}

struct CreditRow: View {
    let credit: Credit
    var body: some View {
        NavigationLink { CreditScreen(credit: credit) } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(credit.name).foregroundStyle(Theme.text)
                Text("By \(credit.author)").font(.caption).foregroundStyle(Theme.muted)
                Text(credit.license).font(.caption).foregroundStyle(Theme.muted)
            }
        }
    }
}

struct CreditScreen: View {
    let credit: Credit
    @EnvironmentObject var tm: TabManager
    @EnvironmentObject var router: Router

    var body: some View {
        Form {
            Section {
                Text(credit.detail).font(.subheadline).foregroundStyle(Theme.text)
                LabeledContent("By", value: credit.author)
                LabeledContent("License", value: credit.license)
            }
            Section("Links") {
                ForEach(credit.links) { l in
                    Button { open(l.url) } label: { Label(l.title, systemImage: "arrow.up.right.square") }
                }
            }
            if let file = credit.licenseFile {
                Section { NavigationLink("GNU General Public License 3.0") { LicenseScreen(file: file) } }
            }
            if let notice = credit.notice {
                Section("License notice") { Text(notice).font(.caption).foregroundStyle(Theme.muted).textSelection(.enabled) }
            }
        }
        .scrollContentBackground(.hidden).background(Theme.bg)
        .navigationTitle(credit.name).navigationBarTitleDisplayMode(.inline)
    }

    /// Opens the link in a new tab, staying private if the current tab is, and closes Controls to show it.
    private func open(_ url: String) {
        let tab = tm.newTab(isPrivate: tm.current?.isPrivate ?? false)
        tm.navigate(tab, url)
        router.sheet = nil
    }
}

/// A bundled license in full. Split into paragraphs because one very tall Text may not draw.
struct LicenseScreen: View {
    let file: String
    @State private var paragraphs: [String] = []

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 10) {
                ForEach(Array(paragraphs.enumerated()), id: \.offset) { _, p in
                    Text(p).font(.caption).foregroundStyle(Theme.text).frame(maxWidth: .infinity, alignment: .leading)
                }
            }.padding(16)
        }
        .background(Theme.bg)
        .navigationTitle("License").navigationBarTitleDisplayMode(.inline)
        .onAppear {
            guard paragraphs.isEmpty else { return }
            paragraphs = (Files.bundled("licenses/\(file).txt") ?? "The license text is missing from this build.")
                .components(separatedBy: "\n\n")
                .map { $0.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.joined(separator: " ") }
                .filter { !$0.isEmpty }
        }
    }
}
