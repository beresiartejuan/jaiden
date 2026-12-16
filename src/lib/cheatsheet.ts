// Chuleta de funciones (Ayuda → Chuleta de funciones). Cada ejemplo se ejecuta de verdad en
// cheatsheet.test.ts: mantenlo válido en Nerdamer y autocontenido (no depende de otras celdas).

export const GUIDE_URL = "https://beresiartejuan.github.io/jaiden/guia/sintaxis";

export interface CheatRow {
  /** Nombre de la función o construcción. */
  fn: string;
  /** Expresión tal como se escribe en una celda de cálculo. */
  example: string;
  /** Qué hace, en una frase corta. */
  desc: string;
}

export interface CheatSection {
  title: string;
  rows: CheatRow[];
  /** Nota bajo la tabla (algo que no es una función, p. ej. un tipo de celda). */
  note?: string;
}

export const CHEATSHEET: CheatSection[] = [
  {
    title: "Básico y variables",
    rows: [
      { fn: "Asignación", example: "a = 3", desc: "Guarda un valor en una variable; las celdas la comparten." },
      { fn: "Función", example: "f(x) = x^2 + 1", desc: "Define una función de x. Después úsala como f(4)." },
      { fn: "sqrt", example: "sqrt(50)", desc: "Raíz cuadrada: muestra la forma exacta y su decimal." },
      { fn: "abs", example: "abs(-7)", desc: "Valor absoluto." },
      { fn: "factorial", example: "5!", desc: "Factorial de un entero; también factorial(5)." },
      { fn: "Fracción", example: "1/3", desc: "Resultado exacto; el decimal aparece debajo." },
      { fn: "pi, e", example: "pi*2", desc: "Constantes π y e, siempre exactas." },
      { fn: "mod", example: "mod(10, 3)", desc: "Resto de la división entera." },
    ],
  },
  {
    title: "Logaritmos y exponenciales",
    rows: [
      { fn: "exp, e^x", example: "e^2", desc: "Exponencial: e elevado a un número o a una expresión." },
      { fn: "^", example: "2^10", desc: "Potencia. Con exponente fraccionario es una raíz: 2^(1/2)." },
      { fn: "log", example: "log(2)", desc: "Logaritmo natural (base e). No hay ln: el natural es log." },
      { fn: "log10", example: "log10(1000)", desc: "Logaritmo en base 10." },
      { fn: "log", example: "log(8, 2)", desc: "Logaritmo en otra base: log(x, base)." },
      { fn: "log", example: "log(e^2)", desc: "Simplifica con exactitud: el logaritmo natural de e^2 es 2." },
    ],
  },
  {
    title: "Trigonometría",
    rows: [
      { fn: "sin", example: "sin(pi/6)", desc: "Seno. Los ángulos van en radianes: pi equivale a 180°." },
      { fn: "cos", example: "cos(pi)", desc: "Coseno." },
      { fn: "tan", example: "tan(pi/4)", desc: "Tangente." },
      { fn: "asin", example: "asin(1)", desc: "Arcoseno (inversa de sin)." },
      { fn: "acos", example: "acos(0)", desc: "Arcocoseno (inversa de cos)." },
      { fn: "simplify", example: "simplify(sin(x)^2 + cos(x)^2)", desc: "Aplica identidades trigonométricas: sale 1." },
      { fn: "exp, i", example: "exp(i*pi)", desc: "Identidad de Euler: e^(iπ) = -1." },
    ],
  },
  {
    title: "Álgebra",
    rows: [
      { fn: "expand", example: "expand((x + 1)^3)", desc: "Desarrolla productos y potencias." },
      { fn: "factor", example: "factor(x^2 - 5*x + 6)", desc: "Factoriza un polinomio." },
      { fn: "simplify", example: "simplify((x^2 - 1)/(x - 1))", desc: "Simplifica una expresión." },
      { fn: "solve", example: "solve(x^2 - 4, x)", desc: "Resuelve f(x) = 0 respecto de x; la ecuación va igualada a cero." },
      { fn: "solve", example: "solve(x^2 - 4 > 0, x)", desc: "Inecuación de una variable (<, <=, >, >=): x < -2 ∨ x > 2. También sin solve." },
      { fn: "solveEquations", example: "solveEquations([x + y = 3, x - y = 1])", desc: "Resuelve un sistema de ecuaciones." },
      { fn: "partfrac", example: "partfrac(1/(x^2 - 1), x)", desc: "Descompone una fracción en fracciones parciales." },
      { fn: "roots", example: "roots(x^2 - 4)", desc: "Raíces de un polinomio." },
    ],
  },
  {
    title: "Cálculo",
    rows: [
      { fn: "diff", example: "diff(x^3, x)", desc: "Derivada respecto de x." },
      { fn: "diff", example: "diff(sin(x), x, 2)", desc: "Derivada de orden n: diff(f, x, n)." },
      { fn: "integrate", example: "integrate(x^2, x)", desc: "Integral indefinida (primitiva), sin la constante C." },
      { fn: "defint", example: "defint(e^(-x), x, 0, inf)", desc: "Integral definida entre a y b; exacta si se puede, si no aproximada (≈, con nota)." },
      { fn: "limit", example: "limit(sin(x)/x, x, 0)", desc: "Límite de f cuando x tiende a un valor; Jaiden lo comprueba numéricamente." },
      { fn: "sum", example: "sum(k^2, k, 1, 10)", desc: "Sumatoria de k^2 para k de 1 a 10." },
      { fn: "taylor", example: "taylor(sin(x), x, 0, 5)", desc: "Serie de Taylor de f alrededor de a, hasta grado n." },
      { fn: "nintegrate", example: "nintegrate(e^(-x^2), x, -inf, inf)", desc: "Integral numérica cuando no hay primitiva simple; acepta inf." },
    ],
  },
  {
    title: "Matrices y complejos",
    rows: [
      { fn: "matrix", example: "matrix([1, 2], [3, 4])", desc: "Crea una matriz; cada lista entre corchetes es una fila." },
      { fn: "determinant", example: "determinant(matrix([1, 2], [3, 4]))", desc: "Determinante de una matriz cuadrada." },
      { fn: "invert", example: "invert(matrix([1, 2], [3, 4]))", desc: "Matriz inversa." },
      { fn: "transpose", example: "transpose(matrix([1, 2, 3], [4, 5, 6]))", desc: "Matriz transpuesta: filas por columnas." },
      { fn: "charpoly", example: "charpoly(matrix([2, 1], [1, 2]), x)", desc: "Polinomio característico det(λI − M); sirve también con símbolos." },
      { fn: "eigenvalues", example: "eigenvalues(matrix([2, 1], [1, 2]))", desc: "Autovalores, con multiplicidad; exactos si se puede, si no aproximados (con nota)." },
      { fn: "eigenvectors", example: "eigenvectors(matrix([2, 1], [0, 2]))", desc: "Base del espacio propio de cada autovalor." },
      { fn: "dot", example: "dot([1, 2, 3], [4, 5, 6])", desc: "Producto escalar de dos vectores." },
      { fn: "i", example: "(2 + 3*i)*(1 - i)", desc: "Complejos: i es la unidad imaginaria, con i² = -1." },
      { fn: "sqrt", example: "sqrt(-4)", desc: "Raíz de un número negativo: resultado imaginario, 2i." },
      { fn: "abs", example: "abs(3 + 4*i)", desc: "Módulo de un número complejo." },
      { fn: "realpart, imagpart", example: "realpart(3 + 4*i)", desc: "Parte real e imaginaria; también re(z) e im(z)." },
    ],
  },
  {
    title: "Gráficos",
    rows: [
      { fn: "plot", example: "plot(x^2, x, -3, 3)", desc: "Gráfico 2D de x² entre -3 y 3." },
      { fn: "plot", example: "plot(sin(x), cos(x), x, -6.28, 6.28)", desc: "Varias funciones en el mismo gráfico." },
      { fn: "plot", example: "plot(x^2 - 2, x)", desc: "Sin rango: usa el rango por defecto de la hoja (Ajustes)." },
      { fn: "plot3d", example: "plot3d(x^2 + y^2, x, -2, 2, y, -2, 2)", desc: "Superficie 3D z = f(x, y) con rangos en x e y." },
      { fn: "plot3d", example: "plot3d(x*y, x, y)", desc: "Superficie 3D en forma corta: usa el rango por defecto." },
    ],
    note: "Sin escribir comandos: añade una celda «Gráfico» con + Gráfico entre celdas (2D o 3D, funciones, colores y rangos en un formulario). Allí, una letra sin valor como a en a*sin(x) es una constante con deslizador.",
  },
];

/** Minúsculas y sin tildes: «integral» encuentra «Integral» e «ÍNTEGRAL». */
export function normalizeSearch(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Secciones con las filas que contienen `query` en fn, ejemplo o descripción. */
export function filterCheatsheet(query: string, sections: CheatSection[] = CHEATSHEET): CheatSection[] {
  const q = normalizeSearch(query.trim());
  if (q === "") return sections;
  return sections
    .map((s) => ({
      ...s,
      rows: s.rows.filter((r) => normalizeSearch(`${r.fn} ${r.example} ${r.desc}`).includes(q)),
    }))
    .filter((s) => s.rows.length > 0);
}
