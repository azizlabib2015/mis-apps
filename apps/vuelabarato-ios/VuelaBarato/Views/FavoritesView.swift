import SwiftUI
import SwiftData
import Charts
import UserNotifications

struct FavoritesView: View {
    @Environment(AppState.self) private var state
    @Environment(\.modelContext) private var context
    @Query(sort: \SavedSearch.createdAt, order: .reverse) private var saved: [SavedSearch]
    @State private var checking = false
    @State private var message: String?
    @State private var notifStatus: UNAuthorizationStatus = .notDetermined
    @State private var open: SearchQuery?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                PageHeader(title: "Favoritos", accent: "y alertas", subtitle: "Guarda búsquedas con ♥ y te aviso cuando baje el precio.")
                if !saved.isEmpty {
                    HStack {
                        Button { Task { await check() } } label: { Label(checking ? "Comprobando…" : "Comprobar precios", systemImage: "arrow.clockwise").symbolEffect(.rotate, isActive: checking) }
                            .buttonStyle(GlassButtonStyle()).disabled(checking)
                        if notifStatus == .notDetermined {
                            Button { Task { await askNotifications() } } label: { Label("Activar avisos", systemImage: "bell.badge") }.buttonStyle(GlassButtonStyle())
                        }
                    }
                }
                if let message { Text(message).font(DS.caption()).foregroundStyle(.secondary).transition(.opacity) }
                if saved.isEmpty {
                    EmptyStateView(emoji: "💘", title: "Aún no hay favoritos", text: "En cualquier resultado, pulsa el corazón para guardar la búsqueda y seguir su precio.")
                }
                ForEach(Array(saved.enumerated()), id: \.element.persistentModelID) { i, s in
                    card(s).staggerIn(i)
                        .onTapGesture { open = s.query }
                        .contextMenu { Button("Borrar", systemImage: "trash", role: .destructive) { withAnimation { context.delete(s); try? context.save() } } }
                }
            }
            .padding()
            .padding(.bottom, 30)
        }
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(item: $open) { q in ResultsView(query: q) }
        .task {
            state.favoritesBadge = false
            notifStatus = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        }
    }

    private func card(_ s: SavedSearch) -> some View {
        let points = s.history.sorted { $0.date < $1.date }
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(s.label).font(DS.headline()).lineLimit(1)
                    if let q = s.query { Text("\(Fmt.day(q.departFrom)) – \(Fmt.day(q.departTo)) · \(q.oneWay ? "solo ida" : "\(q.nightsMin)-\(q.nightsMax) noches")").font(DS.caption()).foregroundStyle(.secondary) }
                }
                Spacer()
                VStack(alignment: .trailing) {
                    if let p = s.lastPrice { PriceText(value: p, size: 22, deal: s.dropped != nil) } else { Text("—") }
                    if let d = s.dropped { Tag(text: "📉 −\(Int(d)) €", color: DS.deal) }
                }
            }
            if points.count > 1 {
                Chart(points) { p in
                    LineMark(x: .value("Fecha", p.date), y: .value("Precio", p.price)).interpolationMethod(.catmullRom).foregroundStyle(DS.gradient)
                    AreaMark(x: .value("Fecha", p.date), y: .value("Precio", p.price)).interpolationMethod(.catmullRom)
                        .foregroundStyle(LinearGradient(colors: [DS.rose.opacity(0.3), .clear], startPoint: .top, endPoint: .bottom))
                }
                .chartXAxis(.hidden)
                .frame(height: 70)
            }
            HStack {
                Text("\(points.count) comprobaciones · mín. \(points.map(\.price).min().map(Fmt.money) ?? "—")").font(.caption2).foregroundStyle(.tertiary)
                Spacer()
                Button(role: .destructive) { withAnimation { context.delete(s); try? context.save() } } label: { Image(systemName: "trash") }.buttonStyle(.borderless)
            }
        }
        .glassCard(glow: s.dropped != nil)
    }

    private func check() async {
        checking = true
        let drops = await PriceWatcher.check(context: context, provider: state.provider, force: true)
        withAnimation { checking = false; message = drops.isEmpty ? "Precios al día: sin bajadas por ahora." : "📉 " + drops.joined(separator: " · ") }
    }

    private func askNotifications() async {
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
        notifStatus = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
    }
}
