import SwiftUI

struct SearchView: View {
    @Environment(AppState.self) private var state
    @State private var dest: Airport?
    @State private var picker: PickerKind?
    @State private var oneWay = false
    @State private var dateMode = 1 // 0 exactas, 1 ±3 días, 2 mes
    @State private var depart = Dates.add(Dates.today, days: 14)
    @State private var ret = Dates.add(Dates.today, days: 18)
    @State private var month = Dates.add(Dates.today, days: 20)
    @State private var nightsMin = 2
    @State private var nightsMax = 5
    @State private var direct = false
    @State private var maxPrice = 0.0
    @State private var swapSpin = 0.0
    @State private var shown: SearchQuery?

    enum PickerKind: String, Identifiable { case origin, dest; var id: String { rawValue } }

    var body: some View {
        @Bindable var state = state
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                PageHeader(title: "¿A dónde", accent: "volamos?", subtitle: "Los vuelos más baratos desde tu aeropuerto, al momento.")

                if !state.locationIntroSeen && !state.isManual && state.location.state != .ok {
                    LocationIntroCard { picker = .origin }.transition(.scale.combined(with: .opacity))
                }

                VStack(spacing: 12) {
                    OriginBar { picker = .origin }
                    Button {
                        withAnimation(DS.bouncy) { swapSpin += 180 }
                        if let d = dest, let o = state.origin { state.manualOrigin = d.iata; dest = o }
                    } label: { Image(systemName: "arrow.up.arrow.down").font(.headline).frame(width: 40, height: 40).background(.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 12)) }
                        .rotationEffect(.degrees(swapSpin)).buttonStyle(.plain)
                        .sensoryFeedback(.impact(weight: .light), trigger: swapSpin)

                    Button { picker = .dest } label: {
                        HStack(spacing: 12) {
                            Image(systemName: dest == nil ? "globe.europe.africa.fill" : "airplane.arrival").font(.title2).foregroundStyle(DS.violet)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("DESTINO").font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.secondary)
                                Text(dest.map { "\($0.city) · \($0.iata)" } ?? "Cualquier destino 🌍").font(DS.headline())
                            }
                            Spacer()
                            if dest != nil { Button { withAnimation { dest = nil } } label: { Chip(text: "🌍 Cualquiera") }.buttonStyle(.plain) }
                        }
                        .padding(14).background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16))
                    }
                    .buttonStyle(.plain)

                    Picker("Viaje", selection: $oneWay) { Text("Ida y vuelta").tag(false); Text("Solo ida").tag(true) }.pickerStyle(.segmented)
                    Picker("Fechas", selection: $dateMode.animation(DS.snappy)) { Text("Exactas").tag(0); Text("±3 días").tag(1); Text("Todo el mes").tag(2) }.pickerStyle(.segmented)

                    Group {
                        if dateMode < 2 {
                            DatePicker("Ida", selection: $depart, in: Dates.today..., displayedComponents: .date)
                            if !oneWay { DatePicker("Vuelta", selection: $ret, in: Dates.add(depart, days: 1)..., displayedComponents: .date) }
                        } else {
                            DatePicker("Mes (cualquier día)", selection: $month, in: Dates.today..., displayedComponents: .date)
                            if !oneWay {
                                Stepper("Mínimo \(nightsMin) noches", value: $nightsMin, in: 1...nightsMax)
                                Stepper("Máximo \(nightsMax) noches", value: $nightsMax, in: nightsMin...30)
                            }
                        }
                    }
                    .font(DS.body())
                    .transition(.asymmetric(insertion: .move(edge: .trailing).combined(with: .opacity), removal: .opacity))

                    Stepper("Pasajeros: \(state.passengers)", value: $state.passengers, in: 1...9).font(DS.body())
                    Toggle("Solo vuelos directos", isOn: $direct).font(DS.body()).tint(DS.deal)
                    VStack(alignment: .leading) {
                        HStack {
                            Text("Presupuesto máximo").font(DS.body())
                            Spacer()
                            Text(maxPrice > 0 ? "\(Int(maxPrice)) €/pers." : "Sin límite").font(DS.headline()).foregroundStyle(maxPrice > 0 ? DS.deal : .secondary)
                                .contentTransition(.numericText(value: maxPrice))
                        }
                        Slider(value: $maxPrice.animation(), in: 0...600, step: 10).tint(DS.rose)
                    }
                    Text("Equipaje: los precios son de tarifa básica (normalmente solo equipaje de mano pequeño). Revisa la maleta en la web de reserva.")
                        .font(.caption2).foregroundStyle(.tertiary)

                    Button { shown = buildQuery() } label: { Label("Buscar vuelos baratos", systemImage: "magnifyingglass") }
                        .buttonStyle(PrimaryButtonStyle()).disabled(state.origin == nil)
                        .sensoryFeedback(.impact, trigger: shown)
                }
                .glassCard()

                Text("ATAJOS").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.secondary).padding(.top, 6)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack {
                        shortcut("🌍 Donde sea < 60 €") { var q = buildQuery(); q.destinations = []; q.maxPrice = 60; q.departFrom = Dates.today; q.departTo = Dates.add(Dates.today, days: 45); q.oneWay = false; q.nightsMin = 2; q.nightsMax = 5; return q }
                        shortcut("☀️ Islas en 30 días") { var q = buildQuery(); q.destinations = ["TFS", "LPA", "PMI", "IBZ", "ACE", "MLA"]; q.destinationLabel = "Islas"; q.departFrom = Dates.today; q.departTo = Dates.add(Dates.today, days: 30); q.oneWay = false; q.nightsMin = 3; q.nightsMax = 6; return q }
                        shortcut("➡️ Solo ida baratísima") { var q = buildQuery(); q.destinations = []; q.oneWay = true; q.maxPrice = 40; q.departFrom = Dates.today; q.departTo = Dates.add(Dates.today, days: 30); return q }
                    }
                }
            }
            .padding()
            .padding(.bottom, 30)
        }
        .scrollDismissesKeyboard(.interactively)
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(item: $shown) { q in ResultsView(query: q) }
        .sheet(item: $picker) { kind in
            if kind == .origin {
                AirportPickerView(title: "Aeropuerto de salida", showLocation: true, selected: state.origin?.iata) { state.manualOrigin = $0.iata }
            } else {
                AirportPickerView(title: "¿A dónde?", selected: dest?.iata) { a in withAnimation { dest = a } }
            }
        }
    }

    private func shortcut(_ title: String, _ make: @escaping () -> SearchQuery) -> some View {
        Button { shown = make() } label: { Chip(text: title) }.buttonStyle(.plain)
    }

    private func buildQuery() -> SearchQuery {
        let stay = max(1, Dates.nights(depart, ret))
        var from = depart, to = depart, nMin = stay, nMax = stay
        if dateMode == 1 { from = max(Dates.today, Dates.add(depart, days: -3)); to = Dates.add(depart, days: 3); nMin = max(1, stay - 1); nMax = stay + 1 }
        if dateMode == 2 {
            let first = Dates.cal.date(from: Dates.cal.dateComponents([.year, .month], from: month))!
            from = max(Dates.today, first); to = Dates.endOfMonth(first); nMin = nightsMin; nMax = nightsMax
        }
        return SearchQuery(origins: state.origins.map(\.iata), destinations: dest.map { [$0.iata] } ?? [], destinationLabel: dest?.city ?? "Cualquier destino",
                           departFrom: from, departTo: to, oneWay: oneWay, nightsMin: nMin, nightsMax: nMax, maxPrice: maxPrice, directOnly: direct, passengers: state.passengers)
    }
}

