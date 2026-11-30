import SwiftUI
import SwiftData
import MapKit

struct ResultsView: View {
    @Environment(AppState.self) private var state
    @Environment(\.modelContext) private var context
    @Query private var saved: [SavedSearch]
    let query: SearchQuery

    @State private var flights: [Flight]?
    @State private var error: String?
    @State private var sort = 0 // 0 precio, 1 mejor, 2 rápido
    @State private var showCalendar = false
    @State private var confetti = 0
    @State private var isDemo = false
    @Namespace private var ns

    private var anywhere: Bool { query.destinations.isEmpty }
    private var single: Bool { query.destinations.count == 1 && query.origins.count == 1 }
    private var isSaved: Bool { saved.contains { $0.query == query } }

    private var sorted: [Flight] {
        guard var l = flights else { return [] }
        if anywhere {
            var best: [String: Flight] = [:]
            for f in l where best[f.destination].map({ f.price < $0.price }) ?? true { best[f.destination] = f }
            l = Array(best.values)
        }
        switch sort {
        case 1: l.sort { $0.price * (1 + Double($0.transfers) * 0.25) + Double($0.durationTo) * 0.08 < $1.price * (1 + Double($1.transfers) * 0.25) + Double($1.durationTo) * 0.08 }
        case 2: l.sort { $0.durationTo < $1.durationTo }
        default: l.sort { $0.price < $1.price }
        }
        return Array(l.prefix(80))
    }

    var body: some View {
        let deals = dealIDs(flights ?? [])
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("\(Fmt.day(query.departFrom)) – \(Fmt.day(query.departTo)) · \(query.oneWay ? "solo ida" : "\(query.nightsMin)-\(query.nightsMax) noches") · \(query.passengers) pers.")
                    .font(DS.caption()).foregroundStyle(.secondary)
                if isDemo { Tag(text: "Modo demo · precios inventados para probar", color: DS.warn) }
                if single {
                    Picker("", selection: $showCalendar.animation(DS.snappy)) { Text("Lista").tag(false); Text("Calendario de precios").tag(true) }.pickerStyle(.segmented)
                }
                if showCalendar && single {
                    PriceCalendarView(provider: state.provider, origin: query.origins[0], destination: query.destinations[0], oneWay: query.oneWay,
                                      nights: (query.nightsMin + query.nightsMax) / 2, directOnly: query.directOnly, passengers: query.passengers, month: query.departFrom)
                        .transition(.move(edge: .trailing).combined(with: .opacity))
                } else if let error {
                    EmptyStateView(emoji: "🌩️", title: "Turbulencias", text: error)
                    Button("Reintentar") { Task { await load() } }.buttonStyle(GlassButtonStyle()).frame(maxWidth: .infinity)
                } else if let flights {
                    if flights.isEmpty {
                        EmptyStateView(emoji: "🧳", title: "Nada por ese precio", text: "Prueba a ampliar fechas, quitar el límite de precio o buscar desde todos los aeropuertos cercanos.")
                    } else {
                        HStack {
                            Text(anywhere ? "\(sorted.count) destinos" : "\(flights.count) vuelos").foregroundStyle(.secondary)
                            Text("· desde").foregroundStyle(.secondary)
                            Text(Fmt.money((flights.map(\.price).min() ?? 0) * Double(query.passengers))).foregroundStyle(DS.deal).bold()
                        }.font(DS.caption())
                        Picker("", selection: $sort.animation(DS.soft)) { Text("Más barato").tag(0); Text("Mejor").tag(1); Text("Más rápido").tag(2) }.pickerStyle(.segmented)
                        LazyVStack(spacing: 10) {
                            ForEach(Array(sorted.enumerated()), id: \.element.id) { i, f in
                                NavigationLink(value: f) {
                                    FlightCardView(flight: f, deal: deals.contains(f.id), passengers: query.passengers, showDestination: anywhere || query.destinations.count > 1)
                                        .matchedTransitionSource(id: f.id, in: ns)
                                }
                                .buttonStyle(.plain)
                                .staggerIn(i)
                            }
                        }
                    }
                } else {
                    PlaneLoaderView(from: query.origins.joined(separator: "·"), to: anywhere ? "🌍" : query.destinations.count == 1 ? query.destinations[0] : "…",
                                    message: anywhere ? "Rastreando destinos baratos…" : "Buscando los vuelos más baratos…")
                    SkeletonRow(); SkeletonRow().opacity(0.6)
                }
            }
            .padding()
        }
        .navigationTitle(state.title(for: query))
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(for: Flight.self) { f in
            FlightDetailView(flight: f, passengers: query.passengers).navigationTransition(.zoom(sourceID: f.id, in: ns))
        }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { toggleSave() } label: { Image(systemName: isSaved ? "heart.fill" : "heart").foregroundStyle(isSaved ? DS.rose : .primary).symbolEffect(.bounce, value: isSaved) }
                    .sensoryFeedback(.success, trigger: isSaved)
            }
        }
        .overlay { ConfettiView(trigger: confetti) }
        .task { await load() }
    }

    private func load() async {
        error = nil; flights = nil
        let p = state.provider
        isDemo = p.isDemo
        do {
            let r = try await p.searchCheapest(query: query)
            withAnimation(DS.soft) { flights = r }
            if let first = r.first, dealIDs(r).contains(first.id) { confetti += 1 }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func toggleSave() {
        if let s = saved.first(where: { $0.query == query }) { context.delete(s) }
        else { context.insert(SavedSearch(label: state.title(for: query), query: query, lastPrice: flights?.map(\.price).min())) }
        try? context.save()
    }
}

struct FlightCardView: View {
    let flight: Flight
    let deal: Bool
    let passengers: Int
    var showDestination = false
    @Environment(AppState.self) private var state
    @State private var pulse = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if showDestination, let d = state.byIata[flight.destination] {
                Text("\(d.city) ").font(DS.headline()) + Text("· \(d.countryName)").font(DS.caption()).foregroundStyle(.secondary)
            }
            HStack(spacing: 12) {
                AsyncImage(url: URL(string: "https://pics.avs.io/96/96/\(flight.airline).png")) { img in img.resizable().scaledToFit() } placeholder: { Image(systemName: "airplane").foregroundStyle(.gray) }
                    .frame(width: 30, height: 30).padding(3).background(.white, in: RoundedRectangle(cornerRadius: 9))
                VStack(alignment: .leading, spacing: 2) {
                    HStack {
                        Text(Fmt.time(flight.departAt)).font(.system(size: 19, weight: .heavy, design: .rounded))
                        Text("\(flight.origin) → \(flight.destination)").font(DS.caption()).foregroundStyle(.secondary)
                    }
                    Text("\(Fmt.day(flight.departAt))\(flight.returnAt.map { " → \(Fmt.day($0))" } ?? " · solo ida") · \(Fmt.airline(flight.airline))")
                        .font(DS.caption()).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 0) {
                    PriceText(value: flight.price * Double(passengers), size: 23, deal: deal)
                    Text(passengers > 1 ? "\(passengers) pers." : flight.returnAt == nil ? "por persona" : "ida y vuelta").font(.caption2).foregroundStyle(.secondary)
                }
            }
            HStack(spacing: 6) {
                if deal { Tag(text: "🔥 Chollo", color: DS.deal).scaleEffect(pulse ? 1.08 : 1).animation(.easeInOut(duration: 0.8).repeatForever(), value: pulse) }
                Tag(text: flight.transfers == 0 ? "Directo" : "\(flight.transfers) escala\(flight.transfers > 1 ? "s" : "")", color: flight.transfers == 0 ? DS.sky : DS.warn)
                if flight.durationTo > 0 { Tag(text: Fmt.duration(flight.durationTo), color: DS.violet) }
                if flight.isDemo { Tag(text: "demo", color: .gray) }
            }
        }
        .glassCard(glow: deal)
        .onAppear { pulse = deal }
    }
}

struct FlightDetailView: View {
    let flight: Flight
    let passengers: Int
    @Environment(AppState.self) private var state

    var body: some View {
        let o = state.byIata[flight.origin], d = state.byIata[flight.destination]
        ScrollView {
            VStack(spacing: 12) {
                if let o, let d {
                    Map(initialPosition: .automatic) {
                        MapPolyline(coordinates: Geo.arc(from: o, to: d)).stroke(DS.gradient, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                        Annotation(o.iata, coordinate: .init(latitude: o.lat, longitude: o.lon)) { Circle().fill(DS.sun).frame(width: 14, height: 14).overlay(Circle().stroke(.white, lineWidth: 2)) }
                        Annotation(d.iata, coordinate: .init(latitude: d.lat, longitude: d.lon)) { Circle().fill(DS.violet).frame(width: 14, height: 14).overlay(Circle().stroke(.white, lineWidth: 2)) }
                    }
                    .mapStyle(.standard(elevation: .realistic, pointsOfInterest: .excludingAll))
                    .frame(height: 240).clipShape(RoundedRectangle(cornerRadius: DS.radius))
                }
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        VStack(alignment: .leading) {
                            Text("\(Fmt.airline(flight.airline)) · \(flight.airline)\(flight.flightNumber)").font(DS.caption()).foregroundStyle(.secondary)
                            Text(flight.isDemo ? "Datos de demostración" : "Precio visto en las últimas 48 h").font(.caption2).foregroundStyle(.tertiary)
                        }
                        Spacer()
                        PriceText(value: flight.price * Double(passengers), size: 30)
                    }
                    Divider()
                    leg("Ida", flight.departAt, flight.origin, flight.destination, flight.durationTo, flight.transfers)
                    if let r = flight.returnAt { Divider(); leg("Vuelta", r, flight.destination, flight.origin, flight.durationBack ?? 0, flight.returnTransfers ?? 0) }
                }
                .glassCard()
                Link(destination: flight.isDemo ? googleFlightsURL(flight.origin, flight.destination, flight.departAt, flight.returnAt) : flight.link) {
                    Label(flight.isDemo ? "Ver precios reales en Google Flights" : "Ver y reservar en Aviasales", systemImage: "arrow.up.right.square")
                }.buttonStyle(PrimaryButtonStyle())
                if !flight.isDemo {
                    Link(destination: googleFlightsURL(flight.origin, flight.destination, flight.departAt, flight.returnAt)) {
                        Label("Comparar en Google Flights", systemImage: "arrow.up.right.square").frame(maxWidth: .infinity)
                    }.buttonStyle(GlassButtonStyle())
                }
                Button {
                    state.routeDestination = flight.destination
                    state.tab = .route
                } label: { Label("¿Hay forma más barata de llegar?", systemImage: "point.topleft.down.to.point.bottomright.curvepath").frame(maxWidth: .infinity) }
                    .buttonStyle(GlassButtonStyle())
                Text("VuelaBarato no vende billetes: el precio final se confirma en la web de reserva.").font(.caption2).foregroundStyle(.tertiary)
            }
            .padding()
        }
        .navigationTitle("\(o?.city ?? flight.origin) → \(d?.city ?? flight.destination)")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func leg(_ label: String, _ date: Date, _ from: String, _ to: String, _ minutes: Int, _ transfers: Int) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text("\(label.uppercased()) · \(Fmt.day(date))").font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.secondary)
                Text(Fmt.time(date)).font(.system(size: 20, weight: .heavy, design: .rounded)) + Text("  \(from) → \(to)").font(DS.caption()).foregroundStyle(.secondary)
            }
            Spacer()
            VStack(alignment: .trailing) {
                Text(Fmt.duration(minutes)).font(DS.headline())
                Text(transfers == 0 ? "Directo" : "\(transfers) escala").font(DS.caption()).foregroundStyle(.secondary)
            }
        }
    }
}

/// Heatmap mensual: verde = barato, rojo = caro. Se revela en cascada.
struct PriceCalendarView: View {
    let provider: any FlightProvider
    let origin: String, destination: String
    let oneWay: Bool, nights: Int, directOnly: Bool, passengers: Int
    @State var month: Date
    @State private var data: [Date: Flight]?
    @State private var selected: Flight?
    @State private var revealed = false

    init(provider: any FlightProvider, origin: String, destination: String, oneWay: Bool, nights: Int, directOnly: Bool, passengers: Int, month: Date) {
        self.provider = provider; self.origin = origin; self.destination = destination; self.oneWay = oneWay; self.nights = nights
        self.directOnly = directOnly; self.passengers = passengers
        _month = State(initialValue: Dates.cal.date(from: Dates.cal.dateComponents([.year, .month], from: month))!)
    }

    var body: some View {
        let days = Dates.cal.range(of: .day, in: .month, for: month)!.count
        let lead = (Dates.cal.component(.weekday, from: month) + 5) % 7
        let prices = (data ?? [:]).values.map(\.price)
        let lo = prices.min() ?? 0, hi = prices.max() ?? 1
        VStack(spacing: 12) {
            HStack {
                Button { shift(-1) } label: { Image(systemName: "chevron.left") }.disabled(Dates.endOfMonth(Dates.cal.date(byAdding: .month, value: -1, to: month)!) < Dates.today)
                Spacer()
                Text(month.formatted(.dateTime.month(.wide).year().locale(Locale(identifier: "es_ES"))).capitalized).font(DS.headline()).contentTransition(.numericText())
                Spacer()
                Button { shift(1) } label: { Image(systemName: "chevron.right") }
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 7), spacing: 6) {
                ForEach(["L", "M", "X", "J", "V", "S", "D"], id: \.self) { Text($0).font(.caption2.bold()).foregroundStyle(.secondary) }
                ForEach(0..<lead, id: \.self) { _ in Color.clear.frame(height: 44) }
                ForEach(1...days, id: \.self) { day in
                    let date = Dates.cal.date(byAdding: .day, value: day - 1, to: month)!
                    let f = data?[date]
                    let past = date < Dates.today
                    let t = hi > lo ? ((f?.price ?? lo) - lo) / (hi - lo) : 0
                    Button { if let f, !past { selected = f } } label: {
                        VStack(spacing: 1) {
                            Text("\(day)").font(.caption.bold())
                            if let f, !past { Text("\(Int(f.price * Double(passengers)))€").font(.system(size: 9.5, weight: .heavy)).monospacedDigit() }
                        }
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(f != nil && !past ? Color(hue: 0.42 * (1 - t), saturation: 0.8, brightness: 0.85).opacity(0.25 + (1 - t) * 0.25) : .white.opacity(0.04), in: RoundedRectangle(cornerRadius: 10))
                        .foregroundStyle(f == nil || past ? .secondary : .primary)
                    }
                    .buttonStyle(.plain)
                    .disabled(f == nil || past)
                    .scaleEffect(revealed ? 1 : 0.6).opacity(revealed ? 1 : 0)
                    .animation(.spring(response: 0.4, dampingFraction: 0.6).delay(Double(lead + day) * 0.012), value: revealed)
                }
            }
            if data == nil { ProgressView() }
            else if prices.isEmpty { Text("Sin precios este mes. Prueba el siguiente.").font(DS.caption()).foregroundStyle(.secondary) }
            else { Text("🟢 \(Fmt.money(lo * Double(passengers)))  —  🔴 \(Fmt.money(hi * Double(passengers)))").font(DS.caption()).foregroundStyle(.secondary) }
        }
        .glassCard()
        .task(id: month) {
            revealed = false; data = nil
            data = (try? await provider.priceCalendar(origin: origin, destination: destination, month: month, oneWay: oneWay, nights: nights, directOnly: directOnly)) ?? [:]
            revealed = true
        }
        .sheet(item: $selected) { f in NavigationStack { FlightDetailView(flight: f, passengers: passengers) }.presentationDetents([.large]) }
        .sensoryFeedback(.selection, trigger: selected?.id)
    }

    private func shift(_ n: Int) { withAnimation { month = Dates.cal.date(byAdding: .month, value: n, to: month)! } }
}
