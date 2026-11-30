import CoreLocation
import Observation

/// Ubicación "mientras se usa la app". Si no hay permiso o GPS, la app sigue con selección manual.
@MainActor
@Observable
final class LocationService: NSObject, CLLocationManagerDelegate {
    enum State: Equatable { case idle, asking, ok, denied, unavailable }

    private(set) var state: State = .idle
    private(set) var coordinate: (lat: Double, lon: Double)?
    private let manager = CLLocationManager()

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
        if let saved = UserDefaults.standard.array(forKey: "lastLocation") as? [Double], saved.count == 2 {
            coordinate = (saved[0], saved[1])
            state = .ok
        }
    }

    var authorized: Bool {
        let s = manager.authorizationStatus
        return s == .authorizedWhenInUse || s == .authorizedAlways
    }
    var asked: Bool { manager.authorizationStatus != .notDetermined }

    func request() {
        guard CLLocationManager.locationServicesEnabled() else { state = .unavailable; return }
        state = .asking
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestWhenInUseAuthorization()
        case .denied, .restricted: state = .denied
        default: manager.requestLocation()
        }
    }

    func refreshIfAllowed() { if authorized { manager.requestLocation() } }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        Task { @MainActor in
            switch status {
            case .authorizedWhenInUse, .authorizedAlways: self.manager.requestLocation()
            case .denied, .restricted: self.state = .denied
            default: break
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let c = locations.last?.coordinate else { return }
        let lat = c.latitude, lon = c.longitude
        Task { @MainActor in
            self.coordinate = (lat, lon)
            self.state = .ok
            UserDefaults.standard.set([lat, lon], forKey: "lastLocation")
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        let denied = (error as? CLError)?.code == .denied
        Task { @MainActor in
            if self.coordinate == nil { self.state = denied ? .denied : .unavailable }
            else if self.state == .asking { self.state = .ok }
        }
    }
}
