import SwiftUI
import Combine

struct AIView: View {
    @Environment(AppState.self) private var state
    @State private var text = ""
    @State private var placeholder = 0
    @State private var thinking = false
    @State private var filters: SearchFilters?
    @State private var viaGemini = false
    @State private var warning: String?
    @State private var shown: SearchQuery?

    // Sorpréndeme
    @State private var reel: [SurpriseIdea] = []
    @State private var spinning = false
    @State private var target: SurpriseIdea?
    @State private var picks: [(SurpriseIdea, Flight)] = []
    @State private var revealed = false
    @State private var confetti = 0
    @FocusState private var focused: Bool

    static let examples = [
        "Algo caliente en febrero, menos de 80 € ida y vuelta",
        "Finde largo en una capital europea con buena comida",
        "Lo más barato posible a cualquier sitio de Italia en marzo",
        "Una semana de playa en abril, solo directos, 2 personas",
    ]
    private let ticker = Timer.publish(every: 3.2, on: .main, in: .common).autoconnect()

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    PageHeader(title: "Dímelo", accent: "con palabras ✨", subtitle: "Escribe lo que te apetece y la IA pone los filtros por ti.")

                    VStack(spacing: 12) {
                        ZStack(alignment: .topLeading) {
                            if text.isEmpty {
                                Text("“\(Self.examples[placeholder])”").font(.system(size: 20, weight: .semibold, design: .rounded)).foregroundStyle(.tertiary)
                                    .id(placeholder).transition(.push(from: .bottom)).padding(.top, 8).padding(.leading, 5)
                            }
                            TextEditor(text: $text).font(.system(size: 20, weight: .semibold, design: .rounded)).scrollContentBackground(.hidden)
                                .frame(minHeight: 110).focused($focused)
                        }
                        HStack {
                            Button { Task { await interpret() } } label: { Label(thinking ? "Pensando…" : "Buscar con IA", systemImage: "sparkles") }
                                .buttonStyle(PrimaryButtonStyle()).disabled(thinking)
                            Button { Task { await surprise(proxy: proxy) } } label: { Label("Sorpréndeme", systemImage: "dice.fill").symbolEffect(.bounce, value: spinning) }
                                .buttonStyle(GlassButtonStyle()).disabled(spinning)
                        }
                    }
                    .glassCard(glow: true)
                    .onReceive(ticker) { _ in withAnimation(DS.soft) { placeholder = (placeholder + 1) % Self.examples.count } }

                    if filters == nil && !thinking && reel.isEmpty {
                        FlowLayout {
                            ForEach(Self.examples, id: \.self) { e in Button { text = e; Task { await interpret() } } label: { Chip(text: e) }.buttonStyle(.plain) }
                        }
                    }
                    if let warning { Text("⚠️ " + warning).font(DS.caption()).foregroundStyle(DS.warn) }

                    if thinking {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("La IA está leyendo tu frase…").font(DS.headline()).modifier(Shimmer())
                            HStack { ForEach([80.0, 110, 70, 95], id: \.self) { w in Capsule().fill(.white.opacity(0.08)).frame(width: w, height: 32).modifier(Shimmer()).clipShape(Capsule()) } }
                        }
                        .glassCard().transition(.opacity)
                    } else if let f = filters {
                        filtersCard(f).transition(.move(edge: .bottom).combined(with: .opacity))
                    }

                    if !reel.isEmpty {
                        Text("🎲 SORPRÉNDEME DESDE \(state.origin?.city.uppercased() ?? "")").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.secondary).id("reel")
                        SlotMachineView(items: reel, spinning: spinning, target: target) {
                            revealed = true; spinning = false; confetti += 1
                        }
                        if revealed {
                            ForEach(Array(picks.enumerated()), id: \.offset) { i, p in
                                Button { shown = surpriseQuery(p.0.iata, label: p.0.city) } label: { surpriseCard(p.0, p.1, best: i == 0) }
                                    .buttonStyle(.plain).staggerIn(i)
                            }
                            Text("Precio más barato ida y vuelta por persona en los próximos 2 meses. Toca para ver todas las fechas.").font(.caption2).foregroundStyle(.tertiary)
                        }
                    }
                }
                .padding()
                .padding(.bottom, 30)
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .toolbar(.hidden, for: .navigationBar)
        .overlay { ConfettiView(trigger: confetti) }
        .navigationDestination(item: $shown) { q in ResultsView(query: q) }
    }

    private func filtersCard(_ f: SearchFilters) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack { Text("Esto he entendido").font(DS.headline()); Spacer(); Tag(text: viaGemini ? "✨ Gemini" : "⚙️ intérprete local", color: DS.violet) }
            FlowLayout {
                ForEach(Array(chips(f).enumerated()), id: \.offset) { i, c in
                    HStack(spacing: 4) {
                        Text(c.0)
                        if let remove = c.1 { Button { withAnimation(DS.snappy) { filters = remove } } label: { Image(systemName: "xmark").font(.caption2.bold()) } }
                    }
                    .font(.system(size: 14, weight: .semibold, design: .rounded))
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(DS.sun.opacity(0.16), in: Capsule()).overlay(Capsule().strokeBorder(DS.sun.opacity(0.5)))
                    .staggerIn(i * 2)
                }
            }
            Button { shown = query(from: f) } label: { Label("Ver vuelos", systemImage: "airplane") }.buttonStyle(PrimaryButtonStyle())
        }
        .glassCard()
    }

    private func chips(_ f: SearchFilters) -> [(String, SearchFilters?)] {
        var out: [(String, SearchFilters?)] = []
        let o = f.origin.isEmpty ? state.origin?.city ?? "" : state.byIata[f.origin]?.city ?? f.origin
        out.append(("🛫 \(o)", nil))
        var noDest = f; noDest.destinations = []; noDest.destinationLabel = "Cualquier destino"
        let destText = f.destinations.isEmpty ? "Cualquier destino" : f.destinationLabel + (f.destinations.count > 1 ? " (\(f.destinations.prefix(4).joined(separator: ", ")))" : "")
        out.append(("📍 \(destText)", f.destinations.isEmpty ? nil : noDest))
        if let a = Dates.parseYMD(f.departFrom), let b = Dates.parseYMD(f.departTo) { out.append(("📅 \(Fmt.day(a)) – \(Fmt.day(b))", nil)) }
        out.append((f.oneWay ? "➡️ Solo ida" : "🔁 \(f.nightsMin == f.nightsMax ? "\(f.nightsMin)" : "\(f.nightsMin)-\(f.nightsMax)") noches", nil))
        if f.maxPrice > 0 { var x = f; x.maxPrice = 0; out.append(("💶 Máx. \(Int(f.maxPrice)) €", x)) }
        if f.directOnly { var x = f; x.directOnly = false; out.append(("⚡ Directos", x)) }
        if f.passengers > 1 { out.append(("👥 \(f.passengers) personas", nil)) }
        return out
    }

    private func query(from f: SearchFilters) -> SearchQuery {
        SearchQuery(origins: f.origin.isEmpty ? state.origins.map(\.iata) : [f.origin], destinations: f.destinations, destinationLabel: f.destinationLabel,
                    departFrom: Dates.parseYMD(f.departFrom) ?? Dates.today, departTo: Dates.parseYMD(f.departTo) ?? Dates.add(Dates.today, days: 30),
                    oneWay: f.oneWay, nightsMin: f.nightsMin, nightsMax: f.nightsMax, maxPrice: f.maxPrice, directOnly: f.directOnly, passengers: f.passengers)
    }

    private func surpriseQuery(_ iata: String, label: String) -> SearchQuery {
        SearchQuery(origins: [state.origin?.iata ?? "SVQ"], destinations: [iata], destinationLabel: label, departFrom: Dates.add(Dates.today, days: 7),
                    departTo: Dates.add(Dates.today, days: 60), oneWay: false, nightsMin: 2, nightsMax: 6, maxPrice: 0, directOnly: false, passengers: state.passengers)
    }

    private func interpret() async {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { warning = "Escribe qué te apetece o pulsa Sorpréndeme 🎲"; return }
        focused = false
        withAnimation { thinking = true; filters = nil; warning = nil }
        let r = await AIService.filters(from: t, origin: state.origin, airports: state.airports)
        withAnimation(DS.soft) { thinking = false; filters = r.value; viaGemini = r.viaGemini; warning = r.warning }
    }

    private func surprise(proxy: ScrollViewProxy) async {
        guard let origin = state.origin else { return }
        focused = false
        revealed = false; target = nil; picks = []
        reel = Array(LocalParser.surprises.prefix(6))
        spinning = true
        withAnimation(DS.soft) { proxy.scrollTo("reel", anchor: .top) }
        let ideas = await AIService.surprise(hint: text, origin: origin, budget: state.budget, airports: state.airports)
        warning = ideas.warning
        reel = ideas.value
        let provider = state.provider
        let from = Dates.add(Dates.today, days: 7), to = Dates.add(Dates.today, days: 60)
        let results = await concurrentMap(ideas.value, limit: 4) { idea in
            let q = SearchQuery(origins: [origin.iata], destinations: [idea.iata], departFrom: from, departTo: to, oneWay: false, nightsMin: 2, nightsMax: 6, maxPrice: 0, directOnly: false, passengers: 1)
            return try await provider.searchCheapest(query: q).first.map { (idea, $0) }
        }
        let found = results.compactMap { try? $0.get() }.compactMap { $0 }
        let inBudget = found.filter { state.budget <= 0 || $0.1.price <= state.budget }
        let top = Array((inBudget.count >= 3 ? inBudget : found).sorted { $0.1.price < $1.1.price }.prefix(3))
        guard let first = top.first else { spinning = false; warning = "No encontré chollos sorpresa ahora mismo. Prueba otra vez."; return }
        picks = top
        target = first.0
    }

    private func surpriseCard(_ idea: SurpriseIdea, _ f: Flight, best: Bool) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                Text(idea.emoji).font(.system(size: 38))
                VStack(alignment: .leading, spacing: 2) {
                    HStack { Text(idea.city).font(DS.headline()); if best { Tag(text: "🏆 El mejor", color: DS.deal) } }
                    Text("\(idea.country) · \(idea.iata) · \(Fmt.day(f.departAt))\(f.returnAt.map { " → \(Fmt.day($0))" } ?? "")").font(DS.caption()).foregroundStyle(.secondary)
                }
                Spacer()
                PriceText(value: f.price, size: 23, deal: best)
            }
            Text(idea.why).font(DS.caption())
        }
        .glassCard(glow: best)
    }
}

/// Ruleta tipo tragaperras: gira rápido mientras busca y frena en el destino ganador.
struct SlotMachineView: View {
    let items: [SurpriseIdea]
    let spinning: Bool
    let target: SurpriseIdea?
    let onDone: () -> Void
    @State private var index = 0
    @State private var stopping = false
    @State private var tick = 0

    var body: some View {
        let item = items.isEmpty ? nil : items[index % items.count]
        ZStack {
            if let item {
                HStack(spacing: 12) {
                    Text(item.emoji).font(.system(size: 34))
                    Text(item.city).font(.system(size: 30, weight: .black, design: .rounded)).foregroundStyle(DS.gradient)
                }
                .id(index)
                .transition(.push(from: .bottom))
            }
        }
        .frame(maxWidth: .infinity, minHeight: 92)
        .clipped()
        .glassCard(radius: DS.radiusLarge, padding: 0, glow: true)
        .sensoryFeedback(.selection, trigger: tick)
        .task(id: spinning) {
            guard spinning else { return }
            while !stopping && !Task.isCancelled {
                withAnimation(.easeOut(duration: 0.07)) { index += 1 }
                try? await Task.sleep(for: .milliseconds(80))
            }
        }
        .onChange(of: target) { _, t in
            guard let t, !stopping, let ti = items.firstIndex(of: t) else { return }
            stopping = true
            Task {
                // frena poco a poco hasta caer en el ganador
                let current = index % max(1, items.count)
                let steps = items.count * 2 + ((ti - current + items.count) % items.count)
                for s in 0..<steps {
                    let delay = 60 + Int(pow(Double(s) / Double(max(1, steps)), 3) * 380)
                    withAnimation(.easeOut(duration: Double(delay) / 1000)) { index += 1 }
                    tick += 1
                    try? await Task.sleep(for: .milliseconds(delay))
                }
                stopping = false
                onDone()
            }
        }
    }
}
