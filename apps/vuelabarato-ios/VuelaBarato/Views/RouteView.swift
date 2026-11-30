import SwiftUI
import MapKit

/// Ruta Pilla 🧭: llegar más barato combinando vuelo + tren/bus (también por países vecinos).
struct RouteView: View {
    @Environment(AppState.self) private var state
    @State private var dest: Airport?
    @State private var picking = false
    @State private var from = Dates.add(Dates.today, days: 14)
    @State private var to = Dates.add(Dates.today, days: 28)
    @State private var maxExtra = 6.0
    @State private var maxTransfers = 2
    @State private var overnight = false
    @State private var busy = false
    @State private var progress = ""
    @State private var result: RouteFinder.Result?
    @State private var surpriseMode = false
    @State private var expanded: String?
    @State private var confetti = 0

    var body: some View {
        @Bindable var state = state
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                PageHeader(title: "Ruta", accent: "Pilla 🧭", subtitle: "Vuela a otro aeropuerto (aunque sea de otro país) y termina en tren o bus. A veces sale mucho más barato.")
                VStack(spacing: 12) {
                    HStack { Text("Desde").foregroundStyle(.secondary); Spacer(); Text(state.origin.map { "\($0.city) · \($0.iata)" } ?? "—").font(DS.headline()) }
                    Button { picking = true } label: {
                        HStack {
                            Image(systemName: "airplane.arrival").foregroundStyle(DS.violet)
                            Text(dest.map { "\($0.city) · \($0.iata)" } ?? "¿A dónde quieres llegar?").font(DS.headline())
                            Spacer(); Image(systemName: "chevron.right").foregroundStyle(.secondary)
                        }
                        .padding(14).background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
                    }.buttonStyle(.plain)
                    DatePicker("Salir desde", selection: $from, in: Dates.today..., displayedComponents: .date)
                    DatePicker("hasta", selection: $to, in: from..., displayedComponents: .date)
                    DisclosureGroup("Ajustes de la ruta") {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Radio de aeropuertos alternativos: \(Int(state.routeRadiusKm)) km").font(DS.caption())
                            Slider(value: $state.routeRadiusKm, in: 100...600, step: 25).tint(DS.rose)
                            Text("Tiempo extra máximo: \(Int(maxExtra)) h").font(DS.caption())
                            Slider(value: $maxExtra, in: 1...14, step: 1).tint(DS.rose)
                            Stepper("Transbordos máximos: \(maxTransfers)", value: $maxTransfers, in: 0...3)
                            Toggle("Permitir noche en ruta", isOn: $overnight).tint(DS.deal)
                        }.padding(.top, 8)
                    }
                    .font(DS.body())
                    HStack {
                        Button { Task { await run(surprise: false) } } label: { Label("Buscar rutas", systemImage: "point.topleft.down.to.point.bottomright.curvepath") }.buttonStyle(PrimaryButtonStyle())
                        Button { Task { await run(surprise: true) } } label: { Label("Sorpréndeme", systemImage: "dice.fill") }.buttonStyle(GlassButtonStyle())
                    }
                    .disabled(busy)
                }
                .font(DS.body())
                .glassCard()

                if busy {
                    PlaneLoaderView(from: state.origin?.iata ?? "", to: dest?.iata ?? "", message: progress)
                } else if let r = result {
                    if let d = r.direct { RouteCard(option: d, isDirect: true, expanded: $expanded) }
                    else { Text("No hay vuelo directo con precio en esas fechas: comparo las alternativas entre sí.").font(DS.caption()).glassCard() }
                    if (r.options.map(\.savings).max() ?? 0) <= 20, r.direct != nil {
                        VStack(alignment: .leading, spacing: 4) { Text("👍 El directo es lo mejor").font(DS.headline()); Text("Ninguna alternativa ahorra más de 20 € en estas fechas.").font(DS.caption()).foregroundStyle(.secondary) }
                            .glassCard().transition(.scale)
                    }
                    let list = surpriseMode ? Array(r.options.filter { $0.savings > 0 }.prefix(3)) : r.options
                    Text((surpriseMode ? "🎲 LAS 3 JUGADAS MÁS PILLAS" : "ALTERNATIVAS (\(list.count))") + " · \(r.checked) COMBINACIONES")
                        .font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.secondary)
                    if list.isEmpty { EmptyStateView(emoji: "🧭", title: "Sin alternativas mejores", text: "Prueba a ampliar el radio, el tiempo extra o las fechas.") }
                    ForEach(Array(list.enumerated()), id: \.element.id) { i, o in RouteCard(option: o, isDirect: false, expanded: $expanded).staggerIn(i) }
                    Text("Vuelos: precios \(state.provider.isDemo ? "de demostración" : "reales de las últimas 48 h"). Tren/bus: estimados por distancia, compruébalos siempre con los enlaces.")
                        .font(.caption2).foregroundStyle(.tertiary)
                } else {
                    EmptyStateView(emoji: "🗺️", title: "Elige destino y te busco trucos", text: "Por ejemplo: a Ginebra entrando por Lyon, a Viena por Bratislava o a Milán por Bérgamo.")
                }
            }
            .padding()
            .padding(.bottom, 30)
        }
        .toolbar(.hidden, for: .navigationBar)
        .overlay { ConfettiView(trigger: confetti) }
        .sheet(isPresented: $picking) { AirportPickerView(title: "¿A dónde quieres llegar?", selected: dest?.iata) { dest = $0; result = nil } }
        .onAppear(perform: takeDestination)
        .onChange(of: state.routeDestination) { _, _ in takeDestination() }
    }

    private func takeDestination() {
        if let d = state.routeDestination, let a = state.byIata[d] { dest = a; result = nil; state.routeDestination = nil }
    }

    private func run(surprise: Bool) async {
        guard let origin = state.origin, let dest else { picking = dest == nil; return }
        busy = true; result = nil; surpriseMode = surprise; expanded = nil
        let params = RouteFinder.Params(origin: origin, dest: dest, from: from, to: max(from, to), radiusKm: state.routeRadiusKm,
                                        maxExtraHours: surprise ? 24 : maxExtra, maxTransfers: surprise ? 3 : maxTransfers, allowOvernight: surprise || overnight)
        let r = await RouteFinder.find(provider: state.provider, airports: state.airports, p: params) { msg in progress = msg }
        withAnimation(DS.soft) { result = r; busy = false }
        if r.options.contains(where: { $0.savings > 20 }) { confetti += 1 }
    }
}

struct RouteCard: View {
    let option: RouteOption
    let isDirect: Bool
    @Binding var expanded: String?
    private var open: Bool { expanded == option.id }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) {
                        if isDirect { Tag(text: "Referencia") }
                        else if option.savings > 0 { Tag(text: "Ahorras \(Fmt.money(option.savings))", color: DS.deal) }
                        else { Tag(text: "\(Fmt.money(-option.savings)) más caro", color: DS.warn) }
                        if !isDirect { Tag(text: "\(option.extraMinutes >= 0 ? "+" : "−")\(Fmt.duration(abs(option.extraMinutes)))", color: DS.violet) }
                        if option.risky { Tag(text: "2 billetes", color: DS.warn) }
                        if option.overnight { Tag(text: "🌙 noche", color: DS.warn) }
                    }
                    Text(option.title).font(DS.headline())
                }
                Spacer()
                VStack(alignment: .trailing) {
                    PriceText(value: option.totalCost, size: 23, deal: !isDirect && option.savings > 20)
                    Text("\(Fmt.duration(option.totalMinutes)) total").font(.caption2).foregroundStyle(.secondary)
                }
            }
            Text(option.steps.map(stepShort).joined(separator: "  ·  ")).font(DS.caption()).foregroundStyle(.secondary)
            if open {
                RouteMapView(option: option).frame(height: 220).clipShape(RoundedRectangle(cornerRadius: DS.radius)).transition(.opacity)
                VStack(alignment: .leading, spacing: 12) {
                    ForEach(Array(option.steps.enumerated()), id: \.offset) { i, s in stepRow(s).staggerIn(i) }
                }
                if option.risky {
                    Label("Son dos billetes separados: si el primero se retrasa y pierdes el segundo, la aerolínea no te recoloca. Dejamos mínimo 4 h de margen.", systemImage: "exclamationmark.triangle")
                        .font(DS.caption()).foregroundStyle(DS.warn)
                }
            }
        }
        .glassCard(glow: !isDirect && option.savings > 20)
        .contentShape(Rectangle())
        .onTapGesture { withAnimation(DS.soft) { expanded = open ? nil : option.id } }
        .sensoryFeedback(.selection, trigger: open)
    }

    private func icon(_ mode: String) -> String { ["tren": "🚆", "bus": "🚌", "ferry": "⛴️", "metro/cercanías": "🚇"][mode] ?? "🚌" }
    private func stepShort(_ s: RouteStep) -> String {
        switch s {
        case .flight(let f): "✈️ \(f.origin)→\(f.destination)"
        case .ground(let l): "\(icon(l.mode)) \(l.from.city)→\(l.to.city)"
        }
    }

    @ViewBuilder private func stepRow(_ s: RouteStep) -> some View {
        switch s {
        case .flight(let f):
            VStack(alignment: .leading, spacing: 3) {
                HStack { Text("✈️ \(f.origin) → \(f.destination) · \(Fmt.airline(f.airline))").font(DS.headline()); Spacer(); Text(Fmt.money(f.price)).font(DS.headline()) }
                Text("\(Fmt.day(f.departAt)) \(Fmt.time(f.departAt)) · \(Fmt.duration(f.durationTo)) · \(f.transfers == 0 ? "directo" : "\(f.transfers) escala")").font(DS.caption()).foregroundStyle(.secondary)
                Link("Ver vuelo ↗", destination: f.isDemo ? googleFlightsURL(f.origin, f.destination, f.departAt, nil) : f.link).font(DS.caption())
            }
        case .ground(let l):
            VStack(alignment: .leading, spacing: 4) {
                HStack { Text("\(icon(l.mode)) \(l.mode.capitalized): \(l.from.city) → \(l.to.city)").font(DS.headline()); Spacer(); Text("\(Int(l.priceMin))–\(Int(l.priceMax)) €").font(DS.headline()) }
                HStack(spacing: 6) { Text("≈ \(Fmt.duration(l.minutes)) · \(l.note)").font(DS.caption()).foregroundStyle(.secondary); Tag(text: "estimado", color: DS.warn) }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack { ForEach(RouteFinder.groundLinks(l), id: \.label) { link in Link(destination: link.url) { Chip(text: link.label) } } }
                }
            }
        }
    }
}

/// Mapa con la ruta: vuelos en arco (gradiente) y tierra en línea discontinua verde.
struct RouteMapView: View {
    let option: RouteOption
    @Environment(AppState.self) private var state
    @State private var drawn = false
    var body: some View {
        Map(initialPosition: .automatic) {
            ForEach(Array(option.steps.enumerated()), id: \.offset) { _, s in
                switch s {
                case .flight(let f):
                    if let a = airport(f.origin), let b = airport(f.destination) {
                        MapPolyline(coordinates: Geo.arc(from: a, to: b)).stroke(DS.gradient, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                    }
                case .ground(let l):
                    MapPolyline(coordinates: [.init(latitude: l.from.lat, longitude: l.from.lon), .init(latitude: l.to.lat, longitude: l.to.lon)])
                        .stroke(DS.deal, style: StrokeStyle(lineWidth: 3, dash: [6, 6]))
                }
            }
            ForEach(points, id: \.iata) { a in
                Annotation(a.iata, coordinate: .init(latitude: a.lat, longitude: a.lon)) {
                    Circle().fill(DS.rose).frame(width: 12, height: 12).overlay(Circle().stroke(.white, lineWidth: 2)).scaleEffect(drawn ? 1 : 0.1)
                }
            }
        }
        .mapStyle(.standard(elevation: .flat, pointsOfInterest: .excludingAll))
        .opacity(drawn ? 1 : 0)
        .onAppear { withAnimation(.spring(response: 0.6, dampingFraction: 0.6).delay(0.1)) { drawn = true } }
    }

    private var points: [Airport] {
        var seen = Set<String>(); var out: [Airport] = []
        for s in option.steps {
            let pair: [Airport] = switch s {
            case .flight(let f): [airport(f.origin), airport(f.destination)].compactMap { $0 }
            case .ground(let l): [l.from, l.to]
            }
            for a in pair where seen.insert(a.iata).inserted { out.append(a) }
        }
        return out
    }
    private func airport(_ iata: String) -> Airport? {
        for s in option.steps { if case .ground(let l) = s { if l.from.iata == iata { return l.from }; if l.to.iata == iata { return l.to } } }
        return state.byIata[iata]
    }
}
