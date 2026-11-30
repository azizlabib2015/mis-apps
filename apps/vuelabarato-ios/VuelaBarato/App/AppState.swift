import Foundation
import Observation

/// Estado global: aeropuertos, origen (ubicación o manual), ajustes y proveedor de vuelos.
@MainActor
@Observable
final class AppState {
    private(set) var airports: [Airport] = []
    private(set) var byIata: [String: Airport] = [:]
    let location = LocationService()

    // Ajustes (persisten en UserDefaults)
    var manualOrigin: String? { didSet { UserDefaults.standard.set(manualOrigin, forKey: "manualOrigin") } }
    var radiusKm: Double { didSet { UserDefaults.standard.set(radiusKm, forKey: "radiusKm") } }
    var multiOrigin: Bool { didSet { UserDefaults.standard.set(multiOrigin, forKey: "multiOrigin") } }
    var budget: Double { didSet { UserDefaults.standard.set(budget, forKey: "budget") } }
    var passengers: Int { didSet { UserDefaults.standard.set(passengers, forKey: "passengers") } }
    var forceDemo: Bool { didSet { UserDefaults.standard.set(forceDemo, forKey: "forceDemo") } }
    var reduceMotion: Bool { didSet { UserDefaults.standard.set(reduceMotion, forKey: "reduceMotion") } }
    var routeRadiusKm: Double { didSet { UserDefaults.standard.set(routeRadiusKm, forKey: "routeRadiusKm") } }
    var theme: String { didSet { UserDefaults.standard.set(theme, forKey: "theme") } } // auto | dark | light
    var locationIntroSeen: Bool { didSet { UserDefaults.standard.set(locationIntroSeen, forKey: "locationIntroSeen") } }

    // Claves (Keychain)
    var travelpayoutsToken: String { didSet { Keychain.set(.travelpayouts, travelpayoutsToken) } }
    var geminiKey: String { didSet { Keychain.set(.gemini, geminiKey) } }

    // Navegación entre pestañas
    var tab: Tab = .search
    var routeDestination: String?
    var favoritesBadge = false
    enum Tab: Hashable { case search, ai, route, favorites, settings }

    init() {
        let d = UserDefaults.standard
        manualOrigin = d.string(forKey: "manualOrigin")
        radiusKm = d.object(forKey: "radiusKm") as? Double ?? 150
        multiOrigin = d.bool(forKey: "multiOrigin")
        budget = d.object(forKey: "budget") as? Double ?? 150
        passengers = max(1, d.integer(forKey: "passengers"))
        forceDemo = d.bool(forKey: "forceDemo")
        reduceMotion = d.bool(forKey: "reduceMotion")
        routeRadiusKm = d.object(forKey: "routeRadiusKm") as? Double ?? 300
        theme = d.string(forKey: "theme") ?? "dark"
        locationIntroSeen = d.bool(forKey: "locationIntroSeen")
        travelpayoutsToken = Keychain.get(.travelpayouts) ?? ""
        geminiKey = Keychain.get(.gemini) ?? ""
    }

    func loadAirports() async {
        guard airports.isEmpty else { return }
        let list = await AirportDB.load()
        airports = list
        byIata = Dictionary(list.map { ($0.iata, $0) }, uniquingKeysWith: { a, _ in a })
        location.refreshIfAllowed()
    }

    var nearby: [(airport: Airport, km: Double)] {
        guard let c = location.coordinate, !airports.isEmpty else { return [] }
        return Geo.nearest(airports, lat: c.lat, lon: c.lon, count: 6, maxKm: 600)
    }

    /// El elegido a mano manda; si no, el más cercano a la ubicación; si no hay nada, Sevilla.
    var origin: Airport? {
        if let m = manualOrigin, let a = byIata[m] { return a }
        return nearby.first?.airport ?? byIata["SVQ"] ?? airports.first
    }
    var isManual: Bool { manualOrigin.flatMap { byIata[$0] } != nil }

    /// "Buscar desde todos los aeropuertos a menos de X km"
    var origins: [Airport] {
        guard let o = origin else { return [] }
        guard multiOrigin else { return [o] }
        let around = Geo.nearest(airports, lat: o.lat, lon: o.lon, count: 6, maxKm: radiusKm).map(\.airport)
        return around.isEmpty ? [o] : around
    }

    func useMyLocation() { manualOrigin = nil; location.request() }

    var provider: any FlightProvider {
        if !forceDemo, !travelpayoutsToken.isEmpty { return TravelpayoutsProvider(token: travelpayoutsToken) }
        return MockFlightProvider(airports: byIata)
    }

    func title(for q: SearchQuery) -> String {
        let o = q.origins.count > 1 ? "\(q.origins.count) aeropuertos" : (byIata[q.origins.first ?? ""]?.city ?? q.origins.first ?? "")
        let d = q.destinations.isEmpty ? "Cualquier destino" : q.destinations.count == 1 ? (byIata[q.destinations[0]]?.city ?? q.destinations[0]) : q.destinationLabel
        return "\(o) → \(d)"
    }
}
