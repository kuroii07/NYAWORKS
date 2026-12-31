// NYAWORKS 0.2.3 | Isolated fixtures, no save or edits to existing layers.
(function () {
    var project = app.project;
    if (!project) {
        alert("请先打开测试项目。");
        return;
    }
    var fps = 25, folder;
    function makeComp(name) {
        var comp = project.items.addComp(name, 1920, 1080, 1, 6, fps);
        comp.parentFolder = folder;
        comp.time = 50 / fps;
        return comp;
    }
    function textLayer(comp, name, x, y, end) {
        var layer = comp.layers.addText(name);
        layer.name = name;
        layer.inPoint = 0;
        layer.outPoint = end / fps;
        layer.property("ADBE Transform Group").property("ADBE Position").setValue([x, y]);
        layer.selected = false;
        return layer;
    }
    function animate(layer, matchName, start, end) {
        var prop = layer.property("ADBE Transform Group").property(matchName);
        prop.setValueAtTime(0, start);
        prop.setValueAtTime(6 / fps, end);
        return prop;
    }
    app.beginUndoGroup("NYAWORKS 0.2.3 帧复制测试");
    try {
        folder = project.items.addFolder("NYAWORKS 0.2.3 帧复制测试");
        var exit = makeComp("02 末尾反向");
        textLayer(exit, "字幕 B", 720, 750, 120);
        textLayer(exit, "字幕 A", 720, 540, 80);
        animate(textLayer(exit, "源 · 淡入", 720, 330, 150), "ADBE Opacity", 0, 100);
        var relative = makeComp("01 相对位置");
        textLayer(relative, "按钮 B", 920, 560, 150);
        textLayer(relative, "按钮 A", 600, 320, 150);
        var source = textLayer(relative, "源 · 右移 80 px", 100, 200, 150);
        var position = animate(source, "ADBE Position", [100, 200], [180, 200]);
        relative.openInViewer();
        source.selected = true;
        position.setSelectedAtKey(1, true);
        position.setSelectedAtKey(2, true);
    } catch (err) {
        alert("创建测试合成失败，可撤销本次新增内容。\n" + err.toString());
    } finally {
        app.endUndoGroup();
    }
}());
