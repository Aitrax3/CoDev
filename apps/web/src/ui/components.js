import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function Button(props) {
    return (_jsx("button", { ...props, className: ["btn", props.className].filter(Boolean).join(" "), style: props.style }));
}
export function TextInput(props) {
    return (_jsx("input", { ...props, className: ["input", props.className].filter(Boolean).join(" "), style: props.style }));
}
export function Select(props) {
    return (_jsx("select", { ...props, className: ["select", props.className].filter(Boolean).join(" "), style: props.style }));
}
export function Table(props) {
    return (_jsxs("table", { className: "table", children: [_jsx("thead", { children: _jsx("tr", { children: props.columns.map((c) => (_jsx("th", { children: c }, c))) }) }), _jsx("tbody", { children: props.rows.map((r, i) => (_jsx("tr", { children: r.map((cell, j) => (_jsx("td", { children: cell }, j))) }, i))) })] }));
}
export function Section(props) {
    return (_jsxs("div", { style: { marginTop: 14 }, children: [_jsx("div", { style: { fontWeight: 800, marginBottom: 8 }, children: props.title }), props.children] }));
}
export function ErrorBox(props) {
    const message = props.error instanceof Error ? props.error.message : String(props.error);
    return _jsx("div", { className: "error", children: message });
}
