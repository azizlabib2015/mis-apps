import Foundation

/// Ruta Pilla: llegar más barato combinando vuelos con tren/bus.
/// Vuelos = precios del proveedor. Tramos de tierra = ESTIMACIÓN por distancia (siempre marcada en la interfaz).
enum RouteFinder {
    static let hubs = ["BGY", "STN", "CRL", "BVA", "MXP", "DUB", "BUD", "EIN", "CIA", "WMI", "BCN", "MAD", "LIS", "OPO", "TSF"]
    static let airportMinutes = 90

    struct Params: Sendable {
        var origin: Airport
        var dest: Airport
        var from: Date
        var to: Date
        var radiusKm: Double
        var maxExtraHours: Double
        var maxTransfers: Int
        var allowOvernight: Bool
    }
    struct Result: Sendable { let direct: RouteOption?; let options: [RouteOption]; let checked: Int }

    static func estimateLeg(_ a: Airport, _ b: Airport) -> GroundLeg {
        let km = Geo.haversine(a.lat, a.lon, b.lat, b.lon)
        let road = km * 1.3
        let border = a.country != b.country
        let mode = km < 35 ? "metro/cercanías" : km < 120 ? "bus" : "tren"
        let minutes = Int(25 + road / (km < 300 ? 65 : 85) * 60) + (border ? 15 : 0)
        let pMin = max(3, (road * (mode == "tren" ? 0.06 : 0.05) + (border ? 4 : 0)).rounded())
        let pMax = max(pMin + 4, (road * (mode == "tren" ? 0.15 : 0.11) + (border ? 8 : 0)).rounded())
        let note = border ? "Cruza frontera: lleva documentación" : mode == "bus" ? "Bus regional o lanzadera" : mode == "tren" ? "Tren regional o de media distancia" : "Transporte urbano"
        return GroundLeg(id: "\(a.iata)>\(b.iata)", from: a, to: b, km: km, mode: mode, minutes: minutes, priceMin: pMin, priceMax: pMax, note: note)
    }

    private static func arrival(_ f: Flight) -> Date { f.departAt.addingTimeInterval(Double(f.durationTo) * 60) }

    private static func build(id: String, title: String, strategy: RouteOption.Strategy, steps: [RouteStep]) -> RouteOption {
        var cost = 0.0, minutes = 0, transfers = 0
        var flights: [Flight] = []
        for s in steps {
            switch s {
            case .flight(let f): cost += f.price; minutes += f.durationTo + airportMinutes; transfers += f.transfers; flights.append(f)
            case .ground(let l): cost += l.cost; minutes += l.minutes
            }
        }
        var overnight = false
        if flights.count == 2 {
            minutes += Int(flights[1].departAt.timeIntervalSince(arrival(flights[0])) / 60) - airportMinutes
            overnight = !Dates.cal.isDate(flights[0].departAt, inSameDayAs: flights[1].departAt)
        }
        return RouteOption(id: id, title: title, why: nil, strategy: strategy, steps: steps, totalCost: cost.rounded(), totalMinutes: minutes,
                           transfers: transfers + max(0, flights.count - 1), overnight: overnight, risky: flights.count > 1)
    }

    @MainActor
    static func find(provider: any FlightProvider, airports: [Airport], p: Params, progress: (String) -> Void) async -> Result {
        let byIata = Dictionary(airports.map { ($0.iata, $0) }, uniquingKeysWith: { a, _ in a })
        var originCands = Geo.nearest(airports, lat: p.origin.lat, lon: p.origin.lon, count: 4, maxKm: 260).map(\.airport)
        if !originCands.contains(p.origin) { originCands.insert(p.origin, at: 0) }
        let destNear = Geo.nearest(airports, lat: p.dest.lat, lon: p.dest.lon, count: 10, maxKm: p.radiusKm).map(\.airport).filter { $0 != p.dest }
        let destCands = [p.dest] + destNear.prefix(6)

        var pairs: [(String, String)] = [(p.origin.iata, p.dest.iata)]
        func add(_ o: String, _ d: String) { if o != d && !pairs.contains(where: { $0 == (o, d) }) { pairs.append((o, d)) } }
        for d in destCands { add(p.origin.iata, d.iata) }
        for o in originCands.prefix(3) { for d in destCands.prefix(4) { add(o.iata, d.iata) } }
        pairs = Array(pairs.prefix(16))

        let from = p.from, to = max(p.from, p.to)
        @Sendable func query(_ o: String, _ d: String) async throws -> [Flight] {
            try await provider.searchCheapest(query: SearchQuery(origins: [o], destinations: [d], departFrom: from, departTo: to, oneWay: true,
                                                                 nightsMin: 1, nightsMax: 1, maxPrice: 0, directOnly: false, passengers: 1))
        }
        progress("Comparando \(pairs.count) combinaciones de aeropuertos…")
        let pairPayload = pairs.map { [$0.0, $0.1] }
        let flightRes = await concurrentMap(pairPayload, limit: 4) { try await query($0[0], $0[1]).first }

        progress("Probando escalas en hubs low-cost…")
        let hubList = hubs.filter { $0 != p.origin.iata && $0 != p.dest.iata }.compactMap { byIata[$0] }
            .sorted { Geo.haversine($0.lat, $0.lon, p.dest.lat, p.dest.lon) < Geo.haversine($1.lat, $1.lon, p.dest.lat, p.dest.lon) }
            .prefix(3).map(\.iata)
        let originIata = p.origin.iata, destIata = p.dest.iata
        let hubRes = await concurrentMap(Array(hubList), limit: 2) { h -> [Flight]? in
            async let a = query(originIata, h)
            async let b = query(h, destIata)
            let (la, lb) = try await (a, b)
            var best: [Flight]?
            for f1 in la.prefix(25) { for f2 in lb.prefix(25) {
                let gap = f2.departAt.timeIntervalSince(arrival(f1)) / 60
                guard gap >= 240 && gap <= 30 * 60 else { continue }
                if best == nil || f1.price + f2.price < best![0].price + best![1].price { best = [f1, f2] }
            } }
            return best
        }

        progress("Estimando trenes y buses…")
        var options: [RouteOption] = []
        var direct: RouteOption?
        for (i, r) in flightRes.enumerated() {
            guard case .success(let f?) = r, let o = byIata[pairs[i].0], let d = byIata[pairs[i].1] else { continue }
            var steps: [RouteStep] = []
            if o != p.origin { steps.append(.ground(estimateLeg(p.origin, o))) }
            steps.append(.flight(f))
            if d != p.dest { steps.append(.ground(estimateLeg(d, p.dest))) }
            let altO = o != p.origin, altD = d != p.dest
            let strategy: RouteOption.Strategy = altO && altD ? .combinada : altD ? .destinoAlternativo : altO ? .origenAlternativo : .directo
            let title: String = switch strategy {
            case .directo: "Directo a \(d.city)"
            case .destinoAlternativo: "Vuela a \(d.city) y sigue por tierra"
            case .origenAlternativo: "Sal desde \(o.city)"
            default: "\(o.city) → \(d.city) + tierra"
            }
            let opt = build(id: "\(o.iata)-\(d.iata)", title: title, strategy: strategy, steps: steps)
            if strategy == .directo { direct = opt } else { options.append(opt) }
        }
        for (i, r) in hubRes.enumerated() {
            guard case .success(let fl?) = r, let h = byIata[hubList[i]] else { continue }
            options.append(build(id: "hub-\(h.iata)", title: "Vía \(h.city) (2 billetes)", strategy: .hub, steps: [.flight(fl[0]), .flight(fl[1])]))
        }
        if let ref = direct {
            options = options.map { var o = $0; o.savings = ref.totalCost - o.totalCost; o.extraMinutes = o.totalMinutes - ref.totalMinutes; return o }
        }
        let filtered = options.filter { o in
            o.transfers <= p.maxTransfers && (p.allowOvernight || !o.overnight) && (direct == nil || Double(o.extraMinutes) <= p.maxExtraHours * 60)
        }.sorted { $0.totalCost < $1.totalCost }
        return Result(direct: direct, options: Array(filtered.prefix(12)), checked: pairs.count + hubList.count * 2)
    }

    struct LinkItem: Hashable { let label: String; let url: URL }
    static func groundLinks(_ l: GroundLeg) -> [LinkItem] {
        func enc(_ s: String) -> String { s.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? s }
        return [
            LinkItem(label: "Google Maps", url: URL(string: "https://www.google.com/maps/dir/?api=1&origin=\(l.from.lat),\(l.from.lon)&destination=\(l.to.lat),\(l.to.lon)&travelmode=transit")!),
            LinkItem(label: "Omio", url: URL(string: "https://www.omio.es/search?departure=\(enc(l.from.city))&arrival=\(enc(l.to.city))")!),
            LinkItem(label: "Trainline", url: URL(string: "https://www.thetrainline.com/es")!),
            LinkItem(label: "FlixBus", url: URL(string: "https://www.flixbus.es/")!),
            LinkItem(label: "BlaBlaCar", url: URL(string: "https://www.blablacar.es/search?fn=\(enc(l.from.city))&tn=\(enc(l.to.city))")!),
        ]
    }
}
