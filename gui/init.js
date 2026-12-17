// gui/init.js — Qoder Panel window half (Psychoscript GUI, contract 1.15).
// CommonJS. Registers the command and the "main" panel, wires the data layer.

const plugin = require("@opencode/plugin");
const { createData } = require("./data.js");
const tab = require("./tab.js");

module.exports = plugin.defineWindow((ctx) => {
    const I18n = ctx.GetService("I18n");
    const Layout = ctx.GetService("Layout");
    const Sessions = ctx.GetService("Sessions");

    const data = createData(ctx);

    ctx.AddCommand({
        id: "toggle",
        title: I18n.T("command.toggle"),
        bind: "mod+shift+q",
        slash: { name: "qoderpanel" },
        run: () => {
            Layout.TogglePanel("main");
        },
    });

    ctx.AddPanel({
        id: "main",
        title: I18n.T("panel.title"),
        render: (view, props) => {
            return tab.panel(view, props, data, I18n);
        },
    });

    // (Re)load data whenever the routed session changes.
    Sessions.RoutedChanged.Connect((session) => {
        data.refresh.stopPolling();
        if (session) {
            void data.refresh.all(session.id);
            data.refresh.startPolling(session.id);
        }
    });

    const current = Sessions.Routed();
    if (current) {
        void data.refresh.all(current.id);
        data.refresh.startPolling(current.id);
    }

    ctx.Disposing.Connect(() => {
        data.refresh.stopPolling();
    });
});
