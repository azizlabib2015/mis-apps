import SwiftUI

/// Avión que recorre un arco entre origen y destino, con nubes en parallax (carga de búsqueda).
struct PlaneLoaderView: View {
    let from: String
    let to: String
    var message = "Buscando los vuelos más baratos…"

    var body: some View {
        VStack(spacing: 6) {
            TimelineView(.animation) { ctx in
                let time = ctx.date.timeIntervalSinceReferenceDate
                let raw = (time.truncatingRemainder(dividingBy: 2.4)) / 2.4
                let t = min(1, raw / 0.8)
                let e = t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2
                Canvas { g, size in
                    // nubes
                    for i in 0..<3 {
                        let fi = Double(i)
                        let w = Double(size.width)
                        let speed: Double = 40 + fi * 25
                        let x: Double = w + 40 - (time * speed).truncatingRemainder(dividingBy: w + 80)
                        g.opacity = 0.15 + fi * 0.07
                        let fontSize = CGFloat(22 + fi * 8)
                        g.draw(Text("☁️").font(.system(size: fontSize)), at: CGPoint(x: x, y: 18 + fi * 26))
                    }
                    g.opacity = 1
                    let a = CGPoint(x: 26, y: size.height - 24), b = CGPoint(x: size.width - 26, y: size.height - 24), c = CGPoint(x: size.width / 2, y: -10)
                    var full = Path(); full.move(to: a); full.addQuadCurve(to: b, control: c)
                    g.stroke(full, with: .color(.white.opacity(0.15)), style: StrokeStyle(lineWidth: 2, dash: [4, 7]))
                    g.stroke(full.trimmedPath(from: 0, to: e), with: .linearGradient(Gradient(colors: [DS.sun, DS.rose, DS.violet]), startPoint: a, endPoint: b), style: StrokeStyle(lineWidth: 3, lineCap: .round))
                    g.fill(Path(ellipseIn: CGRect(x: a.x - 6, y: a.y - 6, width: 12, height: 12)), with: .color(DS.sun))
                    g.fill(Path(ellipseIn: CGRect(x: b.x - 6, y: b.y - 6, width: 12, height: 12)), with: .color(DS.violet))
                    // avión
                    let ec = CGFloat(e)
                    let u: CGFloat = 1 - ec
                    let px: CGFloat = u * u * a.x + 2 * u * ec * c.x + ec * ec * b.x
                    let py: CGFloat = u * u * a.y + 2 * u * ec * c.y + ec * ec * b.y
                    let dx: CGFloat = 2 * u * (c.x - a.x) + 2 * ec * (b.x - c.x)
                    let dy: CGFloat = 2 * u * (c.y - a.y) + 2 * ec * (b.y - c.y)
                    let p = CGPoint(x: px, y: py)
                    let d = CGPoint(x: dx, y: dy)
                    var plane = g
                    plane.translateBy(x: p.x, y: p.y)
                    plane.rotate(by: .radians(atan2(d.y, d.x)))
                    plane.draw(Image(systemName: "airplane"), at: .zero)
                    g.draw(Text(from).font(.caption.bold()), at: CGPoint(x: a.x, y: a.y + 16))
                    g.draw(Text(to).font(.caption.bold()), at: CGPoint(x: b.x, y: b.y + 16))
                }
            }
            .frame(height: 130)
            Text(message).font(DS.caption()).foregroundStyle(.secondary).modifier(Shimmer())
        }
        .glassCard()
    }
}

/// Confeti en Canvas (se apaga solo).
struct ConfettiView: View {
    let trigger: Int
    @State private var start: Date?
    @Environment(\.accessibilityReduceMotion) private var reduce
    private struct P { let vx: Double; let vy: Double; let color: Color; let size: Double; let spin: Double }
    @State private var parts: [P] = []

    var body: some View {
        TimelineView(.animation(paused: start == nil)) { ctx in
            Canvas { g, size in
                guard let start else { return }
                let t = ctx.date.timeIntervalSince(start)
                for p in parts {
                    let w = Double(size.width), h = Double(size.height)
                    let x: Double = w / 2 + p.vx * t * 60
                    let y: Double = h * 0.35 + p.vy * t * 60 + 294 * t * t
                    g.opacity = max(0, 1 - t / 2.2)
                    var c = g
                    c.translateBy(x: x, y: y)
                    c.rotate(by: .radians(p.spin * t * 6))
                    c.fill(Path(CGRect(x: -p.size / 2, y: -p.size / 4, width: p.size, height: p.size / 2)), with: .color(p.color))
                }
            }
        }
        .allowsHitTesting(false)
        .ignoresSafeArea()
        .onChange(of: trigger) { _, _ in
            guard !reduce else { return }
            let colors: [Color] = [DS.sun, DS.rose, DS.violet, DS.deal, DS.sky, .yellow]
            parts = (0..<140).map { _ in P(vx: .random(in: -7...7), vy: .random(in: -14 ... -4), color: colors.randomElement()!, size: .random(in: 5...10), spin: .random(in: -1...1)) }
            start = .now
            Task { try? await Task.sleep(for: .seconds(2.4)); start = nil }
        }
    }
}

/// Distribuye chips en varias líneas.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 360
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x + sz.width > width, x > 0 { x = 0; y += row + spacing; row = 0 }
            x += sz.width + spacing; row = max(row, sz.height)
        }
        return CGSize(width: width, height: y + row)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, row: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x + sz.width > bounds.maxX, x > bounds.minX { x = bounds.minX; y += row + spacing; row = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(sz))
            x += sz.width + spacing; row = max(row, sz.height)
        }
    }
}

/// Aparece con un muelle escalonado.
struct StaggerIn: ViewModifier {
    let index: Int
    @State private var shown = false
    func body(content: Content) -> some View {
        content
            .opacity(shown ? 1 : 0)
            .offset(y: shown ? 0 : 18)
            .scaleEffect(shown ? 1 : 0.97)
            .onAppear { withAnimation(DS.stagger(min(index, 12))) { shown = true } }
    }
}
extension View { func staggerIn(_ i: Int) -> some View { modifier(StaggerIn(index: i)) } }

struct PageHeader: View {
    let title: String
    let accent: String
    let subtitle: String
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            (Text(title + " ") + Text(accent).foregroundStyle(DS.gradient)).font(DS.title())
            Text(subtitle).font(DS.body()).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
