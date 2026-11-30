import SwiftUI

/// Sistema de diseño de VuelaBarato: colores, tipografía, radios, sombras y animaciones reutilizables.
enum DS {
    // Colores
    static let bg = Color(red: 0.024, green: 0.055, blue: 0.11)
    static let sun = Color(red: 1, green: 0.54, blue: 0.30)
    static let rose = Color(red: 1, green: 0.31, blue: 0.51)
    static let violet = Color(red: 0.48, green: 0.36, blue: 1)
    static let sky = Color(red: 0.30, green: 0.76, blue: 1)
    static let deal = Color(red: 0.22, green: 0.90, blue: 0.65)
    static let warn = Color(red: 1, green: 0.76, blue: 0.30)
    static let gradient = LinearGradient(colors: [sun, rose, violet], startPoint: .topLeading, endPoint: .bottomTrailing)

    // Radios
    static let radiusSmall: CGFloat = 12
    static let radius: CGFloat = 18
    static let radiusLarge: CGFloat = 26

    // Tipografía (SF Rounded)
    static func title() -> Font { .system(size: 32, weight: .heavy, design: .rounded) }
    static func headline() -> Font { .system(size: 17, weight: .bold, design: .rounded) }
    static func price(_ size: CGFloat = 24) -> Font { .system(size: size, weight: .black, design: .rounded).monospacedDigit() }
    static func body() -> Font { .system(size: 16, weight: .medium, design: .rounded) }
    static func caption() -> Font { .system(size: 13, weight: .semibold, design: .rounded) }

    // Animaciones con nombre
    static let snappy = Animation.spring(response: 0.35, dampingFraction: 0.8)
    static let bouncy = Animation.spring(response: 0.5, dampingFraction: 0.62)
    static let soft = Animation.spring(response: 0.6, dampingFraction: 0.85)
    static func stagger(_ i: Int) -> Animation { soft.delay(Double(i) * 0.05) }
}

// MARK: - Superficie "glass" (Liquid Glass en iOS 26, materiales en iOS 18)

struct GlassCard: ViewModifier {
    var radius: CGFloat = DS.radius
    var padding: CGFloat = 16
    var glow = false
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .modifier(GlassBackground(radius: radius))
            .overlay {
                if glow { RoundedRectangle(cornerRadius: radius).strokeBorder(DS.gradient, lineWidth: 1.2).opacity(0.8) }
            }
    }
}

struct GlassBackground: ViewModifier {
    var radius: CGFloat
    @ViewBuilder
    func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content.glassEffect(.regular, in: .rect(cornerRadius: radius))
        } else {
            fallback(content)
        }
        #else
        fallback(content)
        #endif
    }
    private func fallback(_ content: Content) -> some View {
        content
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: radius))
            .overlay(RoundedRectangle(cornerRadius: radius).strokeBorder(.white.opacity(0.1)))
            .shadow(color: .black.opacity(0.35), radius: 18, y: 10)
    }
}

extension View {
    func glassCard(radius: CGFloat = DS.radius, padding: CGFloat = 16, glow: Bool = false) -> some View {
        modifier(GlassCard(radius: radius, padding: padding, glow: glow))
    }
    func gradientText() -> some View { foregroundStyle(DS.gradient) }
}

// MARK: - Botones

struct PrimaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(DS.headline())
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(DS.gradient, in: RoundedRectangle(cornerRadius: 16))
            .shadow(color: DS.rose.opacity(0.5), radius: 16, y: 8)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(DS.snappy, value: configuration.isPressed)
    }
}

struct GlassButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(DS.headline())
            .padding(.horizontal, 16)
            .frame(minHeight: 48)
            .background(.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(.white.opacity(0.12)))
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(DS.snappy, value: configuration.isPressed)
    }
}

// MARK: - Fondo: MeshGradient animado que cambia con la hora del día

struct SkyBackground: View {
    @Environment(\.accessibilityReduceMotion) private var systemReduce
    var reduce: Bool

    private var palette: [Color] {
        let h = Calendar.current.component(.hour, from: .now)
        switch h {
        case 6..<10: return [.orange, .pink, .indigo, .cyan]
        case 10..<17: return [.blue, .cyan, .indigo, .teal]
        case 17..<21: return [.orange, .pink, .purple, .yellow]
        default: return [.indigo, .blue, .purple, .teal]
        }
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: reduce || systemReduce)) { ctx in
            let t = reduce || systemReduce ? 0 : ctx.date.timeIntervalSinceReferenceDate / 6
            let p = palette
            MeshGradient(width: 3, height: 3, points: [
                [0, 0], [0.5, 0], [1, 0],
                [0, 0.5], [Float(0.5 + 0.18 * sin(t)), Float(0.45 + 0.15 * cos(t * 0.8))], [1, 0.5],
                [0, 1], [0.5, 1], [1, 1],
            ], colors: [
                DS.bg, p[0].opacity(0.55), DS.bg,
                p[2].opacity(0.45), p[1].opacity(0.35), p[3].opacity(0.3),
                DS.bg, p[2].opacity(0.35), DS.bg,
            ])
        }
        .overlay(DS.bg.opacity(0.35))
        .ignoresSafeArea()
    }
}

// MARK: - Pequeños componentes

struct Tag: View {
    let text: String
    var color: Color = DS.sky
    var body: some View {
        Text(text).font(.system(size: 11.5, weight: .heavy, design: .rounded))
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(color.opacity(0.16), in: Capsule())
            .foregroundStyle(color)
    }
}

struct Chip: View {
    let text: String
    var on = false
    var body: some View {
        Text(text).font(.system(size: 14, weight: .semibold, design: .rounded))
            .padding(.horizontal, 12).padding(.vertical, 8)
            .background(on ? DS.sun.opacity(0.16) : .white.opacity(0.07), in: Capsule())
            .overlay(Capsule().strokeBorder(on ? DS.sun.opacity(0.55) : .white.opacity(0.1)))
    }
}

struct Shimmer: ViewModifier {
    @State private var x: CGFloat = -1
    func body(content: Content) -> some View {
        content.overlay {
            GeometryReader { g in
                LinearGradient(colors: [.clear, .white.opacity(0.12), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: g.size.width * 0.6)
                    .offset(x: x * g.size.width * 1.6)
            }
            .clipped()
        }
        .onAppear { withAnimation(.linear(duration: 1.3).repeatForever(autoreverses: false)) { x = 1 } }
    }
}

struct SkeletonRow: View {
    var height: CGFloat = 92
    var body: some View {
        RoundedRectangle(cornerRadius: DS.radius).fill(.white.opacity(0.06)).frame(height: height).modifier(Shimmer())
            .clipShape(RoundedRectangle(cornerRadius: DS.radius))
    }
}

struct EmptyStateView: View {
    let emoji: String
    let title: String
    var text: String = ""
    @State private var wiggle = false
    var body: some View {
        VStack(spacing: 8) {
            Text(emoji).font(.system(size: 54)).rotationEffect(.degrees(wiggle ? 8 : -8)).offset(y: wiggle ? -3 : 0)
                .animation(.easeInOut(duration: 1.2).repeatForever(autoreverses: true), value: wiggle)
            Text(title).font(DS.headline())
            if !text.isEmpty { Text(text).font(DS.caption()).foregroundStyle(.secondary).multilineTextAlignment(.center) }
        }
        .padding(30).frame(maxWidth: .infinity)
        .onAppear { wiggle = true }
    }
}

/// Precio con efecto contador.
struct PriceText: View {
    let value: Double
    var size: CGFloat = 24
    var deal = false
    @State private var shown: Double = 0
    var body: some View {
        Text(shown, format: .currency(code: "EUR").precision(.fractionLength(0)))
            .font(DS.price(size))
            .foregroundStyle(deal ? DS.deal : .primary)
            .contentTransition(.numericText(value: shown))
            .shadow(color: deal ? DS.deal.opacity(0.35) : .clear, radius: 10)
            .onAppear { shown = value * 1.5; withAnimation(.easeOut(duration: 0.9)) { shown = value } }
            .onChange(of: value) { _, v in withAnimation(.easeOut(duration: 0.6)) { shown = v } }
    }
}

enum Fmt {
    static func duration(_ m: Int) -> String {
        guard m > 0 else { return "—" }
        let h = m / 60, mm = m % 60
        return h > 0 ? (mm > 0 ? "\(h) h \(mm) min" : "\(h) h") : "\(mm) min"
    }
    static func day(_ d: Date) -> String { d.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated).locale(Locale(identifier: "es_ES"))) }
    static func time(_ d: Date) -> String { d.formatted(.dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits).locale(Locale(identifier: "es_ES"))) }
    static func money(_ v: Double) -> String { v.formatted(.currency(code: "EUR").precision(.fractionLength(0)).locale(Locale(identifier: "es_ES"))) }
    static let airlines: [String: String] = ["FR": "Ryanair", "U2": "easyJet", "VY": "Vueling", "IB": "Iberia", "UX": "Air Europa", "V7": "Volotea",
                                             "W6": "Wizz Air", "TP": "TAP", "AF": "Air France", "KL": "KLM", "LH": "Lufthansa", "BA": "British Airways",
                                             "LX": "Swiss", "AZ": "ITA Airways", "TO": "Transavia", "EW": "Eurowings", "AT": "Royal Air Maroc", "TK": "Turkish"]
    static func airline(_ c: String) -> String { airlines[c] ?? c }
}
