import Foundation
import SwiftData

struct Airport: Codable, Hashable, Sendable, Identifiable {
    let iata: String
    let name: String
    let city: String
    let country: String // ISO-2
    let lat: Double
    let lon: Double
    let large: Bool
    var id: String { iata }

    var countryName: String { Locale(identifier: "es_ES").localizedString(forRegionCode: country) ?? country }
}

struct Flight: Codable, Hashable, Sendable, Identifiable {
    let id: String
    let origin: String
    let destination: String
    let price: Double // EUR por persona
    let airline: String
    let flightNumber: String
    let departAt: Date
    let returnAt: Date?
    let transfers: Int
    let returnTransfers: Int?
    let durationTo: Int // minutos
    let durationBack: Int?
    let link: URL
    let isDemo: Bool
}

struct SearchQuery: Codable, Hashable, Sendable {
    var origins: [String]
    var destinations: [String] // vacío = cualquier destino
    var destinationLabel: String = "Cualquier destino"
    var departFrom: Date
    var departTo: Date
    var oneWay: Bool
    var nightsMin: Int
    var nightsMax: Int
    var maxPrice: Double // 0 = sin límite
    var directOnly: Bool
    var passengers: Int
}

/// Resultado de la IA (o del intérprete local) a partir de una frase.
struct SearchFilters: Codable, Hashable, Sendable {
    var origin: String
    var destinations: [String]
    var destinationLabel: String
    var departFrom: String // YYYY-MM-DD
    var departTo: String
    var oneWay: Bool
    var nightsMin: Int
    var nightsMax: Int
    var maxPrice: Double
    var directOnly: Bool
    var passengers: Int
    var summary: String
}

struct SurpriseIdea: Codable, Hashable, Sendable, Identifiable {
    let iata: String
    let city: String
    let country: String
    let emoji: String
    let why: String
    var id: String { iata }
}

// MARK: - Ruta Pilla

struct GroundLeg: Hashable, Sendable, Identifiable {
    let id: String
    let from: Airport
    let to: Airport
    let km: Double
    var mode: String
    var minutes: Int
    var priceMin: Double
    var priceMax: Double
    var note: String
    var cost: Double { (priceMin + priceMax) / 2 }
}

enum RouteStep: Hashable, Sendable {
    case flight(Flight)
    case ground(GroundLeg)
}

struct RouteOption: Hashable, Sendable, Identifiable {
    enum Strategy: String, Sendable { case directo, destinoAlternativo, origenAlternativo, combinada, hub }
    let id: String
    let title: String
    let why: String?
    let strategy: Strategy
    let steps: [RouteStep]
    let totalCost: Double
    let totalMinutes: Int
    var savings: Double = 0
    var extraMinutes: Int = 0
    let transfers: Int
    let overnight: Bool
    let risky: Bool
}

// MARK: - SwiftData

@Model
final class SavedSearch {
    var label: String
    var queryData: Data
    var createdAt: Date
    var lastPrice: Double?
    var dropped: Double?
    @Relationship(deleteRule: .cascade) var history: [PricePoint] = []

    init(label: String, query: SearchQuery, lastPrice: Double?) {
        self.label = label
        self.queryData = (try? JSONEncoder().encode(query)) ?? Data()
        self.createdAt = .now
        self.lastPrice = lastPrice
        if let lastPrice { history = [PricePoint(date: .now, price: lastPrice)] }
    }

    var query: SearchQuery? { try? JSONDecoder().decode(SearchQuery.self, from: queryData) }
}

@Model
final class PricePoint {
    var date: Date
    var price: Double
    init(date: Date, price: Double) { self.date = date; self.price = price }
}
