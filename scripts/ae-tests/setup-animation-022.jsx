// NYAWORKS 0.2.2.1 — optional test fixtures. Run via File > Scripts.
(function () {
    var project = app.project;
    if (!project) {
        alert("请先打开一个测试项目。");
        return;
    }
    var fps = 25;
    var folder, timing, paste, bottom, title, i;
    function makeComp(name) {
        var comp = project.items.addComp(name, 1920, 1080, 1, 10, fps);
        comp.parentFolder = folder;
        comp.displayStartTime = 0;
        comp.time = 50 / fps;
        return comp;
    }
    function makeLayer(comp, name, y, start, frames, values) {
        var layer = comp.layers.addText(name);
        layer.name = name;
        layer.inPoint = start / fps;
        layer.outPoint = comp.duration;
        var transform = layer.property("ADBE Transform Group");
        transform.property("ADBE Position").setValue([720, y]);
        var opacity = transform.property("ADBE Opacity");
        for (var k = 0; k < frames.length; k++) {
            opacity.setValueAtTime(frames[k] / fps, values[k]);
        }
        return layer;
    }
    app.beginUndoGroup("NYAWORKS 0.2.2.1 动画测试样例");
    try {
        folder = project.items.addFolder("NYAWORKS 0.2.2.1 动画测试");
        paste = makeComp("02 入点粘贴");
        makeLayer(paste, "字幕 B", 750, 40, [], []);
        makeLayer(paste, "字幕 A", 540, 15, [], []);
        makeLayer(paste, "源", 330, 0, [0, 6], [0, 100]);
        timing = makeComp("01 帧等距与帧曲线");
        bottom = makeLayer(timing, "底板", 650, 0, [0, 3, 15], [0, 40, 100]);
        title = makeLayer(timing, "标题", 430, 0, [3, 21, 24], [0, 70, 100]);
        timing.openInViewer();
        bottom.selected = true;
        title.selected = true;
        var a = bottom.property("ADBE Transform Group").property("ADBE Opacity");
        var b = title.property("ADBE Transform Group").property("ADBE Opacity");
        for (i = 1; i <= 3; i++) {
            a.setSelectedAtKey(i, true);
            b.setSelectedAtKey(i, true);
        }
    } catch (err) {
        alert("创建测试样例失败，可撤销本次新增内容。\n" + err.toString());
    } finally {
        app.endUndoGroup();
    }
}());
