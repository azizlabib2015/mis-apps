import SwiftUI
import SwiftData
import BackgroundTasks
import UserNotifications

@main
struct VuelaBaratoApp: App {
    @State private var state = AppState()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(state)
                .modelContainer(PriceWatcher.container)
        }
        .onChange(of: phase) { _, p in if p == .background { PriceWatcher.schedule() } }
        .backgroundTask(.appRefresh(PriceWatcher.taskID)) {
            await PriceWatcher.runInBackground()
        }
    }
}

struct RootView: View {
    @Environment(AppState.self) private var state
    private var scheme: ColorScheme? {
        switch state.theme { case "light": .light; case "auto": nil; default: .dark }
    }

    var body: some View {
        @Bindable var state = state
        ZStack {
            SkyBackground(reduce: state.reduceMotion)
            if state.airports.isEmpty {
                VStack(spacing: 14) { ForEach(0..<4, id: \.self) { _ in SkeletonRow(height: 110) } }.padding()
            } else {
                TabView(selection: $state.tab) {
                    Tab("Buscar", systemImage: "magnifyingglass", value: AppState.Tab.search) { NavigationStack { SearchView() } }
                    Tab("IA", systemImage: "sparkles", value: AppState.Tab.ai) { NavigationStack { AIView() } }
                    Tab("Ruta Pilla", systemImage: "point.topleft.down.to.point.bottomright.curvepath", value: AppState.Tab.route) { NavigationStack { RouteView() } }
                    Tab("Favoritos", systemImage: "heart", value: AppState.Tab.favorites) { NavigationStack { FavoritesView() } }
                        .badge(state.favoritesBadge ? Text("•") : nil)
                    Tab("Ajustes", systemImage: "gearshape", value: AppState.Tab.settings) { NavigationStack { SettingsView() } }
                }
                .sensoryFeedback(.selection, trigger: state.tab)
                .transition(.opacity)
            }
        }
        .tint(DS.rose)
        .preferredColorScheme(scheme)
        .transaction { if state.reduceMotion { $0.animation = nil } }
        .task {
            await state.loadAirports()
            let drops = await PriceWatcher.check(context: PriceWatcher.container.mainContext, provider: state.provider, force: false)
            if !drops.isEmpty { state.favoritesBadge = true }
        }
    }
}

/// Revisa los precios de las búsquedas guardadas al abrir la app y en segundo plano (BackgroundTasks),
/// y avisa con notificaciones LOCALES (no hace falta cuenta de pago ni push remotas).
enum PriceWatcher {
    static let taskID = "com.aziz.vuelabarato.precios"
    @MainActor static let container: ModelContainer = {
        do { return try ModelContainer(for: SavedSearch.self, PricePoint.self) }
        catch { fatalError("No se pudo crear la base de datos: \(error)") }
    }()

    static func schedule() {
        let req = BGAppRefreshTaskRequest(identifier: taskID)
        req.earliestBeginDate = Date(timeIntervalSinceNow: 4 * 3600)
        try? BGTaskScheduler.shared.submit(req)
    }

    @MainActor static func runInBackground() async {
        schedule()
        let token = Keychain.get(.travelpayouts)
        guard let token, !UserDefaults.standard.bool(forKey: "forceDemo") else { return }
        _ = await check(context: container.mainContext, provider: TravelpayoutsProvider(token: token), force: true)
    }

    /// Devuelve las etiquetas de las búsquedas cuyo precio ha bajado.
    @MainActor static func check(context: ModelContext, provider: any FlightProvider, force: Bool) async -> [String] {
        let last = UserDefaults.standard.double(forKey: "lastPriceCheck")
        guard force || Date.now.timeIntervalSince1970 - last > 3 * 3600 else { return [] }
        UserDefaults.standard.set(Date.now.timeIntervalSince1970, forKey: "lastPriceCheck")
        let saved = (try? context.fetch(FetchDescriptor<SavedSearch>(sortBy: [SortDescriptor(\.createdAt, order: .reverse)]))) ?? []
        var drops: [String] = []
        for s in saved.prefix(8) {
            guard var q = s.query, q.departTo >= Dates.today else { continue }
            q.departFrom = max(q.departFrom, Dates.today)
            guard let best = try? await provider.searchCheapest(query: q).first?.price else { continue }
            s.history.append(PricePoint(date: .now, price: best))
            if let prev = s.lastPrice, best < prev - 1 { s.dropped = (prev - best).rounded(); drops.append("\(s.label): −\(Int(prev - best)) €") } else { s.dropped = nil }
            s.lastPrice = best
        }
        try? context.save()
        if !drops.isEmpty {
            let c = UNMutableNotificationContent()
            c.title = "📉 ¡Ha bajado el precio!"
            c.body = drops.joined(separator: "\n")
            c.sound = .default
            try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "vb-drop-\(Date.now.timeIntervalSince1970)", content: c, trigger: nil))
        }
        return drops
    }
}
