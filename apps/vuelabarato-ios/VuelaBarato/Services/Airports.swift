import Foundation
import CoreLocation

/// Aeropuertos comerciales de OurAirports (large/medium, vuelos regulares, IATA de 3 letras).
/// Lee airports.csv si el script lo ha descargado; si no, el airports.json incluido.
enum AirportDB {
    static func load() async -> [Airport] {
        await Task.detached(priority: .userInitiated) {
            if let url = Bundle.main.url(forResource: "airports", withExtension: "csv"),
               let text = try? String(contentsOf: url, encoding: .utf8) {
                let list = parseCSV(text)
                if !list.isEmpty { return list }
            }
            guard let url = Bundle.main.url(forResource: "airports", withExtension: "json"),
                  let data = try? Data(contentsOf: url),
                  let rows = try? JSONSerialization.jsonObject(with: data) as? [[Any]] else { return [] }
            return rows.compactMap { r -> Airport? in
                guard r.count >= 7, let iata = r[0] as? String, let name = r[1] as? String, let city = r[2] as? String,
                      let country = r[3] as? String, let lat = (r[4] as? NSNumber)?.doubleValue, let lon = (r[5] as? NSNumber)?.doubleValue,
                      let large = (r[6] as? NSNumber)?.intValue else { return nil }
                return Airport(iata: iata, name: name, city: spanishCity(iata: iata, city: city, name: name), country: country, lat: lat, lon: lon, large: large == 1)
            }
        }.value
    }

    static func parseCSV(_ text: String) -> [Airport] {
        var out: [Airport] = []
        var header: [String: Int] = [:]
        for (i, line) in text.split(whereSeparator: \.isNewline).enumerated() {
            let f = splitCSVLine(String(line))
            if i == 0 { for (j, h) in f.enumerated() { header[h] = j }; continue }
            func v(_ k: String) -> String { guard let j = header[k], j < f.count else { return "" }; return f[j] }
            let type = v("type")
            let iata = v("iata_code").uppercased()
            guard type == "large_airport" || type == "medium_airport", v("scheduled_service") == "yes",
                  iata.count == 3, iata.allSatisfy(\.isLetter),
                  let lat = Double(v("latitude_deg")), let lon = Double(v("longitude_deg")) else { continue }
            let name = v("name")
            out.append(Airport(iata: iata, name: name, city: spanishCity(iata: iata, city: v("municipality"), name: name), country: v("iso_country"), lat: lat, lon: lon, large: type == "large_airport"))
        }
        return out.sorted { $0.iata < $1.iata }
    }

    private static func splitCSVLine(_ line: String) -> [String] {
        var out: [String] = []; var cur = ""; var quoted = false
        let it = Array(line); var i = 0
        while i < it.count {
            let c = it[i]
            if quoted {
                if c == "\"" { if i + 1 < it.count && it[i + 1] == "\"" { cur.append("\""); i += 1 } else { quoted = false } }
                else { cur.append(c) }
            } else if c == "\"" { quoted = true }
            else if c == "," { out.append(cur); cur = "" }
            else { cur.append(c) }
            i += 1
        }
        out.append(cur)
        return out
    }

    static let esIata: [String: String] = [
        "LYS": "Lyon", "BGY": "Bérgamo (Milán)", "STN": "Londres-Stansted", "LTN": "Londres-Luton", "LGW": "Londres-Gatwick", "LHR": "Londres-Heathrow",
        "MXP": "Milán-Malpensa", "LIN": "Milán-Linate", "TSF": "Treviso (Venecia)", "WMI": "Varsovia-Modlin", "BSL": "Basilea-Mulhouse",
        "HHN": "Fráncfort-Hahn", "NRN": "Weeze (Düsseldorf)", "LPA": "Gran Canaria", "ACE": "Lanzarote", "FUE": "Fuerteventura",
        "CRL": "Bruselas-Charleroi", "BVA": "París-Beauvais", "ORY": "París-Orly", "CDG": "París-CDG", "CIA": "Roma-Ciampino", "FCO": "Roma-Fiumicino",
        "TFS": "Tenerife Sur", "TFN": "Tenerife Norte", "NCE": "Niza", "IBZ": "Ibiza", "OPO": "Oporto", "LIS": "Lisboa", "SVQ": "Sevilla",
        "XRY": "Jerez", "AGP": "Málaga", "MAD": "Madrid", "BCN": "Barcelona", "FEZ": "Fez",
    ]
    static let esCity: [String: String] = [
        "Seville": "Sevilla", "Geneva": "Ginebra", "London": "Londres", "Rome": "Roma", "Milan": "Milán", "Naples": "Nápoles", "Venice": "Venecia",
        "Florence": "Florencia", "Turin": "Turín", "Genoa": "Génova", "Lisbon": "Lisboa", "Porto": "Oporto", "Brussels": "Bruselas",
        "Munich": "Múnich", "Cologne": "Colonia", "Vienna": "Viena", "Prague": "Praga", "Warsaw": "Varsovia", "Krakow": "Cracovia",
        "Athens": "Atenas", "Copenhagen": "Copenhague", "Stockholm": "Estocolmo", "Edinburgh": "Edimburgo", "Basel": "Basilea",
        "Zurich": "Zúrich", "Marseille": "Marsella", "Nice": "Niza", "Bordeaux": "Burdeos", "Hamburg": "Hamburgo", "Berlin": "Berlín",
        "Frankfurt am Main": "Fráncfort", "Bucharest": "Bucarest", "Istanbul": "Estambul", "Marrakesh": "Marrakech", "Tangier": "Tánger",
        "Cairo": "El Cairo", "Dublin": "Dublín", "Bergamo": "Bérgamo", "Bologna": "Bolonia", "Luxembourg": "Luxemburgo", "Belgrade": "Belgrado",
        "Sofia": "Sofía", "Reykjavik": "Reikiavik", "Paris": "París", "Amsterdam": "Ámsterdam", "Gothenburg": "Gotemburgo", "Malaga": "Málaga",
    ]
    static func spanishCity(iata: String, city: String, name: String) -> String {
        if let s = esIata[iata] { return s }
        var c = city
        if let r = c.range(of: " (") { c = String(c[..<r.lowerBound]) }
        if let r = c.range(of: ",") { c = String(c[..<r.lowerBound]) }
        c = c.trimmingCharacters(in: .whitespaces)
        return esCity[c] ?? (c.isEmpty ? name : c)
    }
}

enum Geo {
    /// Distancia en km (fórmula de Haversine).
    static func haversine(_ aLat: Double, _ aLon: Double, _ bLat: Double, _ bLon: Double) -> Double {
        let r = 6371.0, rad = Double.pi / 180
        let dLat = (bLat - aLat) * rad, dLon = (bLon - aLon) * rad
        let h = pow(sin(dLat / 2), 2) + cos(aLat * rad) * cos(bLat * rad) * pow(sin(dLon / 2), 2)
        return 2 * r * asin(min(1, sqrt(h)))
    }

    static func nearest(_ list: [Airport], lat: Double, lon: Double, count: Int = 6, maxKm: Double = .infinity) -> [(airport: Airport, km: Double)] {
        list.map { ($0, haversine(lat, lon, $0.lat, $0.lon)) }
            .filter { $0.1 <= maxKm }
            .sorted { $0.1 < $1.1 }
            .prefix(count)
            .map { (airport: $0.0, km: $0.1) }
    }

    /// Puntos de un arco suave entre dos aeropuertos (para pintar rutas).
    static func arc(from a: Airport, to b: Airport, steps: Int = 40) -> [CLLocationCoordinate2D] {
        let mLat = (a.lat + b.lat) / 2, mLon = (a.lon + b.lon) / 2
        let cLat = mLat + (b.lon - a.lon) * 0.18, cLon = mLon - (b.lat - a.lat) * 0.18
        return (0...steps).map { i in
            let t = Double(i) / Double(steps), u = 1 - t
            return CLLocationCoordinate2D(latitude: u * u * a.lat + 2 * u * t * cLat + t * t * b.lat,
                                          longitude: u * u * a.lon + 2 * u * t * cLon + t * t * b.lon)
        }
    }
}

extension Array where Element == Airport {
    /// Autocompletado por código IATA, ciudad, nombre o país.
    func search(_ q: String, limit: Int = 14) -> [Airport] {
        let s = q.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .init(identifier: "es")).trimmingCharacters(in: .whitespaces)
        guard !s.isEmpty else { return [] }
        func f(_ x: String) -> String { x.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .init(identifier: "es")) }
        var scored: [(Airport, Int)] = []
        for a in self {
            var score = 0
            if a.iata.lowercased() == s { score = 100 }
            else {
                let city = f(a.city), name = f(a.name), country = f(a.countryName)
                if city == s { score = 80 }
                else if city.hasPrefix(s) { score = 60 }
                else if name.hasPrefix(s) { score = 50 }
                else if city.contains(s) || name.contains(s) { score = 35 }
                else if country.hasPrefix(s) { score = 20 }
            }
            if score > 0 { scored.append((a, score + (a.large ? 5 : 0))) }
        }
        return scored.sorted { $0.1 > $1.1 }.prefix(limit).map(\.0)
    }
}
