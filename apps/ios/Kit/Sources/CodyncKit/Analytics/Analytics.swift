import CryptoKit
import Foundation

/// Compatibility surface for upstream call sites. This fork does not collect or send iPhone analytics.
@MainActor
public final class Analytics {
    public static let shared = Analytics()

    enum Value: Encodable, Equatable, Sendable {
        case string(String), bool(Bool), int(Int), array([Value]), object([String: Value])

        func encode(to encoder: Encoder) throws {
            var container = encoder.singleValueContainer()
            switch self {
            case .string(let value): try container.encode(value)
            case .bool(let value): try container.encode(value)
            case .int(let value): try container.encode(value)
            case .array(let value): try container.encode(value)
            case .object(let value): try container.encode(value)
            }
        }
    }

    public func capture(_ event: AnalyticsEvent) {}

    nonisolated public static func computerTag(_ id: ComputerID) -> String {
        SHA256.hash(data: Data("codync-analytics:\(id)".utf8)).prefix(8).map { String(format: "%02x", $0) }.joined()
    }
}
