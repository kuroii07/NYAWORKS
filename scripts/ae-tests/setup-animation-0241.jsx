// NYAWORKS 0.2.4.1 | Six independent 2D layers, 25 fps. Does not save the project.
(function () {
    var project = app.project;
    if (!project) {
        alert("请先打开一个测试项目。");
        return;
    }
    var fps = 25, comp, layer, i, opacity;
    app.beginUndoGroup("NYAWORKS 0.2.4.1 帧交错测试");
    try {
        comp = project.items.addComp("NYAWORKS 0.2.4.1 帧交错", 1920, 1080, 1, 3, fps);
        comp.displayStartTime = 0;
        comp.time = 12 / fps;
        var durations = [6, 9, 4, 8, 5, 7];
        for (i = 5; i >= 0; i--) {
            var name = "卡片 " + String.fromCharCode(65 + i);
            layer = comp.layers.addText(name);
            layer.name = name;
            layer.inPoint = 0;
            layer.outPoint = 36 / fps;
            var transform = layer.property("ADBE Transform Group");
            transform.property("ADBE Position").setValue([140 + 293 * i, 540]);
            opacity = transform.property("ADBE Opacity");
            opacity.setValueAtTime(i / fps, 0);
            opacity.setValueAtTime((i + durations[i]) / fps, 100);
        }
        comp.openInViewer();
        for (i = 1; i <= 6; i++) {
            layer = comp.layer(i);
            layer.selected = true;
            opacity = layer.property("ADBE Transform Group").property("ADBE Opacity");
            opacity.setSelectedAtKey(1, true);
            opacity.setSelectedAtKey(2, true);
        }
    } catch (err) {
        alert("创建测试合成失败，可撤销本次新增内容。\n" + err.toString());
    } finally {
        app.endUndoGroup();
    }
}());
