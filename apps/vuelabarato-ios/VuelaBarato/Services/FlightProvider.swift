import Foundation

enum FlightError: LocalizedError, Sendable {
    case network, quota, invalidToken, upstream(String), badRequest
    var errorDescription: String? {
        switch self {
        case .network: "Sin conexión. Revisa tu internet y vuelve a intentarlo."
        case .quota: "Se ha agotado la cuota gratuita de precios por ahora. Prueba en un rato."
        case .invalidToken: "El token de Travelpayouts no es válido. Revísalo en Ajustes."
        case .upstream(let m): "El proveedor de precios ha fallado (\(m))."
        case .badRequest: "La búsqueda tiene algún dato raro. Revisa origen y destino."
        }
    }
}

protocol FlightProvider: Sendable {
    var name: String { get }
    var isDemo: Bool { get }
    func searchCheapest(query: SearchQuery) async throws -> [Flight]
    func searchAnywhere(origin: String, budget: Double, dateRange: ClosedRange<Date>) async throws -> [Flight]
    func priceCalendar(origin: String, destination: String, month: Date, oneWay: Bool, nights: Int, directOnly: Bool) async throws -> [Date: Flight]
}

extension FlightProvider {
    func searchAnywhere(origin: String, budget: Double, dateRange: ClosedRange<Date>) async throws -> [Flight] {
        try await searchCheapest(query: SearchQuery(origins: [origin], destinations: [], departFrom: dateRange.lowerBound, departTo: dateRange.upperBound,
                                                    oneWay: false, nightsMin: 2, nightsMax: 7, maxPrice: budget, directOnly: false, passengers: 1))
    }
}

// MARK: - Utilidades compartidas

enum Dates {
    static let cal: Calendar = { var c = Calendar(identifier: .gregorian); c.locale = Locale(identifier: "es_ES"); c.firstWeekday = 2; return c }()
    static func ymd(_ d: Date) -> String { let c = cal.dateComponents([.year, .month, .day], from: d); return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!) }
    static func ym(_ d: Date) -> String { String(ymd(d).prefix(7)) }
    static func parseYMD(_ s: String) -> Date? {
        let p = s.split(separator: "-").compactMap { Int($0) }
        guard p.count >= 2 else { return nil }
        return cal.date(from: DateComponents(year: p[0], month: p[1], day: p.count > 2 ? p[2] : 1))
    }
    static func add(_ d: Date, days: Int) -> Date { cal.date(byAdding: .day, value: days, to: d)! }
    static var today: Date { cal.startOfDay(for: .now) }
    static func nights(_ a: Date, _ b: Date) -> Int { cal.dateComponents([.day], from: cal.startOfDay(for: a), to: cal.startOfDay(for: b)).day ?? 0 }
    static func months(from: Date, to: Date) -> [Date] {
        var out: [Date] = []
        var d = cal.date(from: cal.dateComponents([.year, .month], from: from))!
        while d <= to && out.count < 12 { out.append(d); d = cal.date(byAdding: .month, value: 1, to: d)! }
        return out
    }
    static func endOfMonth(_ d: Date) -> Date { cal.date(byAdding: DateComponents(month: 1, day: -1), to: cal.date(from: cal.dateComponents([.year, .month], from: d))!)! }
}

func googleFlightsURL(_ o: String, _ d: String, _ dep: Date, _ ret: Date?) -> URL {
    let q = "Flights from \(o) to \(d) on \(Dates.ymd(dep))" + (ret.map { " returning \(Dates.ymd($0))" } ?? " one way")
    var c = URLComponents(string: "https://www.google.com/travel/flights")!
    c.queryItems = [.init(name: "q", value: q), .init(name: "hl", value: "es"), .init(name: "curr", value: "EUR")]
    return c.url!
}

/// Filtra por fechas, noches, directos y precio (los datos llegan por meses).
func applyFilters(_ list: [Flight], _ q: SearchQuery) -> [Flight] {
    let from = Dates.cal.startOfDay(for: q.departFrom), to = Dates.add(Dates.cal.startOfDay(for: q.departTo), days: 1)
    return list.filter { f in
        guard f.departAt >= from && f.departAt < to else { return false }
        if q.directOnly && (f.transfers > 0 || (f.returnTransfers ?? 0) > 0) { return false }
        if q.maxPrice > 0 && f.price > q.maxPrice { return false }
        if !q.oneWay {
            guard let r = f.returnAt else { return false }
            let n = Dates.nights(f.departAt, r)
            if n < q.nightsMin || n > q.nightsMax { return false }
        }
        return true
    }
}

func dedupe(_ list: [Flight]) -> [Flight] {
    var best: [String: Flight] = [:]
    for f in list {
        let k = "\(f.origin)\(f.destination)\(Dates.ymd(f.departAt))\(f.returnAt.map(Dates.ymd) ?? "")\(f.airline)\(f.flightNumber)"
        if let cur = best[k], cur.price <= f.price { continue }
        best[k] = f
    }
    return best.values.sorted { $0.price < $1.price }
}

/// IDs de vuelos "chollo": 30 % por debajo de la mediana de su ruta.
func dealIDs(_ list: [Flight]) -> Set<String> {
    var byRoute: [String: [Double]] = [:]
    for f in list { byRoute[f.origin + f.destination, default: []].append(f.price) }
    let all = list.map(\.price).sorted()
    let globalMed = all.isEmpty ? 0 : all[all.count / 2]
    var out = Set<String>()
    for f in list {
        let p = (byRoute[f.origin + f.destination] ?? []).sorted()
        let ok = p.count >= 3 ? f.price <= p[p.count / 2] * 0.7 : f.price <= globalMed * 0.45
        if ok { out.insert(f.id) }
    }
    return out
}

/// Caché en memoria de 1 hora para no gastar cuota.
actor ResponseCache {
    static let shared = ResponseCache()
    private var store: [String: (Date, Data)] = [:]
    func get(_ k: String) -> Data? {
        guard let e = store[k], Date.now.timeIntervalSince(e.0) < 3600 else { return nil }
        return e.1
    }
    func set(_ k: String, _ d: Data) {
        store[k] = (.now, d)
        if store.count > 200 { store = store.filter { Date.now.timeIntervalSince($0.value.0) < 3600 } }
    }
}

/// Ejecuta tareas en paralelo con límite de concurrencia (TaskGroup con tope).
func concurrentMap<T: Sendable, R: Sendable>(_ items: [T], limit: Int, _ f: @escaping @Sendable (T) async throws -> R) async -> [Result<R, Error>] {
    await withTaskGroup(of: (Int, Result<R, Error>).self) { group in
        var results = Array<Result<R, Error>?>(repeating: nil, count: items.count)
        var pending = Array(items.enumerated()).reversed().map { ($0.offset, $0.element) }
        for _ in 0..<min(limit, items.count) {
            guard let (i, item) = pending.popLast() else { break }
            group.addTask { do { return (i, .success(try await f(item))) } catch { return (i, .failure(error)) } }
        }
        while let (i, r) = await group.next() {
            results[i] = r
            if let (j, item) = pending.popLast() {
                group.addTask { do { return (j, .success(try await f(item))) } catch { return (j, .failure(error)) } }
            }
        }
        return results.map { $0 ?? .failure(CancellationError()) }
    }
}

// MARK: - Travelpayouts (Aviasales Data API, gratis)

struct TravelpayoutsProvider: FlightProvider {
    let token: String
    var name: String { "Travelpayouts" }
    var isDemo: Bool { false }

    private struct Item: Decodable {
        let origin: String; let destination: String; let origin_airport: String?; let destination_airport: String?
        let price: Double; let airline: String; let flight_number: FlexString?; let departure_at: String; let return_at: String?
        let transfers: Int?; let return_transfers: Int?; let duration: Int?; let duration_to: Int?; let duration_back: Int?; let link: String?
    }
    private struct FlexString: Decodable {
        let value: String
        init(from d: Decoder) throws {
            let c = try d.singleValueContainer()
            if let s = try? c.decode(String.self) { value = s } else if let i = try? c.decode(Int.self) { value = String(i) } else { value = "" }
        }
    }
    private struct ListResponse: Decodable { let success: Bool?; let data: [Item]? }
    private struct MapResponse: Decodable { let success: Bool?; let data: [String: Item]? }

    private static let iso: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime]; return f }()

    private func flight(_ x: Item, base: String) -> Flight? {
        guard let dep = Self.iso.date(from: x.departure_at) else { return nil }
        let ret = x.return_at.flatMap { Self.iso.date(from: $0) }
        let o = x.origin_airport ?? x.origin, d = x.destination_airport ?? x.destination
        let path = (x.link ?? "").hasPrefix("/") ? String((x.link ?? "").dropFirst()) : (x.link ?? "")
        let url = path.isEmpty ? googleFlightsURL(o, d, dep, ret) : (URL(string: base + path) ?? googleFlightsURL(o, d, dep, ret))
        return Flight(id: "\(o)-\(d)-\(x.departure_at)-\(x.return_at ?? "")-\(x.airline)\(x.flight_number?.value ?? "")", origin: o, destination: d,
                      price: x.price, airline: x.airline, flightNumber: x.flight_number?.value ?? "", departAt: dep, returnAt: ret,
                      transfers: x.transfers ?? 0, returnTransfers: x.return_transfers, durationTo: x.duration_to ?? x.duration ?? 0,
                      durationBack: x.duration_back, link: url, isDemo: false)
    }

    private func get(_ endpoint: String, _ items: [URLQueryItem]) async throws -> Data {
        var c = URLComponents(string: "https://api.travelpayouts.com/aviasales/v3/\(endpoint)")!
        c.queryItems = items + [.init(name: "currency", value: "eur"), .init(name: "market", value: "es")]
        let key = c.url!.absoluteString
        if let hit = await ResponseCache.shared.get(key) { return hit }
        var req = URLRequest(url: c.url!)
        req.setValue(token, forHTTPHeaderField: "X-Access-Token")
        req.setValue("gzip, deflate", forHTTPHeaderField: "Accept-Encoding")
        let data: Data, resp: URLResponse
        do { (data, resp) = try await URLSession.shared.data(for: req) } catch { throw FlightError.network }
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        switch code {
        case 200: break
        case 401, 403: throw FlightError.invalidToken
        case 429: throw FlightError.quota
        case 400: throw FlightError.badRequest
        default: throw FlightError.upstream("HTTP \(code)")
        }
        await ResponseCache.shared.set(key, data)
        return data
    }

    func searchCheapest(query q: SearchQuery) async throws -> [Flight] {
        var jobs: [[URLQueryItem]] = []
        let dests = q.destinations.isEmpty ? [""] : q.destinations
        for o in q.origins { for d in dests { for m in Dates.months(from: q.departFrom, to: q.departTo) {
            var base: [URLQueryItem] = [.init(name: "origin", value: o), .init(name: "departure_at", value: Dates.ym(m)),
                                        .init(name: "limit", value: d.isEmpty ? "150" : "60"), .init(name: "sorting", value: "price"),
                                        .init(name: "direct", value: q.directOnly ? "true" : "false")]
            if !d.isEmpty { base.append(.init(name: "destination", value: d)) }
            if q.oneWay { jobs.append(base + [.init(name: "one_way", value: "true")]); continue }
            // Ida y vuelta: Travelpayouts necesita return_at (mes de la vuelta, que puede ser el siguiente)
            let first = max(q.departFrom, m), last = min(q.departTo, Dates.endOfMonth(m))
            for rm in Dates.months(from: Dates.add(first, days: q.nightsMin), to: Dates.add(last, days: q.nightsMax)) {
                jobs.append(base + [.init(name: "one_way", value: "false"), .init(name: "return_at", value: Dates.ym(rm))])
            }
        } } }
        let results = await concurrentMap(Array(jobs.prefix(40)), limit: 4) { items in
            let data = try await get("prices_for_dates", items)
            let r = try JSONDecoder().decode(ListResponse.self, from: data)
            return (r.data ?? []).compactMap { flight($0, base: "https://www.aviasales.com/") }
        }
        let ok = results.compactMap { try? $0.get() }.flatMap { $0 }
        if ok.isEmpty, case .failure(let e)? = results.first(where: { if case .failure = $0 { true } else { false } }) { throw e }
        return dedupe(applyFilters(ok, q))
    }

    func priceCalendar(origin: String, destination: String, month: Date, oneWay: Bool, nights: Int, directOnly: Bool) async throws -> [Date: Flight] {
        var items: [URLQueryItem] = [.init(name: "origin", value: origin), .init(name: "destination", value: destination), .init(name: "group_by", value: "departure_at"),
                                     .init(name: "departure_at", value: Dates.ym(month)), .init(name: "direct", value: directOnly ? "true" : "false")]
        if !oneWay { items.append(.init(name: "trip_duration", value: String(max(1, nights)))) }
        let data = try await get("grouped_prices", items)
        let r = try JSONDecoder().decode(MapResponse.self, from: data)
        var out: [Date: Flight] = [:]
        for (day, x) in r.data ?? [:] { if let d = Dates.parseYMD(day), let f = flight(x, base: "https://www.aviasales.com/search/") { out[d] = f } }
        return out
    }
}

// MARK: - Datos de demostración

struct MockFlightProvider: FlightProvider {
    var name: String { "Demostración" }
    var isDemo: Bool { true }
    let airports: [String: Airport]

    static let demoDests = ["BCN", "MAD", "PMI", "TFS", "LPA", "BIO", "LIS", "OPO", "FCO", "BGY", "MXP", "NAP", "VCE", "PSA", "ORY", "BVA", "CDG", "LYS", "NCE", "GVA",
                            "BSL", "STN", "LGW", "DUB", "EDI", "AMS", "BRU", "CRL", "BER", "MUC", "VIE", "BTS", "PRG", "BUD", "KRK", "WAW", "ATH", "MLA", "RAK",
                            "TNG", "FEZ", "CPH", "KEF", "IST", "OTP", "ZAG", "SPU", "DBV", "CTA", "PMO", "BRI", "ZRH", "TLS", "MRS", "FAO", "SCQ", "ALC", "VLC",
                            "AGP", "IBZ", "MAH", "GNB", "CMF", "NCY", "DLE"]
    static let airlines = ["FR", "FR", "FR", "VY", "VY", "U2", "IB", "UX", "V7", "W6", "TP"]

    private struct RNG { var h: UInt64
        init(_ s: String) { var x: UInt64 = 1469598103934665603; for b in s.utf8 { x ^= UInt64(b); x = x &* 1099511628211 }; h = x == 0 ? 1 : x }
        mutating func next() -> Double { h ^= h << 13; h ^= h >> 7; h ^= h << 17; return Double(h % 10000) / 10000 }
    }

    func gen(_ o: String, _ d: String, _ day: Date, oneWay: Bool, nights: Int) -> Flight? {
        guard let a = airports[o], let b = airports[d], o != d else { return nil }
        var r = RNG("\(o)\(d)\(Dates.ymd(day))\(oneWay)\(nights)")
        if r.next() < 0.12 { return nil }
        let km = Geo.haversine(a.lat, a.lon, b.lat, b.lon)
        let wd = Dates.cal.component(.weekday, from: day) // 1 = domingo
        let factor = (wd == 6 || wd == 1) ? 1.35 : (wd == 3 || wd == 4) ? 0.8 : 1
        var base = (18 + km * 0.045) * factor * (0.6 + r.next() * 0.9)
        if r.next() < 0.07 { base *= 0.45 }
        let airline = Self.airlines[Int(r.next() * Double(Self.airlines.count)) % Self.airlines.count]
        let transfers = km > 1800 && r.next() < 0.6 ? 1 : km > 700 && r.next() < 0.15 ? 1 : 0
        let dur = Int(35 + km / 12.5) + transfers * Int(70 + r.next() * 120)
        let dep = Dates.cal.date(bySettingHour: 6 + Int(r.next() * 15), minute: [0, 5, 15, 25, 30, 40, 50, 55][Int(r.next() * 8) % 8], second: 0, of: day)!
        let ret: Date? = oneWay ? nil : Dates.cal.date(bySettingHour: 8 + Int(r.next() * 13), minute: 10, second: 0, of: Dates.add(day, days: nights))
        let price = max(14, (oneWay ? base : base * (1.7 + r.next() * 0.4)).rounded())
        return Flight(id: "mock-\(o)-\(d)-\(Dates.ymd(day))-\(nights)", origin: o, destination: d, price: price, airline: airline,
                      flightNumber: String(1000 + Int(r.next() * 8999)), departAt: dep, returnAt: ret, transfers: transfers,
                      returnTransfers: oneWay ? nil : transfers, durationTo: dur, durationBack: oneWay ? nil : dur + 8,
                      link: googleFlightsURL(o, d, dep, ret), isDemo: true)
    }

    func searchCheapest(query q: SearchQuery) async throws -> [Flight] {
        try await Task.sleep(for: .milliseconds(Int.random(in: 700...1300)))
        var out: [Flight] = []
        for o in q.origins {
            let dests = q.destinations.isEmpty ? Self.demoDests.filter { d in
                guard let a = airports[o], let b = airports[d] else { return false }
                return Geo.haversine(a.lat, a.lon, b.lat, b.lon) > 250
            } : q.destinations
            for d in dests {
                var day = Dates.cal.startOfDay(for: q.departFrom); var guardN = 0
                while day <= q.departTo && guardN < 62 {
                    guardN += 1
                    var r = RNG("\(o)\(d)\(Dates.ymd(day))n")
                    let n = q.oneWay ? 0 : q.nightsMin + Int(r.next() * Double(q.nightsMax - q.nightsMin + 1))
                    if let f = gen(o, d, day, oneWay: q.oneWay, nights: n) { out.append(f) }
                    day = Dates.add(day, days: q.destinations.isEmpty ? 3 : 1)
                }
            }
        }
        return Array(dedupe(applyFilters(out, q)).prefix(300))
    }

    func priceCalendar(origin: String, destination: String, month: Date, oneWay: Bool, nights: Int, directOnly: Bool) async throws -> [Date: Flight] {
        try await Task.sleep(for: .milliseconds(600))
        var out: [Date: Flight] = [:]
        var d = Dates.cal.date(from: Dates.cal.dateComponents([.year, .month], from: month))!
        let end = Dates.endOfMonth(d)
        while d <= end {
            if let f = gen(origin, destination, d, oneWay: oneWay, nights: max(1, nights)), !directOnly || f.transfers == 0 { out[d] = f }
            d = Dates.add(d, days: 1)
        }
        return out
    }
}
