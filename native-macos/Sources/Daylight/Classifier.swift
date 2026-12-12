import Foundation

enum ClipKind: String, Codable, CaseIterable {
    case link, code, address, sensitive, text
    var label: String {
        switch self {
        case .link: return "Link"
        case .code: return "Code or key"
        case .address: return "Address"
        case .sensitive: return "Sensitive"
        case .text: return "Text"
        }
    }
}

struct Classification {
    var kind: ClipKind
    var sensitive: Bool
    var isOneTimeCode: Bool
    var host: String?
}

/// Pure, testable classifier — shared logic with the web demo in `app.js`.
/// OTPs (4–8 digits) expire after 10 minutes; API keys / cards / password
/// contexts are flagged sensitive and blurred by default.
enum Classifier {
    static func classify(_ raw: String) -> Classification {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let firstLine = text.components(separatedBy: "\n").first ?? ""
        let digits = text.unicodeScalars.filter { (scalar: Unicode.Scalar) in scalar.properties.isNumeric }.count

        let isURL = hasPrefixCI(firstLine, "https://") || hasPrefixCI(firstLine, "http://") || hasPrefixCI(firstLine, "www.")
        let trimmedDigits = text.replacingOccurrences(of: "[\\s-]", with: "", options: .regularExpression)
        let isOTP = (4...8).contains(trimmedDigits.count)
            && trimmedDigits.allSatisfy { (ch: Character) in ch.isNumber } && digits == trimmedDigits.count
        let isAPIKey = matches(text, #"sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|AKIA[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{8,}|AIza[A-Za-z0-9_-]{10,}"#)
        let isCard = matches(text, #"\b(?:\d[ -]?){13,19}\b"#) && (13...19).contains(digits)
        let isPasswordCtx = matches(text, #"(?i)(password|passcode|passphrase|secret|token|api[\s_-]?key|wi-?fi|pin)\b[^:\n]{0,24}[:=]"#)
        let isAddress = matches(text, #"(?i)\b\d{1,6}\s+[A-Za-z0-9 .'-]{2,40}?\b(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Highway|Hwy|Parkway|Pkwy|Place|Plaza|Sq|Square)\b\.?"#)

        let sensitive = isOTP || isAPIKey || isCard || isPasswordCtx
        var kind: ClipKind = .text
        if isURL { kind = .link }
        else if isOTP || isAPIKey || isCard { kind = .code }
        else if isAddress { kind = .address }
        else if isPasswordCtx { kind = .sensitive }

        var host: String? = nil
        if isURL, let url = URL(string: hasPrefixCI(firstLine, "http") ? firstLine : "https://" + firstLine) {
            host = url.host?.replacingOccurrences(of: "www.", with: "")
        }
        return Classification(kind: kind, sensitive: sensitive, isOneTimeCode: isOTP, host: host)
    }

    private static func hasPrefixCI(_ s: String, _ prefix: String) -> Bool {
        s.lowercased().hasPrefix(prefix)
    }
    private static func matches(_ s: String, _ pattern: String) -> Bool {
        s.range(of: pattern, options: .regularExpression) != nil
    }
}
