import Foundation

/// IA: Gemini API (solo nivel gratuito de Google AI Studio) con salida JSON estructurada.
/// Sin API key, o si falla, se usa el intérprete local: la app nunca se queda bloqueada.
struct GeminiService: Sendable {
    let apiKey: String
    var model = "gemini-3.8-flash"           // TODO: si Google retira este modelo, cámbialo por otro Flash con free tier (ai.google.dev/pricing)
    var fallbackModel = "gemini-3.5-flash-lite"

    enum GeminiError: LocalizedError {
        case quota, invalidKey, badJSON, network, other(Int)
        var errorDescription: String? {
            switch self {
            case .quota: "Se ha agotado la cuota gratuita de Gemini por ahora."
            case .invalidKey: "La API key de Gemini no es válida."
            case .badJSON: "La IA respondió algo raro."
            case .network: "Sin conexión con la IA."
            case .other(let c): "La IA falló (HTTP \(c))."
            }
        }
    }

    func generate<T: Decodable & Sendable>(_ type: T.Type, system: String, prompt: String, schema: String, temperature: Double) async throws -> T {
        var lastError: Error = GeminiError.network
        for m in [model, fallbackModel] {
            for attempt in 0..<2 {
                do { return try await call(type, model: m, system: system, prompt: prompt, schema: schema, temperature: temperature) }
                catch GeminiError.badJSON where attempt == 0 { continue } // 1 reintento
                catch GeminiError.invalidKey { throw GeminiError.invalidKey }
                catch { lastError = error; break }
            }
        }
        throw lastError
    }

    private func call<T: Decodable>(_ type: T.Type, model: String, system: String, prompt: String, schema: String, temperature: Double) async throws -> T {
        let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/\(model):generateContent")!
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(apiKey, forHTTPHeaderField: "x-goog-api-key")
        let body: [String: Any] = [
            "systemInstruction": ["parts": [["text": system]]],
            "contents": [["role": "user", "parts": [["text": prompt]]]],
            "generationConfig": ["responseMimeType": "application/json", "responseSchema": (try? JSONSerialization.jsonObject(with: Data(schema.utf8))) ?? [:], "temperature": temperature],
        ]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let data: Data, resp: URLResponse
        do { (data, resp) = try await URLSession.shared.data(for: req) } catch { throw GeminiError.network }
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code == 429 { throw GeminiError.quota }
        if code == 400 || code == 401 || code == 403 {
            if String(decoding: data, as: UTF8.self).range(of: "API key", options: .caseInsensitive) != nil { throw GeminiError.invalidKey }
            throw GeminiError.other(code)
        }
        guard code == 200 else { throw GeminiError.other(code) }
        let r = try JSONDecoder().decode(GeminiResponse.self, from: data)
        let text = (r.candidates?.first?.content?.parts ?? []).filter { $0.thought != true }.compactMap(\.text).joined()
        guard let d = text.data(using: .utf8), let out = try? JSONDecoder().decode(T.self, from: d) else { throw GeminiError.badJSON }
        return out
    }

    // MARK: Esquemas (subconjunto OpenAPI que acepta Gemini), en JSON para que sean Sendable
    static let filtersSchema = #"{"type": "OBJECT", "properties": {"origin": {"type": "STRING"}, "destinationLabel": {"type": "STRING"}, "departFrom": {"type": "STRING"}, "departTo": {"type": "STRING"}, "oneWay": {"type": "BOOLEAN"}, "nightsMin": {"type": "INTEGER"}, "nightsMax": {"type": "INTEGER"}, "maxPrice": {"type": "NUMBER"}, "directOnly": {"type": "BOOLEAN"}, "passengers": {"type": "INTEGER"}, "summary": {"type": "STRING"}, "destinations": {"type": "ARRAY", "items": {"type": "STRING"}}}, "required": ["origin", "destinations", "destinationLabel", "departFrom", "departTo", "oneWay", "nightsMin", "nightsMax", "maxPrice", "directOnly", "passengers", "summary"]}"#
    static let surpriseSchema = #"{"type": "OBJECT", "properties": {"ideas": {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {"iata": {"type": "STRING"}, "city": {"type": "STRING"}, "country": {"type": "STRING"}, "emoji": {"type": "STRING"}, "why": {"type": "STRING"}}, "required": ["iata", "city", "country", "emoji", "why"]}}}, "required": ["ideas"]}"#
}

private struct GeminiResponse: Decodable {
    struct C: Decodable { struct Content: Decodable { struct Part: Decodable { let text: String?; let thought: Bool? }; let parts: [Part]? }; let content: Content? }
    let candidates: [C]?
}

/// Fachada que usa la app: Gemini si hay key, intérprete local si no.
enum AIService {
    struct Outcome<T: Sendable>: Sendable { let value: T; let viaGemini: Bool; let warning: String? }

    static func gemini() -> GeminiService? { Keychain.get(.gemini).map { GeminiService(apiKey: $0) } }

    static func filters(from text: String, origin: Airport?, airports: [Airport]) async -> Outcome<SearchFilters> {
        var warning: String?
        if let g = gemini() {
            let system = """
            Eres el motor de VuelaBarato, app española de vuelos baratos. Hoy es \(Dates.ymd(.now)). El usuario sale por defecto de \(origin?.city ?? "España") (\(origin?.iata ?? "")).
            Convierte su frase en filtros. Responde solo JSON según el esquema. Usa solo códigos IATA reales de aeropuertos con vuelos comerciales.
            - Fechas relativas a hoy; departFrom/departTo = rango en el que puede SALIR (YYYY-MM-DD). Sin fechas: próximas 6 semanas.
            - "finde" 2-3 noches, "finde largo"/"puente" 3-4, "semana" 6-8. Sin decir nada: ida y vuelta 2-5 noches. "Solo ida" → oneWay=true.
            - País/región/tipo ("Italia", "playa", "capital europea", "nieve") → 3-8 aeropuertos representativos baratos desde su origen. Nada o "donde sea" → destinations vacío.
            - maxPrice por persona (0 si no lo dice). origin solo si nombra otra salida (si no, cadena vacía). passengers 1 por defecto.
            """
            do {
                let f = try await g.generate(SearchFilters.self, system: system, prompt: text, schema: GeminiService.filtersSchema, temperature: 0.2)
                return Outcome(value: sanitize(f, airports: airports), viaGemini: true, warning: nil)
            } catch { warning = "\(error.localizedDescription) Uso el intérprete local." }
        }
        return Outcome(value: LocalParser.parse(text, airports: airports), viaGemini: false, warning: warning)
    }

    static func surprise(hint: String, origin: Airport, budget: Double, airports: [Airport]) async -> Outcome<[SurpriseIdea]> {
        var warning: String?
        if let g = gemini() {
            struct Wrap: Decodable, Sendable { let ideas: [SurpriseIdea] }
            let system = """
            Eres el motor de VuelaBarato. Hoy es \(Dates.ymd(.now)). Propón 8 destinos sorpresa REALISTAS a los que suela haber vuelos baratos desde \(origin.city) (\(origin.iata)):
            rutas low-cost directas o con 1 escala fácil, variados (playa, ciudad, naturaleza, algo exótico pero barato). Presupuesto: \(budget > 0 ? "\(Int(budget)) €" : "sin límite").
            "why" = una frase con gancho de máximo 20 palabras. Responde solo JSON. Solo códigos IATA reales.
            """
            do {
                let w = try await g.generate(Wrap.self, system: system, prompt: (hint.isEmpty ? "Sorpréndeme" : hint) + " (\(Int.random(in: 0...999999)))", schema: GeminiService.surpriseSchema, temperature: 0.9)
                let valid = Set(airports.map(\.iata))
                let ideas = w.ideas.filter { valid.contains($0.iata.uppercased()) }
                if ideas.count >= 3 { return Outcome(value: ideas, viaGemini: true, warning: nil) }
            } catch { warning = "\(error.localizedDescription) Uso mis ideas." }
        }
        return Outcome(value: Array(LocalParser.surprises.shuffled().prefix(8)), viaGemini: false, warning: warning)
    }

    static func sanitize(_ f: SearchFilters, airports: [Airport]) -> SearchFilters {
        let valid = Set(airports.map(\.iata))
        var out = f
        let today = Dates.today
        var from = Dates.parseYMD(f.departFrom) ?? Dates.add(today, days: 7)
        if from < today { from = today }
        var to = Dates.parseYMD(f.departTo) ?? Dates.add(from, days: 42)
        if to < from { to = Dates.add(from, days: 30) }
        out.departFrom = Dates.ymd(from); out.departTo = Dates.ymd(to)
        out.origin = valid.contains(f.origin.uppercased()) ? f.origin.uppercased() : ""
        out.destinations = Array(f.destinations.map { $0.uppercased() }.filter { valid.contains($0) }.prefix(8))
        out.nightsMin = max(1, min(30, f.nightsMin))
        out.nightsMax = max(out.nightsMin, min(30, f.nightsMax))
        out.passengers = max(1, min(9, f.passengers))
        out.maxPrice = max(0, f.maxPrice.rounded())
        if out.destinations.isEmpty { out.destinationLabel = "Cualquier destino" }
        return out
    }
}

/// Intérprete de frases sin IA: meses, findes, precios, países, temas y ciudades.
enum LocalParser {
    static let months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
    static let countries: [String: String] = [
        "italia": "IT", "francia": "FR", "portugal": "PT", "alemania": "DE", "reino unido": "GB", "inglaterra": "GB", "escocia": "GB", "irlanda": "IE",
        "grecia": "GR", "croacia": "HR", "marruecos": "MA", "suiza": "CH", "austria": "AT", "belgica": "BE", "holanda": "NL", "polonia": "PL",
        "hungria": "HU", "chequia": "CZ", "rumania": "RO", "turquia": "TR", "malta": "MT", "dinamarca": "DK", "suecia": "SE", "noruega": "NO",
        "islandia": "IS", "egipto": "EG", "tunez": "TN", "chipre": "CY", "albania": "AL", "eslovaquia": "SK", "espana": "ES",
    ]
    static let themes: [(String, String, [String])] = [
        ("playa|calor|caliente|sol |tropical|isla", "Playa y sol", ["TFS", "LPA", "ACE", "FUE", "PMI", "MLA", "FAO", "RAK"]),
        ("capital|europea|ciudad", "Capital europea", ["LIS", "FCO", "ORY", "BER", "AMS", "STN", "BRU", "PRG", "BUD", "VIE"]),
        ("nieve|esqui|montana", "Nieve y montaña", ["GVA", "TRN", "INN", "SZG", "TLS", "BGY"]),
        ("comida|gastron|comer", "Buena comida", ["NAP", "BLQ", "LYS", "OPO", "IST"]),
        ("fiesta|noche|marcha", "Fiesta", ["IBZ", "BUD", "BER", "AMS", "PRG"]),
    ]

    static func parse(_ text: String, airports: [Airport]) -> SearchFilters {
        let s = text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .init(identifier: "es")) + " "
        let today = Dates.today
        var from = Dates.add(today, days: 3), to = Dates.add(today, days: 45)
        var nMin = 2, nMax = 6
        let cal = Dates.cal
        if let mi = months.firstIndex(where: { s.contains($0) }) {
            let cur = cal.component(.month, from: today) - 1
            let y = cal.component(.year, from: today) + (mi < cur ? 1 : 0)
            from = max(today, cal.date(from: DateComponents(year: y, month: mi + 1, day: 1))!)
            to = Dates.endOfMonth(cal.date(from: DateComponents(year: y, month: mi + 1, day: 1))!)
        } else if s.contains("mes que viene") || s.contains("proximo mes") {
            let next = cal.date(byAdding: .month, value: 1, to: today)!
            from = cal.date(from: cal.dateComponents([.year, .month], from: next))!; to = Dates.endOfMonth(next)
        }
        if s.contains("finde largo") || s.contains("puente") { nMin = 3; nMax = 4 }
        else if s.contains("finde") || s.contains("fin de semana") { nMin = 2; nMax = 3 }
        else if s.contains("dos semanas") || s.contains("quincena") { nMin = 12; nMax = 16 }
        else if s.contains("semana") { nMin = 6; nMax = 8 }
        var maxPrice = 0.0
        if let r = s.range(of: #"(\d{2,4})\s*(€|eur|euros)"#, options: .regularExpression) ?? s.range(of: #"(menos de|maximo|max|hasta)\s*(\d{2,4})"#, options: .regularExpression) {
            maxPrice = Double(s[r].filter(\.isNumber)) ?? 0
        }
        let oneWay = s.contains("solo ida") || s.contains("sin vuelta")
        let direct = s.contains("directo") || s.contains("sin escala")
        var pax = 1
        if let r = s.range(of: #"\d\s*(personas|pasajeros|adultos)"#, options: .regularExpression) { pax = Int(String(s[r].prefix(1))) ?? 1 }
        else if s.contains("pareja") { pax = 2 }

        var dests: [String] = [], label = "Cualquier destino"
        for (word, iso) in countries where s.contains(word) {
            dests = airports.filter { $0.country == iso }.sorted { $0.large && !$1.large }.prefix(6).map(\.iata)
            label = word.capitalized; break
        }
        if dests.isEmpty {
            for (re, lab, list) in themes where s.range(of: re, options: .regularExpression) != nil { dests = list; label = lab; break }
        }
        var origin = ""
        if let r = s.range(of: #"desde ([a-z ]{3,20}?)(?=[ ,.]|$)"#, options: .regularExpression), let a = airports.search(String(s[r].dropFirst(6)), limit: 1).first { origin = a.iata }
        if dests.isEmpty, let r = s.range(of: #"\b(a|hacia) ([a-z]{3,20})"#, options: .regularExpression) {
            let name = s[r].split(separator: " ").last.map(String.init) ?? ""
            if let a = airports.search(name, limit: 1).first { dests = [a.iata]; label = a.city }
        }
        let summary = [label, maxPrice > 0 ? "máx. \(Int(maxPrice)) €" : nil, oneWay ? "solo ida" : "\(nMin)-\(nMax) noches"].compactMap { $0 }.joined(separator: " · ")
        return SearchFilters(origin: origin, destinations: dests, destinationLabel: label, departFrom: Dates.ymd(from), departTo: Dates.ymd(to), oneWay: oneWay,
                             nightsMin: nMin, nightsMax: nMax, maxPrice: maxPrice, directOnly: direct, passengers: pax, summary: summary)
    }

    static let surprises: [SurpriseIdea] = [
        .init(iata: "BGY", city: "Bérgamo", country: "Italia", emoji: "🏔️", why: "Ciudad alta medieval y a 50 min de Milán y del lago de Como."),
        .init(iata: "OPO", city: "Oporto", country: "Portugal", emoji: "🍷", why: "Vino, azulejos y atardeceres en el Duero por poco dinero."),
        .init(iata: "MLA", city: "Malta", country: "Malta", emoji: "🏝️", why: "Calas turquesa, historia por todas partes y vuelos low-cost."),
        .init(iata: "RAK", city: "Marrakech", country: "Marruecos", emoji: "🕌", why: "Otro mundo a hora y media: zocos, riads y desierto cerca."),
        .init(iata: "BUD", city: "Budapest", country: "Hungría", emoji: "♨️", why: "Balnearios termales y ruin bars con precios de risa."),
        .init(iata: "KRK", city: "Cracovia", country: "Polonia", emoji: "🏰", why: "Casco antiguo de cuento y de las ciudades más baratas de Europa."),
        .init(iata: "NAP", city: "Nápoles", country: "Italia", emoji: "🍕", why: "La mejor pizza del mundo y la costa Amalfitana al lado."),
        .init(iata: "TFS", city: "Tenerife", country: "España", emoji: "🌋", why: "Sol todo el año, el Teide y playas sin salir de España."),
        .init(iata: "EDI", city: "Edimburgo", country: "Reino Unido", emoji: "🏴", why: "Castillos, callejones góticos y pubs con mucho ambiente."),
        .init(iata: "BTS", city: "Bratislava", country: "Eslovaquia", emoji: "🚤", why: "Barata y a 1 h de Viena en bus o barco por el Danubio."),
        .init(iata: "CTA", city: "Catania", country: "Italia", emoji: "🌋", why: "Sicilia, el Etna y arancini por un par de euros."),
        .init(iata: "PRG", city: "Praga", country: "Chequia", emoji: "🍺", why: "Una de las ciudades más bonitas y la cerveza más barata."),
        .init(iata: "DBV", city: "Dubrovnik", country: "Croacia", emoji: "⚓", why: "Murallas sobre el Adriático y aguas cristalinas."),
        .init(iata: "IST", city: "Estambul", country: "Turquía", emoji: "🕌", why: "Entre dos continentes, comida increíble y bazares."),
        .init(iata: "BRI", city: "Bari", country: "Italia", emoji: "🫒", why: "Puglia: trulli, playas y orecchiette caseras."),
    ]
}
