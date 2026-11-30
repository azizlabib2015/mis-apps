import SwiftUI
import SwiftData

struct SettingsView: View {
    @Environment(AppState.self) private var state
    @Environment(\.modelContext) private var context
    @State private var picking = false
    @State private var tpDraft = ""
    @State private var geminiDraft = ""
    @State private var savedToast = false

    var body: some View {
        @Bindable var state = state
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                PageHeader(title: "Ajustes", accent: "", subtitle: "Todo se guarda solo en este iPhone.")

                section("ORIGEN") {
                    Button { picking = true } label: {
                        HStack { Text("Aeropuerto por defecto"); Spacer(); Text(state.origin.map { "\($0.city) · \($0.iata)" } ?? "—").foregroundStyle(.secondary); Image(systemName: "chevron.right").foregroundStyle(.tertiary) }
                    }.buttonStyle(.plain)
                    Text(state.isManual ? "Elegido a mano (manda sobre la ubicación)." : "Automático: el más cercano a tu ubicación.").font(DS.caption()).foregroundStyle(.secondary)
                    if state.isManual { Button("Volver a usar mi ubicación") { state.useMyLocation() }.buttonStyle(GlassButtonStyle()) }
                    Text("Radio “todos los aeropuertos cerca”: \(Int(state.radiusKm)) km").font(DS.caption())
                    Slider(value: $state.radiusKm, in: 50...400, step: 10).tint(DS.rose)
                    Toggle("Buscar desde todos a la vez", isOn: $state.multiOrigin).tint(DS.deal)
                }

                section("VIAJE") {
                    Text("Presupuesto habitual (Sorpréndeme): \(state.budget > 0 ? "\(Int(state.budget)) €" : "sin límite")").font(DS.caption())
                    Slider(value: $state.budget, in: 0...500, step: 10).tint(DS.rose)
                    HStack { Text("Moneda"); Spacer(); Text("EUR €").foregroundStyle(.secondary) }
                }

                section("APARIENCIA") {
                    Picker("Tema", selection: $state.theme) { Text("Automático").tag("auto"); Text("Oscuro").tag("dark"); Text("Claro").tag("light") }.pickerStyle(.segmented)
                    Toggle("Reducir animaciones", isOn: $state.reduceMotion).tint(DS.deal)
                }

                section("DATOS Y SERVICIOS (GRATIS)") {
                    status(!state.travelpayoutsToken.isEmpty, "Precios reales · Travelpayouts", state.travelpayoutsToken.isEmpty ? "Sin token: datos de demostración." : "Conectado (precios cacheados de las últimas 48 h).")
                    SecureField("Token de Travelpayouts", text: $tpDraft).textContentType(.password).padding(12).background(.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))
                    Link("Conseguir token gratis ↗", destination: URL(string: "https://www.travelpayouts.com/programs/100/tools/api")!).font(DS.caption())
                    status(!state.geminiKey.isEmpty, "IA · Gemini (nivel gratuito)", state.geminiKey.isEmpty ? "Sin API key: intérprete de frases local." : "Conectada con Google AI Studio.")
                    SecureField("API key de Gemini", text: $geminiDraft).textContentType(.password).padding(12).background(.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))
                    Link("Crear API key gratis (sin activar facturación) ↗", destination: URL(string: "https://aistudio.google.com/apikey")!).font(DS.caption())
                    Button {
                        state.travelpayoutsToken = tpDraft; state.geminiKey = geminiDraft; savedToast.toggle()
                    } label: { Label("Guardar en el Keychain", systemImage: "lock.fill") }
                        .buttonStyle(PrimaryButtonStyle())
                        .sensoryFeedback(.success, trigger: savedToast)
                    Toggle("Forzar modo demo", isOn: $state.forceDemo).tint(DS.deal)
                }

                section("PRIVACIDAD") {
                    Text("Tu ubicación, favoritos, ajustes y claves solo viven en este iPhone. VuelaBarato no vende billetes: te lleva a la web de reserva.").font(DS.caption()).foregroundStyle(.secondary)
                    Button("Borrar favoritos", role: .destructive) { try? context.delete(model: SavedSearch.self); try? context.save() }.buttonStyle(GlassButtonStyle())
                }
                Text("VuelaBarato · aeropuertos de OurAirports").font(.caption2).foregroundStyle(.tertiary).frame(maxWidth: .infinity)
            }
            .padding()
            .padding(.bottom, 30)
        }
        .toolbar(.hidden, for: .navigationBar)
        .sheet(isPresented: $picking) { AirportPickerView(title: "Aeropuerto por defecto", showLocation: true, selected: state.origin?.iata) { state.manualOrigin = $0.iata } }
        .onAppear { tpDraft = state.travelpayoutsToken; geminiDraft = state.geminiKey }
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(.secondary).padding(.leading, 4)
            VStack(alignment: .leading, spacing: 12) { content() }.font(DS.body()).glassCard()
        }
    }

    private func status(_ ok: Bool, _ title: String, _ text: String) -> some View {
        HStack(alignment: .top) {
            Image(systemName: ok ? "checkmark.circle.fill" : "exclamationmark.circle.fill").foregroundStyle(ok ? DS.deal : DS.warn)
            VStack(alignment: .leading) { Text(title).font(DS.headline()); Text(text).font(DS.caption()).foregroundStyle(.secondary) }
        }
    }
}
