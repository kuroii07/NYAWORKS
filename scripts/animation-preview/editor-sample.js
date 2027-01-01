// Browser-only text layer. No project data or filesystem operations.
let text = "星轨片头\nNightfall";
window.__adobe_cep__ = {
  evalScript(script, reply) {
    if (script === "NYAWORKS.readSelectedTextLayer()") {
      return reply(JSON.stringify({ ok: true, text, layerName: "星轨片头", targetId: "sample" }));
    }
    const edit = /^NYAWORKS\.(applyTextLayerEdit|createTextLayerFromEditor)\("([^"]+)"\)$/.exec(script);
    if (edit) {
      text = JSON.parse(decodeURIComponent(edit[2])).text;
      const creating = edit[1] === "createTextLayerFromEditor";
      return reply(JSON.stringify({ ok: true, createdLayers: +creating, updatedLayers: +!creating }));
    }
    return reply('{"ok":false,"reason":"not-set"}');
  }
};
