import { h } from "./kit.js";
// Three beads on pins standing on a line: the mark used in the header and the workspace.
export const mark = () =>
  h("svg", { viewBox: "0 0 32 32", "aria-hidden": "true" },
    h("rect", { width: 32, height: 32, rx: 3, fill: "#2b2e33" }),
    h("path", { d: "M5 25h22M9 25v-7M16 25V12M23 25V8", stroke: "#fcfcfd", "stroke-width": 1.8, fill: "none" }),
    h("circle", { cx: 9, cy: 17, r: 3, fill: "#fcfcfd" }), h("circle", { cx: 16, cy: 11, r: 3, fill: "#fcfcfd" }), h("circle", { cx: 23, cy: 7.5, r: 3, fill: "#00a870" }));
