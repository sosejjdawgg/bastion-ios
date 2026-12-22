import SwiftUI
import BastionCore

/// Shown over the web view when a page couldn't be loaded. It stays up while Retry is running, until a page arrives.
struct LoadErrorView: View {
    @ObservedObject var tab: BrowserTab
    let failure: LoadFailure
    @EnvironmentObject var tm: TabManager
    @EnvironmentObject var router: Router

    private var icon: String {
        switch failure.kind {
        case .offline: return "wifi.slash"
        case .notFound: return "magnifyingglass"
        case .timeout: return "clock"
        case .insecure: return "lock.slash"
        case .unreachable, .other: return "exclamationmark.triangle"
        }
    }

    var body: some View {
        GeometryReader { g in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Image(systemName: icon).font(.system(size: 26, weight: .semibold)).foregroundStyle(Theme.bg)
                        .frame(width: 56, height: 56)
                        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.warn))
                        .accessibilityHidden(true)
                    Text(failure.title).font(.title2.bold()).foregroundStyle(Theme.text).padding(.top, 8)
                        .accessibilityAddTraits(.isHeader)
                    Text(failure.message).font(.body).foregroundStyle(Theme.muted)
                    Text(failure.url).font(.caption).foregroundStyle(Theme.muted).lineLimit(2).truncationMode(.middle)
                    Button { tm.retry(tab) } label: {
                        HStack(spacing: 8) {
                            if tab.loading { ProgressView().tint(Theme.bg); Text("Trying again…") } else { Text("Retry") }
                        }.bold().frame(maxWidth: .infinity).frame(minHeight: 36)
                    }
                    .buttonStyle(.borderedProminent).tint(Theme.teal).foregroundStyle(Theme.bg).disabled(tab.loading).padding(.top, 8)
                    Button { router.sheet = .webHistory } label: {
                        Text("Try Web history").bold().frame(maxWidth: .infinity).frame(minHeight: 36)
                    }
                    .buttonStyle(.bordered).tint(Theme.teal)
                }
                .frame(maxWidth: 420, alignment: .leading)
                .padding(28)
                .frame(maxWidth: .infinity, minHeight: g.size.height)
            }
        }
        .background(Theme.bg)
    }
}
