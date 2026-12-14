import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "katex/dist/katex.min.css";
import { mount } from "svelte";
import "./styles.css";
import App from "./App.svelte";

mount(App, {
  target: document.getElementById("app")!,
});
