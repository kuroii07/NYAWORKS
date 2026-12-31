// Adds one comp and selects only its three source keys. Never saves the project.
(function () {
    if (!app.project) { alert("请先打开测试项目。"); return; }
    var fps = 25, comp;
    function make(name, pos, match, times, values) {
        var layer = comp.layers.addText(name), i;
        layer.name = name;
        if (match === "ADBE Position") layer.threeDLayer = true;
        var transform = layer.property("ADBE Transform Group");
        if (pos) transform.property("ADBE Position").setValue(pos);
        var prop = transform.property(match);
        for (i = 0; i < times.length; i++) prop.setValueAtTime(times[i] / fps, values[i]);
        layer.selected = false;
        return layer;
    }
    app.beginUndoGroup("NYAWORKS 0.2.9 粘贴节奏样例");
    try {
        comp = app.project.items.addComp("NYAWORKS 0.2.9 粘贴节奏", 1280, 720, 1, 4, fps);
        comp.displayStartTime = 0;
        make("B · 3D 位置", null, "ADBE Position", [10, 30, 50],
            [[200, 560, 0], [440, 560, 50], [680, 560, 100]]);
        make("A · 旋转", [460, 360], "ADBE Rotate Z", [30, 40, 50], [-20, 15, 0]);
        var src = make("源 · 不透明度", [200, 160], "ADBE Opacity", [0, 5, 20], [10, 100, 50]);
        comp.openInViewer();
        src.selected = true;
        var opacity = src.property("ADBE Transform Group").property("ADBE Opacity");
        for (var k = 1; k <= 3; k++) opacity.setSelectedAtKey(k, true);
    } catch (error) {
        alert("创建测试合成失败，可撤销本次操作。\n" + String(error));
    } finally {
        app.endUndoGroup();
    }
}());
