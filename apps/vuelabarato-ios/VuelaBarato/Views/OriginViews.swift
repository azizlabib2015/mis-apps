import SwiftUI
import MapKit

/// Tarjeta previa al permiso de ubicación.
struct LocationIntroCard: View {
    @Environment(AppState.self) private var state
    var onManual: () -> Void
    @State private var pulse = false
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Text("📍").font(.system(size: 34)).scaleEffect(pulse ? 1.12 : 1)
                .animation(.easeInOut(duration: 1).repeatForever(autoreverses: true), value: pulse)
            VStack(alignment: .leading, spacing: 8) {
                Text("¿Desde dónde sueles volar?").font(DS.headline())
                Text("Usamos tu ubicación solo en este iPhone para encontrar tus aeropuertos más cercanos. Puedes cambiarlo a mano cuando quieras.")
                    .font(DS.caption()).foregroundStyle(.secondary)
                HStack {
                    Button(state.location.state == .asking ? "Buscando…" : "Usar mi ubicación") { state.locationIntroSeen = true; state.useMyLocation() }
                        .buttonStyle(PrimaryButtonStyle()).frame(maxWidth: 190)
                    Button("A mano") { state.locationIntroSeen = true; onManual() }.buttonStyle(GlassButtonStyle())
                }
            }
        }
        .glassCard(glow: true)
        .onAppear { pulse = true }
    }
}

/// Origen actual + los más cercanos para cambiar con un toque.
struct OriginBar: View {
    @Environment(AppState.self) private var state
    var openPicker: () -> Void

    var body: some View {
        @Bindable var state = state
        VStack(alignment: .leading, spacing: 10) {
            Button(action: openPicker) {
                HStack(spacing: 12) {
                    Image(systemName: "mappin.circle.fill").font(.title2).foregroundStyle(DS.sun).symbolEffect(.bounce, value: state.origin?.iata)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("ORIGEN" + (state.isManual ? " · ELEGIDO A MANO" : state.nearby.isEmpty ? "" : " · MÁS CERCANO"))
                            .font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(.secondary)
                        Text(state.origin.map { "\($0.city) · \($0.iata)" } ?? "Elige aeropuerto").font(DS.headline())
                            .contentTransition(.opacity)
                    }
                    Spacer()
                    Tag(text: "Cambiar")
                }
                .padding(14)
                .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16))
            }
            .buttonStyle(.plain)

            if !state.nearby.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Array(state.nearby.enumerated()), id: \.element.airport.iata) { i, n in
                            Button { withAnimation(DS.snappy) { state.manualOrigin = n.airport.iata } } label: {
                                Chip(text: "\(n.airport.iata) · \(n.airport.city) · \(Int(n.km)) km", on: state.origin == n.airport)
                            }
                            .buttonStyle(.plain)
                            .staggerIn(i)
                        }
                    }
                }
                .sensoryFeedback(.selection, trigger: state.origin?.iata)
            }
            Toggle(isOn: $state.multiOrigin) {
                Text("Buscar desde todos los aeropuertos a menos de \(Int(state.radiusKm)) km" + (state.multiOrigin && state.origins.count > 1 ? " (\(state.origins.map(\.iata).joined(separator: ", ")))" : ""))
                    .font(DS.caption()).foregroundStyle(.secondary)
            }
            .tint(DS.deal)
        }
    }
}

/// Selector de aeropuerto: buscador con autocompletado o mapa con pines tocables.
struct AirportPickerView: View {
    @Environment(AppState.self) private var state
    @Environment(\.dismiss) private var dismiss
    let title: String
    var showLocation = false
    var selected: String?
    let onPick: (Airport) -> Void

    @State private var query = ""
    @State private var mode = 0
    @State private var camera: MapCameraPosition = .automatic

    private var mapAirports: [Airport] {
        let c: (Double, Double) = state.location.coordinate.map { ($0.lat, $0.lon) } ?? state.origin.map { ($0.lat, $0.lon) } ?? (40.4, -3.7)
        return Geo.nearest(state.airports, lat: c.0, lon: c.1, count: 160).map(\.airport)
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                Picker("", selection: $mode) { Text("Buscar").tag(0); Text("Mapa").tag(1) }.pickerStyle(.segmented)
                if showLocation {
                    Button { state.useMyLocation(); dismiss() } label: { Label("Usar mi ubicación", systemImage: "location.fill").frame(maxWidth: .infinity) }
                        .buttonStyle(GlassButtonStyle())
                    if state.location.state == .denied {
                        Text("No hay permiso de ubicación. Actívalo en Ajustes → Privacidad → Localización, o elige a mano.").font(DS.caption()).foregroundStyle(DS.warn)
                    }
                }
                if mode == 0 {
                    HStack { Image(systemName: "magnifyingglass").foregroundStyle(.secondary); TextField("Ciudad, aeropuerto o código (SVQ)", text: $query).textInputAutocapitalization(.words) }
                        .padding(14).background(.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 14))
                    ScrollView {
                        LazyVStack(spacing: 6) {
                            ForEach(Array(state.airports.search(query).enumerated()), id: \.element.iata) { i, a in
                                Button { pick(a) } label: {
                                    HStack(spacing: 12) {
                                        Text(a.iata).font(.system(.callout, design: .rounded).bold()).frame(width: 50).padding(.vertical, 4).background(DS.violet.opacity(0.25), in: Capsule())
                                        VStack(alignment: .leading) {
                                            Text(a.city + (a.iata == selected ? " ✓" : "")).font(DS.headline())
                                            Text("\(a.name) · \(a.countryName)").font(DS.caption()).foregroundStyle(.secondary).lineLimit(1)
                                        }
                                        Spacer()
                                    }
                                    .padding(10).background(.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 14))
                                }
                                .buttonStyle(.plain)
                                .staggerIn(i)
                            }
                            if query.isEmpty {
                                Text("Escribe para buscar entre \(state.airports.count) aeropuertos con vuelos comerciales.").font(DS.caption()).foregroundStyle(.secondary).padding(.top, 8)
                            }
                        }
                    }
                } else {
                    Map(position: $camera) {
                        if let c = state.location.coordinate {
                            Annotation("Estás aquí", coordinate: .init(latitude: c.lat, longitude: c.lon)) { Circle().fill(DS.sky).frame(width: 14, height: 14).overlay(Circle().stroke(.white, lineWidth: 3)) }
                        }
                        ForEach(mapAirports) { a in
                            Annotation(a.iata, coordinate: .init(latitude: a.lat, longitude: a.lon)) {
                                Button { pick(a) } label: {
                                    Circle().fill(a.iata == selected ? DS.deal : a.large ? DS.rose : DS.sun)
                                        .frame(width: a.large ? 14 : 10, height: a.large ? 14 : 10)
                                        .overlay(Circle().stroke(.white, lineWidth: 2))
                                }
                            }
                        }
                    }
                    .mapStyle(.standard(elevation: .flat, pointsOfInterest: .excludingAll))
                    .clipShape(RoundedRectangle(cornerRadius: DS.radius))
                    Text("Toca un pin para elegirlo. Rosa = grande, naranja = mediano.").font(DS.caption()).foregroundStyle(.secondary)
                }
            }
            .padding()
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cerrar") { dismiss() } } }
        }
        .presentationDetents([.large])
        .presentationBackground(.ultraThinMaterial)
    }

    private func pick(_ a: Airport) { onPick(a); dismiss() }
}
