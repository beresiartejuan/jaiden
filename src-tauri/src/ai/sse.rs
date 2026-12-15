//! Parser incremental de Server-Sent Events (sobre bytes, tolera cortes arbitrarios).

#[derive(Debug, Clone, PartialEq, Default)]
pub struct SseEvent {
    pub event: Option<String>,
    pub data: String,
}

#[derive(Default)]
pub struct SseParser {
    buf: Vec<u8>,
    event: Option<String>,
    data: Vec<String>,
}

impl SseParser {
    pub fn new() -> Self {
        Self::default()
    }

    /// Alimenta un trozo de bytes y devuelve los eventos completos.
    pub fn feed(&mut self, chunk: &[u8]) -> Vec<SseEvent> {
        self.buf.extend_from_slice(chunk);
        let mut out = Vec::new();
        let mut start = 0;
        let mut i = 0;
        while i < self.buf.len() {
            let b = self.buf[i];
            if b == b'\n' || b == b'\r' {
                if b == b'\r' && i + 1 == self.buf.len() {
                    break; // quizá sea \r\n partido entre trozos
                }
                let line = self.buf[start..i].to_vec();
                i += if b == b'\r' && self.buf[i + 1] == b'\n' {
                    2
                } else {
                    1
                };
                start = i;
                self.line(&line, &mut out);
            } else {
                i += 1;
            }
        }
        self.buf.drain(..start);
        out
    }

    /// Fin del flujo: procesa una última línea sin terminador y el evento pendiente.
    pub fn finish(&mut self) -> Vec<SseEvent> {
        let mut out = Vec::new();
        let rest = std::mem::take(&mut self.buf);
        let rest: &[u8] = rest.strip_suffix(b"\r").unwrap_or(&rest);
        if !rest.is_empty() {
            self.line(rest, &mut out);
        }
        self.dispatch(&mut out);
        out
    }

    fn line(&mut self, raw: &[u8], out: &mut Vec<SseEvent>) {
        if raw.is_empty() {
            self.dispatch(out);
            return;
        }
        let line = String::from_utf8_lossy(raw);
        if line.starts_with(':') {
            return; // comentario / keep-alive
        }
        let (name, value) = match line.split_once(':') {
            Some((n, v)) => (n, v.strip_prefix(' ').unwrap_or(v)),
            None => (&*line, ""),
        };
        match name {
            "data" => self.data.push(value.to_string()),
            "event" => self.event = Some(value.to_string()),
            _ => {}
        }
    }

    fn dispatch(&mut self, out: &mut Vec<SseEvent>) {
        if !self.data.is_empty() {
            out.push(SseEvent {
                event: self.event.take(),
                data: self.data.join("\n"),
            });
        } else {
            self.event = None;
        }
        self.data.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ev(event: Option<&str>, data: &str) -> SseEvent {
        SseEvent {
            event: event.map(String::from),
            data: data.into(),
        }
    }

    #[test]
    fn basic_and_comments() {
        let mut p = SseParser::new();
        let out = p.feed(b": OPENROUTER PROCESSING\n\ndata: {\"a\":1}\n\ndata: [DONE]\n\n");
        assert_eq!(out, vec![ev(None, "{\"a\":1}"), ev(None, "[DONE]")]);
    }

    #[test]
    fn crlf_and_split_everywhere() {
        let src = "event: ping\r\ndata: x\r\n\r\ndata: a\r\ndata: b\r\n\r\n";
        let whole = SseParser::new().feed(src.as_bytes());
        assert_eq!(whole, vec![ev(Some("ping"), "x"), ev(None, "a\nb")]);
        for cut in 0..src.len() {
            let mut p = SseParser::new();
            let mut got = p.feed(&src.as_bytes()[..cut]);
            got.extend(p.feed(&src.as_bytes()[cut..]));
            assert_eq!(got, whole, "corte en {cut}");
        }
    }

    #[test]
    fn utf8_split_inside_char() {
        let src = "data: ñandú 😀\n\n".as_bytes();
        for cut in 0..src.len() {
            let mut p = SseParser::new();
            let mut got = p.feed(&src[..cut]);
            got.extend(p.feed(&src[cut..]));
            assert_eq!(got, vec![ev(None, "ñandú 😀")], "corte en {cut}");
        }
    }

    #[test]
    fn finish_flushes_unterminated() {
        let mut p = SseParser::new();
        assert!(p.feed(b"data: {\"x\":1}").is_empty());
        assert_eq!(p.finish(), vec![ev(None, "{\"x\":1}")]);
    }

    #[test]
    fn lone_cr_and_no_space() {
        let mut p = SseParser::new();
        assert!(p.feed(b"data:a\rdata:b\r\r").is_empty()); // el \r final es ambiguo (¿\r\n?)
        assert_eq!(p.feed(b"data:c\n"), vec![ev(None, "a\nb")]);
        assert_eq!(p.finish(), vec![ev(None, "c")]);
    }
}
