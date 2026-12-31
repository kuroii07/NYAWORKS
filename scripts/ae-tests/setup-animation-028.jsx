// Creates only a new sample composition. Run from File > Scripts in AE.
(function () {
    if (!app.project) { alert("请先打开一个测试项目。"); return; }
    var names = ["ADBE Position", "ADBE Scale", "ADBE Anchor Point", "ADBE Opacity", "ADBE Orientation"];
    var comp, layer, group, p, i, j, k, values, fps = 25;
    app.beginUndoGroup("NYAWORKS 0.2.8 混合改值样例");
    try {
        comp = app.project.items.addComp("NYAWORKS 0.2.8 混合改值", 960, 720, 1, 3, fps);
        comp.displayStartTime = 0;
        for (i = 2; i >= 0; i--) {
            layer = comp.layers.addText("卡片 " + String.fromCharCode(65 + i));
            layer.threeDLayer = i === 1;
            group = layer.property("ADBE Transform Group");
            for (j = 0; j < 2; j++) {
                values = [[240 + i * 240, 480 - j * 160, 120 + j * 30],
                    [80 + j * 20, 80 + j * 20, 90 + j * 10], [60, 40 + j * 20, 10],
                    20 + j * 70, [0, 0, j * 45]];
                if (!layer.threeDLayer) {
                    values.pop();
                    for (k = 0; k < 3; k++) values[k] = values[k].slice(0, 2);
                }
                for (k = 0; k < values.length; k++)
                    group.property(names[k]).setValueAtTime((i * 3 + j * 12) / fps, values[k]);
            }
        }
        comp.openInViewer();
        for (i = 1; i <= 3; i++) {
            layer = comp.layer(i);
            layer.selected = true;
            group = layer.property("ADBE Transform Group");
            for (k = 0; k < (layer.threeDLayer ? 5 : 4); k++) {
                p = group.property(names[k]);
                p.setSelectedAtKey(1, true);
                p.setSelectedAtKey(2, true);
            }
        }
    } catch (err) {
        alert("创建样例失败，可撤销本次新增内容。\n" + err.toString());
    } finally {
        app.endUndoGroup();
    }
}());
