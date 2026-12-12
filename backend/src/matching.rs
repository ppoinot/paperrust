pub fn normalize(value: &str, insensitive: bool) -> String {
    let stripped: String = value
        .chars()
        .filter(|c| {
            let u = *c as u32;
            !(0x0300..=0x036F).contains(&u)
        })
        .collect();
    if insensitive {
        stripped.to_lowercase()
    } else {
        stripped
    }
}

fn tokens_from_normalized(normalized: &str) -> Vec<&str> {
    normalized
        .split(|c: char| c.is_whitespace() || c == ',' || c == ';')
        .map(str::trim)
        .filter(|t| t.len() > 1)
        .collect()
}

/// Two-row Levenshtein. A finished row whose minimum exceeds `max_d` is a
/// lower bound on the distance, so the rest of the matrix is abandoned.
fn levenshtein(a: &str, b: &str, max_d: usize) -> usize {
    if a == b {
        return 0;
    }
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let (a, b) = if a.len() < b.len() { (b, a) } else { (a, b) };
    let m = a.len();
    let n = b.len();
    if n == 0 {
        return m;
    }
    let mut prev: Vec<usize> = (0..=n).collect();
    let mut cur = vec![0usize; n + 1];
    for i in 1..=m {
        cur[0] = i;
        let mut row_min = cur[0];
        for j in 1..=n {
            let cost = if a[i - 1] == b[j - 1] { 0 } else { 1 };
            cur[j] = (prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + cost);
            row_min = row_min.min(cur[j]);
        }
        if row_min > max_d {
            return row_min;
        }
        std::mem::swap(&mut prev, &mut cur);
    }
    prev[n]
}

const USER_REGEX_MAX_BYTES: usize = 512;
const USER_REGEX_SIZE_LIMIT: usize = 256 * 1024;
const USER_REGEX_PASS_CAP: usize = 256;

struct CompiledUserRegex {
    pattern: String,
    insensitive: bool,
    compiled: Option<regex::Regex>,
}

struct UserRegexPass {
    /// `(haystack ptr, len)` of the classify/match pass currently cached.
    scope: Option<(usize, usize)>,
    entries: Vec<CompiledUserRegex>,
}

thread_local! {
    static USER_REGEX_PASS: std::cell::RefCell<UserRegexPass> =
        std::cell::RefCell::new(UserRegexPass {
            scope: None,
            entries: Vec::new(),
        });
}

#[cfg(test)]
thread_local! {
    static USER_REGEX_COMPILES: std::cell::Cell<u32> = std::cell::Cell::new(0);
}

fn compile_user_regex(pattern: &str, insensitive: bool) -> Option<regex::Regex> {
    #[cfg(test)]
    USER_REGEX_COMPILES.with(|n| n.set(n.get() + 1));
    regex::RegexBuilder::new(pattern)
        .case_insensitive(insensitive)
        .size_limit(USER_REGEX_SIZE_LIMIT)
        .build()
        .ok()
}

/// One compile per `(pattern, case-sensitivity)` while the haystack allocation
/// stays the same. Callers match entity by entity on that haystack; this is
/// not a process-wide cache of user patterns.
fn user_regex_is_match(pattern: &str, insensitive: bool, haystack: &str) -> bool {
    if pattern.len() > USER_REGEX_MAX_BYTES {
        return false;
    }
    let compiled = USER_REGEX_PASS.with(|cell| {
        let mut pass = cell.borrow_mut();
        let scope = (haystack.as_ptr() as usize, haystack.len());
        if pass.scope != Some(scope) {
            pass.entries.clear();
            pass.scope = Some(scope);
        }
        if let Some(found) = pass
            .entries
            .iter()
            .find(|e| e.insensitive == insensitive && e.pattern == pattern)
        {
            found.compiled.clone()
        } else {
            let compiled = compile_user_regex(pattern, insensitive);
            if pass.entries.len() >= USER_REGEX_PASS_CAP {
                pass.entries.clear();
            }
            pass.entries.push(CompiledUserRegex {
                pattern: pattern.to_string(),
                insensitive,
                compiled: compiled.clone(),
            });
            compiled
        }
    });
    compiled
        .as_ref()
        .map(|re| re.is_match(haystack))
        .unwrap_or(false)
}

#[cfg(test)]
fn clear_user_regex_pass() {
    USER_REGEX_PASS.with(|cell| {
        let mut pass = cell.borrow_mut();
        pass.scope = None;
        pass.entries.clear();
    });
    USER_REGEX_COMPILES.with(|n| n.set(0));
}

fn matches_with_text(
    algorithm: &str,
    pattern: &str,
    text: &str,
    haystack_raw: &str,
    insensitive: bool,
) -> bool {
    if pattern.trim().is_empty() || algorithm == "none" {
        return false;
    }
    let pat = normalize(pattern, insensitive);
    match algorithm {
        "any" => tokens_from_normalized(&pat)
            .into_iter()
            .any(|t| text.contains(t)),
        "all" => tokens_from_normalized(&pat)
            .into_iter()
            .all(|t| text.contains(t)),
        "exact" => text.contains(&pat),
        "regex" => user_regex_is_match(pattern, insensitive, haystack_raw),
        "fuzzy" => {
            let words: Vec<&str> = text
                .split(|c: char| c.is_whitespace() || ".,;:!?".contains(c))
                .filter(|w| w.len() > 3)
                .collect();
            tokens_from_normalized(&pat).into_iter().any(|t| {
                let max_d = 1.max(t.len() / 4);
                words.iter().any(|w| {
                    let (la, lb) = (t.len(), w.len());
                    if la.abs_diff(lb) > max_d {
                        return false;
                    }
                    levenshtein(t, w, max_d) <= max_d
                })
            })
        }
        "auto" => tokens_from_normalized(&pat)
            .into_iter()
            .any(|t| t.len() > 2 && text.contains(t)),
        _ => false,
    }
}

pub fn matches_algorithm(algorithm: &str, pattern: &str, haystack: &str, insensitive: bool) -> bool {
    let text = normalize(haystack, insensitive);
    matches_with_text(algorithm, pattern, &text, haystack, insensitive)
}

/// Like [`matches_algorithm`] but reuses a pre-normalized haystack (per-document classify).
pub fn matches_algorithm_pre(
    algorithm: &str,
    pattern: &str,
    text_normalized: &str,
    haystack_raw: &str,
    insensitive: bool,
) -> bool {
    matches_with_text(algorithm, pattern, text_normalized, haystack_raw, insensitive)
}

pub fn match_entity(name: &str, match_text: &str, algorithm: &str, insensitive: bool, content: &str) -> bool {
    let pattern = if !match_text.trim().is_empty() {
        match_text
    } else if algorithm == "auto" {
        name
    } else {
        ""
    };
    matches_algorithm(algorithm, pattern, content, insensitive)
}

pub fn match_entity_pre(
    name: &str,
    match_text: &str,
    algorithm: &str,
    insensitive: bool,
    text_ci: &str,
    text_cs: &str,
    content_raw: &str,
) -> bool {
    let pattern = if !match_text.trim().is_empty() {
        match_text
    } else if algorithm == "auto" {
        name
    } else {
        ""
    };
    let text = if insensitive { text_ci } else { text_cs };
    matches_algorithm_pre(algorithm, pattern, text, content_raw, insensitive)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn oversized_regex_does_not_panic() {
        clear_user_regex_pass();
        let pattern = "a".repeat(513);
        let hay = pattern.clone();
        assert!(!matches_algorithm("regex", &pattern, &hay, false));
        assert_eq!(USER_REGEX_COMPILES.with(|n| n.get()), 0);
    }

    #[test]
    fn explosive_regex_fails_closed_without_panic() {
        clear_user_regex_pass();
        // Counted repetition unrolls past the 256 KiB builder cap. A prefix
        // that would match if compilation succeeded must still fail closed.
        assert!(!matches_algorithm("regex", "(foo|a{100}{100})", "foo", false));
        assert!(matches_algorithm("regex", "CHF|facture", "Total facture TTC", false));
        assert!(!matches_algorithm("regex", "(unclosed", "facture", false));
    }

    #[test]
    fn user_regex_compiles_once_per_pass_and_keeps_case_key() {
        clear_user_regex_pass();
        let hay = "facture 12 et totale";
        assert!(matches_algorithm("regex", "Facture", hay, true));
        assert!(!matches_algorithm("regex", "Facture", hay, false));
        assert!(matches_algorithm("regex", "Facture", hay, true));
        assert!(matches_algorithm("regex", "totale", hay, false));
        assert!(matches_algorithm("regex", "totale", hay, false));
        assert_eq!(USER_REGEX_COMPILES.with(|n| n.get()), 3);
    }

    #[test]
    fn fuzzy_matches_close_word_and_rejects_far_word() {
        assert!(matches_algorithm("fuzzy", "facture", "paye fakture totale", true));
        assert!(!matches_algorithm("fuzzy", "facture", "zzzzzzzz document", true));
    }
}
