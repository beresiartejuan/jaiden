//! Lexer y parser (descenso recursivo) de expresiones numéricas.
//!
//! Gramática (de menor a mayor precedencia):
//! ```text
//! expr    := term (('+' | '-') term)*
//! term    := unary (('*' | '/') unary)*
//! unary   := ('+' | '-') unary | power
//! power   := postfix ('^' unary)?          // asociativa a la derecha
//! postfix := primary '!'*
//! primary := número | ident | ident '(' args ')' | '(' expr ')'
//! ```
//! Con esto `-x^2 = -(x^2)`, `2^3^2 = 2^9` y `x^-1`/`2*-3` son válidos
//! (Nerdamer emite `x^-1`).

/// Nodo del árbol sintáctico. Las posiciones son índices de carácter base 1.
#[derive(Debug, Clone)]
pub enum Ast {
    Num(f64),
    Ident(String, usize),
    Neg(Box<Ast>),
    Fact(Box<Ast>),
    Bin(BinOp, Box<Ast>, Box<Ast>),
    Call(String, Vec<Ast>, usize),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BinOp {
    Add,
    Sub,
    Mul,
    Div,
    Pow,
}

#[derive(Debug, Clone, PartialEq)]
enum Tok {
    Num(f64),
    Ident(String),
    Plus,
    Minus,
    Star,
    Slash,
    Caret,
    LParen,
    RParen,
    Comma,
    Bang,
}

struct Token {
    tok: Tok,
    pos: usize,
}

const MAX_DEPTH: usize = 200;

fn lex(src: &str) -> Result<Vec<Token>, String> {
    let chars: Vec<char> = src.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        let pos = i + 1;
        if c.is_whitespace() {
            i += 1;
        } else if c.is_ascii_digit()
            || (c == '.' && chars.get(i + 1).is_some_and(|d| d.is_ascii_digit()))
        {
            let start = i;
            while i < chars.len() && chars[i].is_ascii_digit() {
                i += 1;
            }
            if i < chars.len() && chars[i] == '.' {
                i += 1;
                while i < chars.len() && chars[i].is_ascii_digit() {
                    i += 1;
                }
            }
            // Exponente científico: solo si realmente le siguen dígitos.
            if i < chars.len() && (chars[i] == 'e' || chars[i] == 'E') {
                let mut j = i + 1;
                if j < chars.len() && (chars[j] == '+' || chars[j] == '-') {
                    j += 1;
                }
                if j < chars.len() && chars[j].is_ascii_digit() {
                    while j < chars.len() && chars[j].is_ascii_digit() {
                        j += 1;
                    }
                    i = j;
                }
            }
            let text: String = chars[start..i].iter().collect();
            let v: f64 = text
                .parse()
                .map_err(|_| format!("Número inválido '{text}' en la posición {pos}"))?;
            out.push(Token {
                tok: Tok::Num(v),
                pos,
            });
        } else if c.is_alphabetic() || c == '_' {
            let start = i;
            while i < chars.len() && (chars[i].is_alphanumeric() || chars[i] == '_') {
                i += 1;
            }
            out.push(Token {
                tok: Tok::Ident(chars[start..i].iter().collect()),
                pos,
            });
        } else {
            let tok = match c {
                '+' => Tok::Plus,
                '-' => Tok::Minus,
                '*' => {
                    if chars.get(i + 1) == Some(&'*') {
                        i += 1;
                        Tok::Caret
                    } else {
                        Tok::Star
                    }
                }
                '/' => Tok::Slash,
                '^' => Tok::Caret,
                '(' => Tok::LParen,
                ')' => Tok::RParen,
                ',' => Tok::Comma,
                '!' => Tok::Bang,
                _ => return Err(format!("Carácter inesperado '{c}' en la posición {pos}")),
            };
            i += 1;
            out.push(Token { tok, pos });
        }
    }
    Ok(out)
}

struct Parser {
    toks: Vec<Token>,
    i: usize,
    end_pos: usize,
    depth: usize,
}

impl Parser {
    fn peek(&self) -> Option<&Tok> {
        self.toks.get(self.i).map(|t| &t.tok)
    }

    fn cur_pos(&self) -> usize {
        self.toks.get(self.i).map_or(self.end_pos, |t| t.pos)
    }

    fn enter(&mut self) -> Result<(), String> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(format!(
                "Expresión demasiado anidada en la posición {}",
                self.cur_pos()
            ));
        }
        Ok(())
    }

    fn expr(&mut self) -> Result<Ast, String> {
        self.enter()?;
        let mut lhs = self.term()?;
        loop {
            let op = match self.peek() {
                Some(Tok::Plus) => BinOp::Add,
                Some(Tok::Minus) => BinOp::Sub,
                _ => break,
            };
            self.i += 1;
            let rhs = self.term()?;
            lhs = Ast::Bin(op, Box::new(lhs), Box::new(rhs));
        }
        self.depth -= 1;
        Ok(lhs)
    }

    fn term(&mut self) -> Result<Ast, String> {
        let mut lhs = self.unary()?;
        loop {
            let op = match self.peek() {
                Some(Tok::Star) => BinOp::Mul,
                Some(Tok::Slash) => BinOp::Div,
                _ => break,
            };
            self.i += 1;
            let rhs = self.unary()?;
            lhs = Ast::Bin(op, Box::new(lhs), Box::new(rhs));
        }
        Ok(lhs)
    }

    fn unary(&mut self) -> Result<Ast, String> {
        match self.peek() {
            Some(Tok::Minus) => {
                self.i += 1;
                self.enter()?;
                let e = self.unary()?;
                self.depth -= 1;
                Ok(Ast::Neg(Box::new(e)))
            }
            Some(Tok::Plus) => {
                self.i += 1;
                self.enter()?;
                let e = self.unary()?;
                self.depth -= 1;
                Ok(e)
            }
            _ => self.power(),
        }
    }

    fn power(&mut self) -> Result<Ast, String> {
        let base = self.postfix()?;
        if self.peek() == Some(&Tok::Caret) {
            self.i += 1;
            self.enter()?;
            let exp = self.unary()?;
            self.depth -= 1;
            return Ok(Ast::Bin(BinOp::Pow, Box::new(base), Box::new(exp)));
        }
        Ok(base)
    }

    fn postfix(&mut self) -> Result<Ast, String> {
        let mut e = self.primary()?;
        while self.peek() == Some(&Tok::Bang) {
            self.i += 1;
            e = Ast::Fact(Box::new(e));
        }
        Ok(e)
    }

    fn primary(&mut self) -> Result<Ast, String> {
        let pos = self.cur_pos();
        let Some(t) = self.toks.get(self.i) else {
            return Err(format!(
                "La expresión está incompleta (fin inesperado en la posición {pos})"
            ));
        };
        match t.tok.clone() {
            Tok::Num(v) => {
                self.i += 1;
                Ok(Ast::Num(v))
            }
            Tok::Ident(name) => {
                self.i += 1;
                if self.peek() == Some(&Tok::LParen) {
                    self.i += 1;
                    let mut args = Vec::new();
                    if self.peek() == Some(&Tok::RParen) {
                        self.i += 1;
                        return Ok(Ast::Call(name, args, pos));
                    }
                    loop {
                        args.push(self.expr()?);
                        match self.peek() {
                            Some(Tok::Comma) => self.i += 1,
                            Some(Tok::RParen) => {
                                self.i += 1;
                                break;
                            }
                            _ => return Err(self.expected("')' o ','")),
                        }
                    }
                    Ok(Ast::Call(name, args, pos))
                } else {
                    Ok(Ast::Ident(name, pos))
                }
            }
            Tok::LParen => {
                self.i += 1;
                let e = self.expr()?;
                if self.peek() == Some(&Tok::RParen) {
                    self.i += 1;
                    Ok(e)
                } else {
                    Err(self.expected("')'"))
                }
            }
            _ => Err(self.unexpected()),
        }
    }

    fn expected(&self, what: &str) -> String {
        match self.toks.get(self.i) {
            Some(t) => format!("Se esperaba {what} en la posición {}", t.pos),
            None => format!(
                "Se esperaba {what} al final de la expresión (posición {})",
                self.end_pos
            ),
        }
    }

    fn unexpected(&self) -> String {
        match self.toks.get(self.i) {
            Some(t) => format!(
                "Símbolo inesperado '{}' en la posición {}",
                tok_text(&t.tok),
                t.pos
            ),
            None => format!("La expresión está incompleta (posición {})", self.end_pos),
        }
    }
}

fn tok_text(t: &Tok) -> String {
    match t {
        Tok::Num(v) => v.to_string(),
        Tok::Ident(s) => s.clone(),
        Tok::Plus => "+".into(),
        Tok::Minus => "-".into(),
        Tok::Star => "*".into(),
        Tok::Slash => "/".into(),
        Tok::Caret => "^".into(),
        Tok::LParen => "(".into(),
        Tok::RParen => ")".into(),
        Tok::Comma => ",".into(),
        Tok::Bang => "!".into(),
    }
}

/// Parsea la expresión completa.
pub fn parse(src: &str) -> Result<Ast, String> {
    let toks = lex(src)?;
    if toks.is_empty() {
        return Err("La expresión está vacía".into());
    }
    let end_pos = src.chars().count() + 1;
    let mut p = Parser {
        toks,
        i: 0,
        end_pos,
        depth: 0,
    };
    let ast = p.expr()?;
    if p.i < p.toks.len() {
        let t = &p.toks[p.i];
        return Err(match t.tok {
            Tok::RParen => format!("Paréntesis ')' sin abrir en la posición {}", t.pos),
            Tok::Num(_) | Tok::Ident(_) | Tok::LParen => {
                format!(
                    "Se esperaba un operador antes de '{}' en la posición {}",
                    tok_text(&t.tok),
                    t.pos
                )
            }
            _ => format!(
                "Símbolo inesperado '{}' en la posición {}",
                tok_text(&t.tok),
                t.pos
            ),
        });
    }
    Ok(ast)
}
