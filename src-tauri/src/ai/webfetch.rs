//! Herramienta `web_fetch` del asistente: GET de una página pública y texto legible.
//!
//! Defensas: solo http/https, sin credenciales en la URL, se resuelve el DNS y se rechaza
//! cualquier dirección local/privada/link-local (también tras cada redirección, máx. 3),
//! la conexión se fija a la IP ya comprobada (sin segunda resolución), 10 s en total,
//! 1 MB de cuerpo como máximo y salida truncada a ~20 000 caracteres.

use futures_util::StreamExt;
use reqwest::Url;
use reqwest::redirect::Policy;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
use std::time::Duration;

const TOTAL_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_BODY: usize = 1_000_000;
const MAX_REDIRECTS: usize = 3;
pub const MAX_OUTPUT_CHARS: usize = 20_000;

/// `true` si la IP no es una dirección pública enrutable.
pub fn is_blocked_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => blocked_v4(v4),
        IpAddr::V6(v6) => blocked_v6(v6),
    }
}

fn blocked_v4(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_multicast()
        || ip.is_documentation()
        || o[0] == 0
        || (o[0] == 100 && (64..128).contains(&o[1])) // CGNAT
        || (o[0] == 192 && o[1] == 0 && o[2] == 0) // IETF
        || (o[0] == 198 && (o[1] == 18 || o[1] == 19)) // benchmarking
        || o[0] >= 240
}

fn blocked_v6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return blocked_v4(v4);
    }
    let s = ip.segments();
    ip.is_loopback()
        || ip.is_unspecified()
        || ip.is_multicast()
        || (s[0] & 0xfe00) == 0xfc00 // fc00::/7 ULA
        || (s[0] & 0xffc0) == 0xfe80 // fe80::/10 link-local
        || (s[0] == 0x2001 && s[1] == 0x0db8) // documentación
        || (s[0] == 0x0064 && s[1] == 0xff9b) // NAT64
}

/// Valida el esquema, las credenciales y los nombres de host obviamente locales.
pub fn check_url(url: &Url) -> Result<(), String> {
    if !matches!(url.scheme(), "http" | "https") {
        return Err("Solo se admiten URLs http:// o https://.".into());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("La URL no puede llevar usuario ni contraseña.".into());
    }
    match url.host() {
        None => Err("La URL no tiene host.".into()),
        Some(url::Host::Domain(d)) => {
            let d = d.trim_end_matches('.').to_ascii_lowercase();
            if d == "localhost"
                || d.ends_with(".localhost")
                || d.ends_with(".local")
                || d.ends_with(".internal")
                || !d.contains('.')
            {
                Err("No se permite acceder a hosts locales o internos.".into())
            } else {
                Ok(())
            }
        }
        Some(url::Host::Ipv4(ip)) if blocked_v4(ip) => {
            Err("No se permite acceder a direcciones locales o privadas.".into())
        }
        Some(url::Host::Ipv6(ip)) if blocked_v6(ip) => {
            Err("No se permite acceder a direcciones locales o privadas.".into())
        }
        Some(_) => Ok(()),
    }
}

/// Resuelve el host y devuelve las direcciones, fallando si alguna es privada.
async fn resolve_checked(url: &Url, allow_private: bool) -> Result<Vec<SocketAddr>, String> {
    let host = url
        .host_str()
        .ok_or("La URL no tiene host.")?
        .trim_matches(['[', ']'])
        .to_string();
    let port = url.port_or_known_default().ok_or("Puerto desconocido.")?;
    let addrs: Vec<SocketAddr> = match host.parse::<IpAddr>() {
        Ok(ip) => vec![SocketAddr::new(ip, port)],
        Err(_) => tokio::net::lookup_host((host.as_str(), port))
            .await
            .map_err(|_| "No se pudo resolver el nombre del host.".to_string())?
            .collect(),
    };
    if addrs.is_empty() {
        return Err("No se pudo resolver el nombre del host.".into());
    }
    if !allow_private && addrs.iter().any(|a| is_blocked_ip(a.ip())) {
        return Err("El host apunta a una dirección local o privada; no se permite.".into());
    }
    Ok(addrs)
}

/// Descarga `raw_url` y devuelve el texto legible (truncado). `allow_private` solo para pruebas.
pub async fn fetch_text(raw_url: &str, allow_private: bool) -> Result<String, String> {
    tokio::time::timeout(TOTAL_TIMEOUT, fetch_inner(raw_url, allow_private))
        .await
        .map_err(|_| "Se agotó el tiempo de espera (10 s).".to_string())?
}

async fn fetch_inner(raw_url: &str, allow_private: bool) -> Result<String, String> {
    let mut url = Url::parse(raw_url.trim()).map_err(|_| "La URL no es válida.".to_string())?;
    for _ in 0..=MAX_REDIRECTS {
        if !allow_private {
            check_url(&url)?;
        } else if !matches!(url.scheme(), "http" | "https") {
            return Err("Solo se admiten URLs http:// o https://.".into());
        }
        let addrs = resolve_checked(&url, allow_private).await?;
        let host = url
            .host_str()
            .unwrap_or_default()
            .trim_matches(['[', ']'])
            .to_string();
        let client = reqwest::Client::builder()
            .redirect(Policy::none())
            .timeout(TOTAL_TIMEOUT)
            .user_agent(format!("Jaiden/{} (asistente)", env!("CARGO_PKG_VERSION")))
            .resolve_to_addrs(&host, &addrs)
            .gzip(true)
            .build()
            .map_err(|e| e.to_string())?;
        let resp = client
            .get(url.clone())
            .header(
                "accept",
                "text/html,text/plain,application/json;q=0.9,*/*;q=0.5",
            )
            .send()
            .await
            .map_err(|e| {
                if e.is_timeout() {
                    "Se agotó el tiempo de espera.".to_string()
                } else {
                    "No se pudo conectar con el sitio.".to_string()
                }
            })?;
        let status = resp.status();
        if status.is_redirection() {
            let loc = resp
                .headers()
                .get("location")
                .and_then(|v| v.to_str().ok())
                .ok_or("Redirección sin destino.")?;
            url = url
                .join(loc)
                .map_err(|_| "Redirección a una URL no válida.".to_string())?;
            continue;
        }
        if !status.is_success() {
            return Err(format!("El sitio respondió {}.", status.as_u16()));
        }
        let ctype = resp
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_ascii_lowercase();
        let textual = ctype.is_empty()
            || ctype.starts_with("text/")
            || ctype.contains("json")
            || ctype.contains("xml")
            || ctype.contains("javascript");
        if !textual {
            return Err(format!(
                "Tipo de contenido no admitido ({}).",
                ctype.split(';').next().unwrap_or("")
            ));
        }
        let mut body: Vec<u8> = Vec::new();
        let mut stream = resp.bytes_stream();
        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|_| "Error al leer la respuesta.".to_string())?;
            let room = MAX_BODY - body.len();
            body.extend_from_slice(&chunk[..chunk.len().min(room)]);
            if body.len() >= MAX_BODY {
                break;
            }
        }
        let text = String::from_utf8_lossy(&body).into_owned();
        let readable =
            if ctype.contains("html") || (ctype.is_empty() && text.trim_start().starts_with('<')) {
                html_to_text(&text)
            } else {
                text
            };
        return Ok(truncate_chars(&readable, MAX_OUTPUT_CHARS));
    }
    Err("Demasiadas redirecciones (máximo 3).".into())
}

fn truncate_chars(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    let cut: String = s.chars().take(max).collect();
    format!("{cut}\n\n[…contenido truncado]")
}

/// Quita bloques no legibles y etiquetas, conserva saltos de línea de bloque y decodifica entidades básicas.
pub fn html_to_text(html: &str) -> String {
    let lower = html.to_ascii_lowercase();
    let mut out = String::with_capacity(html.len() / 2);
    let bytes = html.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'<' {
            if lower[i..].starts_with("<!--") {
                i = lower[i..].find("-->").map_or(html.len(), |p| i + p + 3);
                continue;
            }
            let Some(end) = html[i..].find('>') else {
                break;
            };
            let tag = &lower[i + 1..i + end];
            let name: String = tag
                .trim_start_matches('/')
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric())
                .collect();
            let closing = tag.starts_with('/');
            i += end + 1;
            if !closing
                && matches!(
                    name.as_str(),
                    "script" | "style" | "noscript" | "head" | "svg" | "template"
                )
            {
                let close = format!("</{name}");
                i = lower[i..].find(&close).map_or(html.len(), |p| {
                    let at = i + p;
                    lower[at..].find('>').map_or(html.len(), |q| at + q + 1)
                });
                continue;
            }
            if matches!(
                name.as_str(),
                "p" | "div"
                    | "br"
                    | "li"
                    | "tr"
                    | "h1"
                    | "h2"
                    | "h3"
                    | "h4"
                    | "h5"
                    | "h6"
                    | "section"
                    | "article"
                    | "ul"
                    | "ol"
                    | "table"
                    | "pre"
                    | "blockquote"
                    | "header"
                    | "footer"
                    | "hr"
            ) {
                out.push('\n');
            }
            continue;
        }
        let next = html[i..].find('<').map_or(html.len(), |p| i + p);
        out.push_str(&html[i..next]);
        i = next;
    }
    collapse(&decode_entities(&out))
}

fn decode_entities(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(p) = rest.find('&') {
        out.push_str(&rest[..p]);
        rest = &rest[p..];
        let Some(semi) = rest.find(';').filter(|&q| q <= 10) else {
            out.push('&');
            rest = &rest[1..];
            continue;
        };
        let ent = &rest[1..semi];
        let ch = match ent {
            "amp" => Some('&'),
            "lt" => Some('<'),
            "gt" => Some('>'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            "nbsp" => Some(' '),
            _ => ent
                .strip_prefix('#')
                .and_then(|n| match n.strip_prefix(['x', 'X']) {
                    Some(h) => u32::from_str_radix(h, 16).ok(),
                    None => n.parse().ok(),
                })
                .and_then(char::from_u32),
        };
        match ch {
            Some(c) => {
                out.push(c);
                rest = &rest[semi + 1..];
            }
            None => {
                out.push('&');
                rest = &rest[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

/// Espacios repetidos → uno; sin líneas en blanco.
fn collapse(s: &str) -> String {
    let mut lines: Vec<String> = vec![];
    for line in s.lines() {
        let l = line.split_whitespace().collect::<Vec<_>>().join(" ");
        if l.is_empty() {
            continue;
        }
        lines.push(l);
    }
    lines.join("\n").trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    fn u(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn rejects_bad_schemes_and_credentials() {
        assert!(check_url(&u("file:///etc/passwd")).is_err());
        assert!(check_url(&u("ftp://example.com/x")).is_err());
        assert!(check_url(&u("https://user:pw@example.com/")).is_err());
        assert!(check_url(&u("https://example.com/a?b=c")).is_ok());
        assert!(check_url(&u("http://example.com:8080/")).is_ok());
    }

    #[test]
    fn rejects_local_hosts_and_ips() {
        for s in [
            "http://localhost/",
            "http://LOCALHOST./",
            "http://foo.localhost/",
            "http://router.local/",
            "http://db.internal/",
            "http://intranet/",
            "http://127.0.0.1/",
            "http://127.1.2.3/",
            "http://10.0.0.5/",
            "http://172.16.0.1/",
            "http://192.168.1.1/",
            "http://169.254.169.254/latest/meta-data",
            "http://0.0.0.0/",
            "http://100.64.0.1/",
            "http://[::1]/",
            "http://[fe80::1]/",
            "http://[fd00::1]/",
            "http://[::ffff:127.0.0.1]/",
            "http://[::ffff:10.0.0.1]/",
            "http://2130706433/", // 127.0.0.1 en decimal
            "http://0x7f.0.0.1/",
        ] {
            assert!(check_url(&u(s)).is_err(), "{s} debería rechazarse");
        }
        for s in [
            "http://8.8.8.8/",
            "https://1.1.1.1/",
            "http://[2606:4700:4700::1111]/",
        ] {
            assert!(check_url(&u(s)).is_ok(), "{s} debería admitirse");
        }
    }

    #[test]
    fn ip_classification() {
        assert!(is_blocked_ip("192.0.2.1".parse().unwrap()));
        assert!(is_blocked_ip("224.0.0.1".parse().unwrap()));
        assert!(is_blocked_ip("ff02::1".parse().unwrap()));
        assert!(!is_blocked_ip("93.184.216.34".parse().unwrap()));
        assert!(!is_blocked_ip("2a00:1450:4001::1".parse().unwrap()));
    }

    #[tokio::test]
    async fn public_api_refuses_loopback_server() {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = l.local_addr().unwrap().port();
        let r = fetch_text(&format!("http://127.0.0.1:{port}/"), false).await;
        assert!(r.is_err());
    }

    async fn serve(l: TcpListener, responses: Vec<String>) {
        for r in responses {
            let (mut s, _) = l.accept().await.unwrap();
            let mut buf = [0u8; 2048];
            let _ = s.read(&mut buf).await;
            s.write_all(r.as_bytes()).await.unwrap();
            let _ = s.shutdown().await;
        }
    }

    fn http(status: &str, headers: &str, body: &str) -> String {
        format!(
            "HTTP/1.1 {status}\r\n{headers}content-length: {}\r\nconnection: close\r\n\r\n{body}",
            body.len()
        )
    }

    #[tokio::test]
    async fn fetches_html_as_text_and_follows_redirects() {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = l.local_addr().unwrap().port();
        let page = "<html><head><title>x</title><style>p{}</style></head><body><h1>Hola</h1><script>alert(1)</script><p>Uno &amp; dos</p><p>Tres</p></body></html>";
        tokio::spawn(serve(
            l,
            vec![
                http("302 Found", "location: /b\r\n", ""),
                http("200 OK", "content-type: text/html\r\n", page),
            ],
        ));
        let t = fetch_text(&format!("http://127.0.0.1:{port}/a"), true)
            .await
            .unwrap();
        assert_eq!(t, "Hola\nUno & dos\nTres");
    }

    #[tokio::test]
    async fn too_many_redirects_and_binary_and_status() {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = l.local_addr().unwrap().port();
        let loopy = http("302 Found", "location: /a\r\n", "");
        tokio::spawn(serve(l, vec![loopy.clone(); 4]));
        let e = fetch_text(&format!("http://127.0.0.1:{port}/a"), true)
            .await
            .unwrap_err();
        assert!(e.contains("redirecciones"), "{e}");

        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = l.local_addr().unwrap().port();
        tokio::spawn(serve(
            l,
            vec![
                http("200 OK", "content-type: image/png\r\n", "xx"),
                http("404 Not Found", "", "no"),
            ],
        ));
        let e = fetch_text(&format!("http://127.0.0.1:{port}/"), true)
            .await
            .unwrap_err();
        assert!(e.contains("no admitido"), "{e}");
        let e = fetch_text(&format!("http://127.0.0.1:{port}/"), true)
            .await
            .unwrap_err();
        assert!(e.contains("404"), "{e}");
    }

    #[tokio::test]
    async fn redirect_to_private_host_is_rechecked() {
        // Con `allow_private = false` el primer salto ya falla; aquí se comprueba el helper de redirección.
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let _ = l.local_addr().unwrap();
        let base = u("https://example.com/a");
        let target = base.join("http://169.254.169.254/x").unwrap();
        assert!(check_url(&target).is_err());
    }

    #[tokio::test]
    async fn output_is_truncated() {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = l.local_addr().unwrap().port();
        let big = "a".repeat(30_000);
        tokio::spawn(serve(
            l,
            vec![http("200 OK", "content-type: text/plain\r\n", &big)],
        ));
        let t = fetch_text(&format!("http://127.0.0.1:{port}/"), true)
            .await
            .unwrap();
        assert!(t.chars().count() < 20_100 && t.ends_with("[…contenido truncado]"));
    }

    #[test]
    fn html_stripping() {
        let t = html_to_text(
            "<!-- c --><div>a&nbsp;b &lt;c&gt; &#65;&#x42;</div><ul><li>x</li><li>y</li></ul><NOSCRIPT>no</NOSCRIPT>fin",
        );
        assert_eq!(t, "a b <c> AB\nx\ny\nfin");
    }
}
